<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\AdmissionApplication;
use App\Models\SchoolClass;
use App\Models\Stream;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\SetsUpTenant;
use Tests\TestCase;

/**
 * Regression tests for the access-control and data-hygiene fixes: who may
 * grant roles or touch the School Owner, who may read users, students and
 * admissions, how enrollments and admissions are validated, and how staff
 * removal and password changes end access.
 */
class AccessHardeningTest extends TestCase
{
    use RefreshDatabase, SetsUpTenant;

    private function academicYear($school): AcademicYear
    {
        return AcademicYear::create([
            'school_id' => $school->id,
            'name' => '2026',
            'start_date' => '2026-01-01',
            'end_date' => '2026-12-31',
            'is_current' => true,
        ]);
    }

    private function student($school, string $first = 'Amina'): Student
    {
        return Student::create([
            'school_id' => $school->id,
            'admission_number' => 'T-'.Str::upper(Str::random(6)),
            'first_name' => $first,
            'last_name' => 'Test',
            'status' => 'active',
        ]);
    }

    private function enrol($school, Student $student, AcademicYear $year, SchoolClass $class, ?Stream $stream = null): void
    {
        StudentEnrollment::create([
            'school_id' => $school->id,
            'student_id' => $student->id,
            'academic_year_id' => $year->id,
            'school_class_id' => $class->id,
            'stream_id' => $stream?->id,
            'status' => 'active',
            'enrolled_at' => '2026-02-01',
        ]);
    }

    // ── Role granting and protected accounts ────────────────────────────────

    public function test_a_principal_cannot_create_a_school_owner(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $principal = $this->createUser($school, 'Principal');

        $this->actingAs($principal, 'web')->postJson('/api/school/users', [
            'name' => 'Second Owner',
            'roles' => ['School Owner'],
        ])->assertForbidden();
    }

    public function test_the_school_owner_can_still_create_users_with_any_role(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $owner = $this->createUser($school, 'School Owner');

        $this->actingAs($owner, 'web')->postJson('/api/school/users', [
            'name' => 'Deputy Owner',
            'roles' => ['Principal'],
        ])->assertCreated();
    }

    public function test_a_vice_principal_cannot_promote_someone_to_principal(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $vp = $this->createUser($school, 'Vice Principal');
        $teacher = $this->createUser($school, 'Subject Teacher');

        $this->actingAs($vp, 'web')->putJson("/api/school/users/{$teacher->id}", [
            'roles' => ['Principal'],
        ])->assertForbidden();
    }

    public function test_a_principal_cannot_change_their_own_roles(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $principal = $this->createUser($school, 'Principal');

        $this->actingAs($principal, 'web')->putJson("/api/school/users/{$principal->id}", [
            'roles' => ['School Owner'],
        ])->assertForbidden();
    }

    public function test_a_principal_cannot_change_the_school_owners_email(): void
    {
        // Changing the owner's email and then resetting the password would
        // hand the account to whoever controls the new address.
        $this->seedPermissions();
        $school = $this->createSchool();
        $owner = $this->createUser($school, 'School Owner');
        $principal = $this->createUser($school, 'Principal');

        $this->actingAs($principal, 'web')->putJson("/api/school/users/{$owner->id}", [
            'email' => 'attacker@example.com',
        ])->assertForbidden();

        $this->assertNotEquals('attacker@example.com', $owner->fresh()->email);
    }

    public function test_a_principal_cannot_add_an_email_to_the_school_owner(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $owner = $this->createUser($school, 'School Owner');
        $principal = $this->createUser($school, 'Principal');

        $this->actingAs($principal, 'web')->putJson("/api/school/users/{$owner->id}/email", [
            'email' => 'attacker@example.com',
        ])->assertForbidden();
    }

    public function test_a_principal_cannot_remove_the_school_owner(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $owner = $this->createUser($school, 'School Owner');
        $principal = $this->createUser($school, 'Principal');

        $this->actingAs($principal, 'web')->deleteJson("/api/school/users/{$owner->id}")->assertForbidden();
    }

