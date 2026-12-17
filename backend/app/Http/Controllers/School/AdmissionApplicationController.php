<?php

namespace App\Http\Controllers\School;

use App\Http\Controllers\Controller;
use App\Http\Requests\School\AdmissionApplicationRequest;
use App\Http\Resources\School\AdmissionApplicationResource;
use App\Http\Resources\School\StudentResource;
use App\Models\AdmissionApplication;
use App\Services\School\AdmissionService;
use Illuminate\Http\Request;

class AdmissionApplicationController extends Controller
{
    public function __construct(protected AdmissionService $admissions) {}

    public function index(Request $request)
    {
        abort_unless($request->user()->can('admissions.manage'), 403);

        $applications = AdmissionApplication::query()
            ->with(['academicYear', 'applyingForClass.branch'])
            ->when($request->string('status')->isNotEmpty(), fn ($q) => $q->where('status', $request->string('status')))
            ->when($request->input('branch_id'), fn ($q, $id) => $q->whereHas(
                'applyingForClass',
                fn ($q) => $q->where('branch_id', $id)
            ))
            ->latest()
            ->paginate($this->perPage($request, 20));

        return AdmissionApplicationResource::collection($applications);
    }

    public function store(AdmissionApplicationRequest $request)
    {
        $data = $request->validated();
        $this->admissions->assertNotDuplicate($data);

        $application = AdmissionApplication::create($data);

        return new AdmissionApplicationResource($application);
    }

    public function show(Request $request, AdmissionApplication $admission)
    {
        abort_unless($request->user()->can('admissions.manage'), 403);

        return new AdmissionApplicationResource(
            $admission->load(['academicYear', 'applyingForClass', 'reviewer', 'documents'])
        );
    }

    public function update(AdmissionApplicationRequest $request, AdmissionApplication $admission)
    {
        // Once enrolled, the applicant's data has already been copied into a
        // Student and Guardian. Editing the application afterwards would leave
        // the two out of step, so the student record is the source of truth.
        abort_if($admission->status === 'enrolled', 422, 'An enrolled application can no longer be edited; update the student record instead.');

        $admission->update($request->validated());

        return new AdmissionApplicationResource($admission);
    }

    public function accept(Request $request, AdmissionApplication $admission)
    {
        abort_unless($request->user()->can('admissions.manage'), 403);

        return new AdmissionApplicationResource($this->admissions->accept($admission));
    }

    public function reject(Request $request, AdmissionApplication $admission)
    {
        abort_unless($request->user()->can('admissions.manage'), 403);

        return new AdmissionApplicationResource($this->admissions->reject($admission, $request->input('notes')));
    }

    public function enroll(Request $request, AdmissionApplication $admission)
    {
        abort_unless($request->user()->can('admissions.manage'), 403);

        $student = $this->admissions->enroll($admission);

        return new StudentResource(
            $student->load(['guardians', 'currentEnrollment.academicYear', 'currentEnrollment.schoolClass', 'currentEnrollment.stream'])
        );
    }
}
