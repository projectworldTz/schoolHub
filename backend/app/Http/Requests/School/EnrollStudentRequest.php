<?php

namespace App\Http\Requests\School;

use App\Models\AcademicYear;
use App\Models\Student;
use App\Models\Stream;
use App\Support\Tenancy\Tenant;
use Carbon\Carbon;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class EnrollStudentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('students.manage');
    }

    public function rules(): array
    {
        $schoolId = Tenant::id();

        return [
            'academic_year_id' => [
                'required', 'uuid',
                Rule::exists('academic_years', 'id')->where('school_id', $schoolId),
            ],
            'school_class_id' => [
                'required', 'uuid',
                Rule::exists('school_classes', 'id')->where('school_id', $schoolId),
            ],
            'stream_id' => [
                'nullable', 'uuid',
                Rule::exists('streams', 'id')->where('school_id', $schoolId),
            ],
            'enrolled_at' => ['required', 'date'],
            'status' => ['sometimes', Rule::in(['active', 'transferred', 'graduated', 'withdrawn'])],
        ];
    }

    /**
     * Two checks the field rules can't express: the enrollment date must not
     * fall after the academic year has ended, and a stream with a set capacity
     * must not be filled past it. The stream check ignores this student's own
     * existing enrollment in that year, so a re-save doesn't count against
     * itself.
     */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $year = AcademicYear::query()->find($this->input('academic_year_id'));

            if ($year?->end_date && $this->filled('enrolled_at')
                && Carbon::parse($this->input('enrolled_at'))->gt($year->end_date)) {
                $validator->errors()->add('enrolled_at', 'The enrollment date cannot be after the end of the academic year.');
            }

            $streamId = $this->input('stream_id');
            $stream = $streamId ? Stream::query()->find($streamId) : null;

            if ($stream?->capacity === null || ! $stream) {
                return;
            }

            $studentId = $this->route('student')?->getKey();

            $filled = \App\Models\StudentEnrollment::query()
                ->where('stream_id', $stream->id)
                ->where('academic_year_id', $this->input('academic_year_id'))
                ->where('status', 'active')
                ->when($studentId, fn ($q) => $q->where('student_id', '!=', $studentId))
                ->count();

            if ($filled >= $stream->capacity) {
                $validator->errors()->add('stream_id', "This stream is full (capacity {$stream->capacity}).");
            }
        });
    }
}