    // ── User directory ──────────────────────────────────────────────────────

    public function test_a_teacher_cannot_list_or_view_users(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $teacher = $this->createUser($school, 'Subject Teacher');
        $other = $this->createUser($school, 'Subject Teacher');

        $this->actingAs($teacher, 'web')->getJson('/api/school/users')->assertForbidden();
        $this->actingAs($teacher, 'web')->getJson("/api/school/users/{$other->id}")->assertForbidden();
    }

    public function test_hr_officer_can_still_view_users(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $hr = $this->createUser($school, 'HR Officer');

        $this->actingAs($hr, 'web')->getJson('/api/school/users')->assertOk();
    }

    // ── Students ────────────────────────────────────────────────────────────

    public function test_a_teacher_only_sees_students_in_their_assigned_classes(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $mine = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $theirs = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 2', 'level' => 2]);

        $teacher = $this->createUser($school, 'Subject Teacher');
        $teacher->assignedClasses()->attach($mine->id);

        $inClass = $this->student($school, 'Inside');
        $outside = $this->student($school, 'Outside');
        $this->enrol($school, $inClass, $year, $mine);
        $this->enrol($school, $outside, $year, $theirs);

        $response = $this->actingAs($teacher, 'web')->getJson('/api/school/students');
        $response->assertOk();
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($inClass->id, $ids);
        $this->assertNotContains($outside->id, $ids);

        $this->actingAs($teacher, 'web')->getJson("/api/school/students/{$outside->id}")->assertNotFound();
        $this->actingAs($teacher, 'web')->getJson("/api/school/students/{$outside->id}/enrollments")->assertNotFound();
        $this->actingAs($teacher, 'web')->getJson("/api/school/students/{$outside->id}/documents")->assertNotFound();
    }

    public function test_office_roles_still_see_every_student(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $student = $this->student($school);
        $this->enrol($school, $student, $year, $class);

        $bursar = $this->createUser($school, 'Bursar');

        $response = $this->actingAs($bursar, 'web')->getJson('/api/school/students');
        $response->assertOk();
        $this->assertContains($student->id, collect($response->json('data'))->pluck('id')->all());
        $this->actingAs($bursar, 'web')->getJson("/api/school/students/{$student->id}")->assertOk();
    }

    public function test_page_size_is_capped(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $bursar = $this->createUser($school, 'Bursar');

        $response = $this->actingAs($bursar, 'web')->getJson('/api/school/students?per_page=100000');

        $response->assertOk();
        $this->assertLessThanOrEqual(100, $response->json('meta.per_page'));
    }

    // ── Enrollment ──────────────────────────────────────────────────────────

    public function test_enrollment_into_a_full_stream_is_refused(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $stream = Stream::create([
            'school_id' => $school->id,
            'school_class_id' => $class->id,
            'academic_year_id' => $year->id,
            'name' => 'A',
            'capacity' => 1,
        ]);
        $this->enrol($school, $this->student($school, 'Already'), $year, $class, $stream);

        $admin = $this->createUser($school, 'Registrar');
        $newcomer = $this->student($school, 'Newcomer');

        $this->actingAs($admin, 'web')->postJson("/api/school/students/{$newcomer->id}/enrollments", [
            'academic_year_id' => $year->id,
            'school_class_id' => $class->id,
            'stream_id' => $stream->id,
            'enrolled_at' => '2026-02-01',
        ])->assertUnprocessable()->assertJsonValidationErrors('stream_id');
    }

    public function test_enrollment_dated_after_the_academic_year_ends_is_refused(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $admin = $this->createUser($school, 'Registrar');
        $student = $this->student($school);

        $this->actingAs($admin, 'web')->postJson("/api/school/students/{$student->id}/enrollments", [
            'academic_year_id' => $year->id,
            'school_class_id' => $class->id,
            'enrolled_at' => '2027-03-01',
        ])->assertUnprocessable()->assertJsonValidationErrors('enrolled_at');
    }

