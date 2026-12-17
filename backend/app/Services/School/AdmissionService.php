<?php

namespace App\Services\School;

use App\Models\AdmissionApplication;
use App\Models\Guardian;
use App\Models\Student;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdmissionService
{
    public function accept(AdmissionApplication $application): AdmissionApplication
    {
        $this->assertStatus($application, ['pending', 'under_review']);

        $application->update(['status' => 'accepted']);

        return $application;
    }

    public function reject(AdmissionApplication $application, ?string $notes): AdmissionApplication
    {
        $this->assertStatus($application, ['pending', 'under_review']);

        $application->update(['status' => 'rejected', 'notes' => $notes ?? $application->notes]);

        return $application;
    }

    /**
     * Refuses a second live application for the same applicant in the same
     * academic year. Rejected applications don't count, so a family can
     * reapply after a rejection.
     */
    public function assertNotDuplicate(array $data): void
    {
        $duplicate = AdmissionApplication::query()
            ->where('academic_year_id', $data['academic_year_id'])
            ->whereRaw('LOWER(applicant_first_name) = ?', [mb_strtolower($data['applicant_first_name'])])
            ->whereRaw('LOWER(applicant_last_name) = ?', [mb_strtolower($data['applicant_last_name'])])
            ->where('status', '!=', 'rejected')
            ->exists();

        if ($duplicate) {
            throw ValidationException::withMessages([
                'applicant_last_name' => 'An active application for this applicant already exists in this academic year.',
            ]);
        }
    }

    /**
     * Turns an accepted application into an actual Student + enrollment +
     * guardian link — the one place "applicant" becomes "student".
     */
    public function enroll(AdmissionApplication $application): Student
    {
        $this->assertStatus($application, ['accepted']);

        return DB::transaction(function () use ($application) {
            $student = Student::create([
                'admission_number' => $this->generateAdmissionNumber(),
                'first_name' => $application->applicant_first_name,
                'last_name' => $application->applicant_last_name,
                'date_of_birth' => $application->date_of_birth,
                'gender' => $application->gender,
                'status' => 'active',
            ]);

            $guardian = $this->findOrCreateGuardian($application);

            $student->guardians()->attach($guardian->id, [
                'relationship' => 'guardian',
                'is_primary' => true,
                'is_emergency_contact' => true,
            ]);

            $student->enrollments()->create([
                'academic_year_id' => $application->academic_year_id,
                'school_class_id' => $application->applying_for_class_id,
                'status' => 'active',
                'enrolled_at' => Carbon::now(),
            ]);

            $application->update(['status' => 'enrolled', 'student_id' => $student->id]);

            return $student;
        });
    }

    /**
     * Siblings share a parent, so reuse an existing guardian with the same
     * name and phone rather than creating a duplicate for every child. Fills
     * in an email on the existing record only if it has none.
     */
    protected function findOrCreateGuardian(AdmissionApplication $application): Guardian
    {
        $guardian = Guardian::query()
            ->where('phone', $application->guardian_phone)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($application->guardian_name)])
            ->first();

        if (! $guardian) {
            return Guardian::create([
                'name' => $application->guardian_name,
                'phone' => $application->guardian_phone,
                'email' => $application->guardian_email,
            ]);
        }

        if (! $guardian->email && $application->guardian_email) {
            $guardian->update(['email' => $application->guardian_email]);
        }

        return $guardian;
    }

    /**
     * Admission numbers are random, so retry on the (very unlikely) collision
     * instead of trusting the random suffix alone.
     */
    protected function generateAdmissionNumber(): string
    {
        do {
            $number = 'ADM-'.now()->format('y').'-'.strtoupper(Str::random(6));
        } while (Student::query()->where('admission_number', $number)->exists());

        return $number;
    }

    protected function assertStatus(AdmissionApplication $application, array $allowed): void
    {
        if (! in_array($application->status, $allowed, true)) {
            throw ValidationException::withMessages([
                'status' => "Application is '{$application->status}'; expected one of: ".implode(', ', $allowed),
            ]);
        }
    }
}