    // ── Admissions ──────────────────────────────────────────────────────────

    private function admissionPayload(AcademicYear $year, SchoolClass $class, array $overrides = []): array
    {
        return array_merge([
            'academic_year_id' => $year->id,
            'applying_for_class_id' => $class->id,
            'applicant_first_name' => 'Juma',
            'applicant_last_name' => 'Ali',
            'guardian_name' => 'Fatuma Ali',
            'guardian_phone' => '+255700000001',
        ], $overrides);
    }

    public function test_a_teacher_cannot_read_admission_applications(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $application = AdmissionApplication::create($this->admissionPayload($year, $class) + ['school_id' => $school->id]);
        $teacher = $this->createUser($school, 'Subject Teacher');

        $this->actingAs($teacher, 'web')->getJson('/api/school/admissions')->assertForbidden();
        $this->actingAs($teacher, 'web')->getJson("/api/school/admissions/{$application->id}")->assertForbidden();
    }

    public function test_a_second_live_application_for_the_same_applicant_is_refused(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $officer = $this->createUser($school, 'Admissions Officer');

        $this->actingAs($officer, 'web')->postJson('/api/school/admissions', $this->admissionPayload($year, $class))
            ->assertCreated();
        $this->actingAs($officer, 'web')->postJson('/api/school/admissions', $this->admissionPayload($year, $class))
            ->assertUnprocessable();
    }

    public function test_an_enrolled_application_cannot_be_edited(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $officer = $this->createUser($school, 'Admissions Officer');

        $application = AdmissionApplication::create($this->admissionPayload($year, $class) + [
            'school_id' => $school->id,
            'status' => 'enrolled',
        ]);

        $this->actingAs($officer, 'web')->putJson("/api/school/admissions/{$application->id}", [
            'applicant_first_name' => 'Changed',
        ])->assertUnprocessable();
    }

    public function test_siblings_share_one_guardian_record(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $year = $this->academicYear($school);
        $class = SchoolClass::create(['school_id' => $school->id, 'name' => 'Form 1', 'level' => 1]);
        $officer = $this->createUser($school, 'Admissions Officer');

        $first = AdmissionApplication::create($this->admissionPayload($year, $class) + ['school_id' => $school->id, 'status' => 'accepted']);
        $second = AdmissionApplication::create($this->admissionPayload($year, $class, [
            'applicant_first_name' => 'Zawadi',
        ]) + ['school_id' => $school->id, 'status' => 'accepted']);

        $this->actingAs($officer, 'web')->postJson("/api/school/admissions/{$first->id}/enroll")->assertSuccessful();
        $this->actingAs($officer, 'web')->postJson("/api/school/admissions/{$second->id}/enroll")->assertSuccessful();

        $this->assertSame(1, \App\Models\Guardian::where('phone', '+255700000001')->count());
    }

    // ── Staff removal and password changes ─────────────────────────────────

    public function test_removing_a_staff_member_disables_their_login(): void
    {
        $this->seedPermissions();
        $school = $this->createSchool();
        $hr = $this->createUser($school, 'HR Officer');
        $teacher = $this->createUser($school, 'Subject Teacher');
        $profile = \App\Models\StaffProfile::create([
            'staff_number' => 'T-001',
            'school_id' => $school->id,
            'user_id' => $teacher->id,
        ]);
        $teacher->createToken('phone');

        $this->actingAs($hr, 'web')->deleteJson("/api/school/staff/{$profile->id}")->assertNoContent();

        $teacher->refresh();
        $this->assertFalse($teacher->is_active);
        $this->assertSame(0, $teacher->tokens()->count());
        $this->assertNotNull(User::withTrashed()->find($teacher->id), 'The user row must be kept, not deleted.');
    }
}
