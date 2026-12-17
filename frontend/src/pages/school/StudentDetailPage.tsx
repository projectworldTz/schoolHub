import { useFeeManagementEnabled } from '@/hooks/useFeeManagement'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { isAxiosError } from 'axios'
import { Check, Copy, Trash2, Upload } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { StudentStatusBadge } from '@/components/school/StudentStatusBadge'
import { studentInitials } from '@/lib/studentInitials'
import { QRCodeSVG } from 'qrcode.react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { apiOrigin } from '@/api/client'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useAttachGuardian,
  useDeleteDocument,
  useDetachGuardian,
  useEnrollments,
  useEnrollStudent,
  useGrantGuardianPortalAccess,
  useStudent,
  useStudentDocuments,
  useUpdateStudent,
  useUploadStudentDocument,
} from '@/hooks/useStudents'
import type { Student } from '@/types/students'
import { useAcademicYears } from '@/hooks/useSchoolSetup'
import { useClasses, useStreams } from '@/hooks/useAcademics'
import { useExams, useReportCard, useSetReportCardRemark } from '@/hooks/useExams'
import { useStudentAttendanceHistory } from '@/hooks/useAttendance'
import {
  useExcludeStudentFee,
  useFeeCategories,
  useIncludeStudentFee,
  useStudentFeeExclusions,
  useUpdateStudentFeeExclusion,
} from '@/hooks/useFinance'
import { reportCardPdfUrl } from '@/api/exams'
import { Textarea } from '@/components/ui/textarea'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { AttendanceTrendChart } from '@/components/school/AttendanceTrendChart'
import { AttendanceStatusBadge } from '@/components/school/AttendanceStatusBadge'

function AttendanceCard({ studentId }: { studentId: string }) {
  const { data, isLoading } = useStudentAttendanceHistory(studentId)

  return (
    <Card className="border-none shadow-sm">
      <CardHeader>
        <CardTitle>Attendance</CardTitle>
        <CardDescription>Monthly attendance rate trend, with the most recent daily records below.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && <AttendanceTrendChart data={data?.trend ?? []} />}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Remarks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!isLoading && data?.records.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  No attendance recorded yet.
                </TableCell>
              </TableRow>
            )}
            {data?.records.slice(0, 10).map((record) => (
              <TableRow key={record.id}>
                <TableCell>{record.date}</TableCell>
                <TableCell>
                  <AttendanceStatusBadge status={record.status} />
                </TableCell>
                <TableCell>{record.remarks ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

const guardianSchema = z.object({
  name: z.string().min(1, 'Required'),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  relationship: z.string().min(1, 'Required'),
  is_primary: z.boolean().default(false),
  is_emergency_contact: z.boolean().default(false),
})

function AddGuardianDialog({ studentId }: { studentId: string }) {
  const [open, setOpen] = useState(false)
  const attach = useAttachGuardian(studentId)
  const form = useForm({
    resolver: zodResolver(guardianSchema),
    defaultValues: { name: '', phone: '', email: '', relationship: '', is_primary: false, is_emergency_contact: false },
  })

  function onSubmit(values: z.infer<typeof guardianSchema>) {
    attach.mutate(values, {
      onSuccess: () => {
        toast.success('Guardian added')
        form.reset()
        setOpen(false)
      },
      onError: (error) => {
        const message = isAxiosError(error)
          ? (error.response?.data?.message ?? 'Could not add guardian')
          : 'Something went wrong'
        toast.error(message)
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">Add guardian</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add guardian</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="relationship"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Relationship</FormLabel>
                  <FormControl>
                    <Input placeholder="father, mother, guardian…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={attach.isPending}>
                {attach.isPending ? 'Saving…' : 'Add guardian'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

const enrollSchema = z.object({
  academic_year_id: z.string().min(1, 'Required'),
  school_class_id: z.string().min(1, 'Required'),
  stream_id: z.string().optional(),
  enrolled_at: z.string().min(1, 'Required'),
})

function EnrollDialog({ studentId }: { studentId: string }) {
  const [open, setOpen] = useState(false)
  const { data: academicYears } = useAcademicYears.useList()
  const { data: classes } = useClasses.useList()
  const { data: streams } = useStreams.useList()
  const enroll = useEnrollStudent(studentId)
  const form = useForm({
    resolver: zodResolver(enrollSchema),
    defaultValues: { academic_year_id: '', school_class_id: '', stream_id: '', enrolled_at: '' },
  })

  function onSubmit(values: z.infer<typeof enrollSchema>) {
    enroll.mutate(values, {
      onSuccess: () => {
        toast.success('Student enrolled')
        form.reset()
        setOpen(false)
      },
      onError: (error) => {
        const message = isAxiosError(error)
          ? (error.response?.data?.message ?? 'Could not enroll student')
          : 'Something went wrong'
        toast.error(message)
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">Enroll</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enroll student</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="academic_year_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Academic year</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {academicYears?.map((y) => (
                        <SelectItem key={y.id} value={y.id}>
                          {y.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="school_class_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Class</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {classes?.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="stream_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Stream (optional)</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {streams?.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="enrolled_at"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Enrolled on</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={enroll.isPending}>
                {enroll.isPending ? 'Saving…' : 'Enroll'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function DocumentsCard({ studentId }: { studentId: string }) {
  const { data: documents, isLoading } = useStudentDocuments(studentId)
  const upload = useUploadStudentDocument(studentId)
  const remove = useDeleteDocument(studentId)
  const [pendingDeleteDocId, setPendingDeleteDocId] = useState<string | null>(null)

  function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    upload.mutate(file, {
      onSuccess: () => toast.success('Document uploaded'),
      onError: (error) => {
        const message = isAxiosError(error)
          ? (error.response?.data?.message ?? 'Could not upload document')
          : 'Something went wrong'
        toast.error(message)
      },
    })
    e.target.value = ''
  }

  return (
    <Card className="border-none shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Documents</CardTitle>
        <Button size="sm" variant="outline" asChild>
          <label className="cursor-pointer">
            <Upload className="size-4" /> Upload
            <input type="file" className="hidden" onChange={handleUpload} />
          </label>
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && documents?.length === 0 && (
          <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
        )}
        {documents?.map((doc) => (
          <div key={doc.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
            <span>{doc.name}</span>
            <Button variant="ghost" size="icon" onClick={() => setPendingDeleteDocId(doc.id)}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </CardContent>
      <ConfirmDialog
        open={pendingDeleteDocId !== null}
        onOpenChange={(open) => !open && setPendingDeleteDocId(null)}
        title="Delete this document?"
        description="This can't be undone."
        onConfirm={() => {
          if (pendingDeleteDocId) remove.mutate(pendingDeleteDocId)
          setPendingDeleteDocId(null)
        }}
      />
    </Card>
  )
}

function GrantPortalAccessDialog({
  studentId,
  guardianId,
  guardianEmail,
}: {
  studentId: string
  guardianId: string
  guardianEmail: string | null
}) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState(guardianEmail ?? '')
  const [result, setResult] = useState<{ email: string; temporary_password: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const grant = useGrantGuardianPortalAccess(studentId)

  async function handleCopy() {
    if (!result) return
    await navigator.clipboard.writeText(result.temporary_password)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleSubmit() {
    grant.mutate(
      { guardianId, email },
      {
        onSuccess: (data) => {
          setResult(data)
          toast.success('Portal access granted')
        },
        onError: (error) => {
          const message = isAxiosError(error)
            ? (error.response?.data?.message ?? 'Could not grant portal access')
            : 'Something went wrong'
          toast.error(message)
        },
      }
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setResult(null)
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Grant access
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Grant parent portal access</DialogTitle>
        </DialogHeader>
        {result ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              An activation email was sent to <span className="font-medium text-foreground">{result.email}</span> —
              the parent can set their own password by following the link inside. You can also log in as them
              directly with this one-time password, e.g. to test access yourself; copy it now, it won't be shown
              again, and they'll be asked to set their own on first use.
            </p>
            <div className="flex items-center gap-2 rounded-md border bg-muted p-3">
              <code className="flex-1 break-all text-sm">{result.temporary_password}</code>
              <Button size="icon" variant="ghost" onClick={handleCopy} type="button">
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Guardian email</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="parent@example.com" />
            </div>
            <DialogFooter>
              <Button onClick={handleSubmit} disabled={grant.isPending || !email}>
                {grant.isPending ? 'Granting…' : 'Grant access'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ClassTeacherRemarkEditor({
  examId,
  studentId,
  initialRemark,
}: {
  examId: string
  studentId: string
  initialRemark: string | null | undefined
}) {
  const [remark, setRemark] = useState(initialRemark ?? '')
  const save = useSetReportCardRemark(examId, studentId)

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Class teacher's remark</p>
      <Textarea
        value={remark}
        onChange={(e) => setRemark(e.target.value)}
        placeholder="e.g. Good effort this term, needs to work on Chemistry."
        rows={2}
      />
      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={save.isPending}
          onClick={() => save.mutate(remark, { onSuccess: () => toast.success('Remark saved') })}
        >
          {save.isPending ? 'Saving…' : 'Save remark'}
        </Button>
      </div>
    </div>
  )
}

function ReportCardsCard({ studentId }: { studentId: string }) {
  const { data: academicYears } = useAcademicYears.useList()
  const [academicYearId, setAcademicYearId] = useState('')
  const [examId, setExamId] = useState('')
  const { data: exams } = useExams(academicYearId)
  const { data: reportCard, isLoading } = useReportCard(studentId, examId)

  return (
    <Card className="border-none shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle>Report card</CardTitle>
          <CardDescription>
            <div className="mt-2 flex flex-wrap gap-3">
              <Select value={academicYearId} onValueChange={(v) => { setAcademicYearId(v); setExamId('') }}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Academic year" />
                </SelectTrigger>
                <SelectContent>
                  {academicYears?.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={examId} onValueChange={setExamId}>
                <SelectTrigger className="w-56">
                  <SelectValue placeholder="Exam" />
                </SelectTrigger>
                <SelectContent>
                  {exams?.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardDescription>
        </div>
        {examId && reportCard && (
          <Button size="sm" variant="outline" onClick={() => window.open(reportCardPdfUrl(studentId, examId), '_blank')}>
            Download PDF
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {!examId && <p className="text-sm text-muted-foreground">Choose an academic year and exam.</p>}
        {examId && isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {examId && !isLoading && reportCard && (
          <div className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Marks</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Subject rank</TableHead>
                  <TableHead>Remarks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reportCard.subjects.map((s) => (
                  <TableRow key={s.subject_name}>
                    <TableCell>{s.subject_name}</TableCell>
                    <TableCell>
                      {s.marks_obtained ?? '—'} / {s.max_marks}
                    </TableCell>
                    <TableCell>{s.grade ? <Badge>{s.grade}</Badge> : '—'}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {s.subject_position ? `${s.subject_position} / ${s.subject_size}` : '—'}
                    </TableCell>
                    <TableCell>{s.remarks ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex flex-wrap items-center gap-6 rounded-lg border p-3 text-sm">
              <p>
                <span className="text-muted-foreground">Total:</span> {reportCard.summary.total_obtained} /{' '}
                {reportCard.summary.total_max}
              </p>
              <p>
                <span className="text-muted-foreground">Average:</span> {reportCard.summary.average_percentage ?? '—'}%
              </p>
              <p>
                <span className="text-muted-foreground">Overall grade:</span>{' '}
                {reportCard.summary.overall_grade ? <Badge>{reportCard.summary.overall_grade}</Badge> : '—'}
              </p>
              <p>
                <span className="text-muted-foreground">Class position:</span>{' '}
                {reportCard.summary.class_position
                  ? `${reportCard.summary.class_position} of ${reportCard.summary.class_size}`
                  : '—'}
              </p>
            </div>

            {reportCard.summary.performance_message && (
              <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                <p className="font-medium">
                  {reportCard.summary.performance_message.emoji} {reportCard.summary.performance_message.title}
                </p>
                <p className="mt-1 text-muted-foreground">{reportCard.summary.performance_message.message}</p>
              </div>
            )}

            <ClassTeacherRemarkEditor
              examId={examId}
              studentId={studentId}
              initialRemark={reportCard.summary.class_teacher_remark}
            />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const excludeFeeSchema = z.object({
  reason: z.string().max(1000).optional(),
})

function ExcludeFeeDialog({
  studentId,
  academicYearId,
  feeCategoryId,
  feeCategoryName,
}: {
  studentId: string
  academicYearId: string
  feeCategoryId: string
  feeCategoryName: string
}) {
  const [open, setOpen] = useState(false)
  const exclude = useExcludeStudentFee(studentId)
  const form = useForm({ resolver: zodResolver(excludeFeeSchema), defaultValues: { reason: '' } })

  function onSubmit(values: z.infer<typeof excludeFeeSchema>) {
    exclude.mutate(
      { fee_category_id: feeCategoryId, academic_year_id: academicYearId, reason: values.reason || undefined },
      {
        onSuccess: ({ adjustedInvoices }) => {
          toast.success(
            adjustedInvoices.length > 0
              ? `Excluded from ${feeCategoryName} — ${adjustedInvoices.length} invoice(s) adjusted`
              : `Excluded from ${feeCategoryName}`
          )
          form.reset()
          setOpen(false)
        },
        onError: (error) => {
          const message = isAxiosError(error)
            ? (error.response?.data?.message ?? 'Could not exclude this fee')
            : 'Something went wrong'
          toast.error(message)
        },
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Exclude
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exclude from {feeCategoryName}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason (optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="e.g. does not use school transport" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={exclude.isPending}>
                {exclude.isPending ? 'Excluding…' : 'Exclude'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function EditExclusionReasonDialog({
  studentId,
  exclusionId,
  feeCategoryName,
  currentReason,
}: {
  studentId: string
  exclusionId: string
  feeCategoryName: string
  currentReason: string | null
}) {
  const [open, setOpen] = useState(false)
  const update = useUpdateStudentFeeExclusion(studentId)
  const form = useForm({
    resolver: zodResolver(excludeFeeSchema),
    defaultValues: { reason: currentReason ?? '' },
  })

  function onSubmit(values: z.infer<typeof excludeFeeSchema>) {
    update.mutate(
      { exclusionId, reason: values.reason ?? '' },
      {
        onSuccess: () => {
          toast.success('Reason updated')
          setOpen(false)
        },
        onError: (error) => {
          const message = isAxiosError(error)
            ? (error.response?.data?.message ?? 'Could not update this exclusion')
            : 'Something went wrong'
          toast.error(message)
        },
      }
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) form.reset({ reason: currentReason ?? '' })
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit exclusion reason — {feeCategoryName}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason (optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="e.g. does not use school transport" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function FeeExclusionsCard({ studentId }: { studentId: string }) {
  const { data: academicYears } = useAcademicYears.useList()
  const [academicYearId, setAcademicYearId] = useState('')
  const { data: categories } = useFeeCategories.useList()
  const { data: exclusions, isLoading } = useStudentFeeExclusions(studentId, academicYearId)
  const include = useIncludeStudentFee(studentId)
  const [pendingIncludeId, setPendingIncludeId] = useState<string | null>(null)

  const optionalCategories = categories?.filter((c) => c.is_optional) ?? []

  return (
    <Card className="border-none shadow-sm">
      <CardHeader>
        <CardTitle>Fee exclusions</CardTitle>
        <CardDescription>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Select value={academicYearId} onValueChange={setAcademicYearId}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Academic year" />
              </SelectTrigger>
              <SelectContent>
                {academicYears?.map((y) => (
                  <SelectItem key={y.id} value={y.id}>
                    {y.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span>
              Exclude this student from optional fee categories that don't apply to them (transport, uniform,
              activities…). Mandatory categories always apply.
            </span>
          </div>
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!academicYearId && <p className="text-sm text-muted-foreground">Choose an academic year.</p>}
        {academicYearId && optionalCategories.length === 0 && (
          <p className="text-sm text-muted-foreground">No optional fee categories are set up yet.</p>
        )}
        {academicYearId && optionalCategories.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fee category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="w-48" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                optionalCategories.map((category) => {
                  const exclusion = exclusions?.find((e) => e.fee_category_id === category.id)
                  return (
                    <TableRow key={category.id}>
                      <TableCell>{category.name}</TableCell>
                      <TableCell>
                        {exclusion ? (
                          <Badge variant="secondary">Excluded</Badge>
                        ) : (
                          <Badge variant="outline">Included</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{exclusion?.reason ?? '—'}</TableCell>
                      <TableCell>
                        {exclusion ? (
                          <div className="flex items-center justify-end gap-1">
                            <EditExclusionReasonDialog
                              studentId={studentId}
                              exclusionId={exclusion.id}
                              feeCategoryName={category.name}
                              currentReason={exclusion.reason}
                            />
                            <Button size="sm" variant="ghost" onClick={() => setPendingIncludeId(exclusion.id)}>
                              Restore
                            </Button>
                          </div>
                        ) : (
                          <ExcludeFeeDialog
                            studentId={studentId}
                            academicYearId={academicYearId}
                            feeCategoryId={category.id}
                            feeCategoryName={category.name}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <ConfirmDialog
        open={pendingIncludeId !== null}
        onOpenChange={(open) => !open && setPendingIncludeId(null)}
        title="Restore this fee for the student?"
        description="It will apply again the next time invoices are generated for this academic year. Already-generated invoices are not changed retroactively."
        confirmLabel="Restore"
        onConfirm={() => {
          if (pendingIncludeId) {
            include.mutate(pendingIncludeId, {
              onSuccess: () => toast.success('Fee restored'),
              onError: () => toast.error('Could not restore this fee'),
            })
          }
          setPendingIncludeId(null)
        }}
      />
    </Card>
  )
}

const editStudentSchema = z.object({
  admission_number: z.string().min(1, 'Required'),
  first_name: z.string().min(1, 'Required'),
  last_name: z.string().min(1, 'Required'),
  status: z.enum(['active', 'graduated', 'transferred', 'withdrawn']),
  enrollment_year: z.string().optional(),
  school_class_id: z.string().optional(),
  stream_id: z.string().optional(),
})

/**
 * Class and branch aren't columns on the student themselves — a student's
 * "current" class comes from their latest active StudentEnrollment, and
 * branch is derived from that class (SchoolClass belongsTo Branch). So
 * changing class here creates a new enrollment (same academic year, dated
 * today) rather than editing the student row — the same mechanism the
 * separate "Enroll" button already uses. It only fires if the class or
 * stream actually changed, so re-saving the form without touching them
 * doesn't spawn a duplicate enrollment.
 */
function EditStudentDialog({ student, onOpenChange }: { student: Student; onOpenChange: (open: boolean) => void }) {
  const { data: classes } = useClasses.useList()
  const { data: streams } = useStreams.useList()
  const updateStudent = useUpdateStudent(student.id)
  const enrollStudent = useEnrollStudent(student.id)
  const currentEnrollment = student.current_enrollment

  const form = useForm({
    resolver: zodResolver(editStudentSchema),
    defaultValues: {
      admission_number: student.admission_number,
      first_name: student.first_name,
      last_name: student.last_name,
      status: student.status,
      enrollment_year: student.enrollment_year ? String(student.enrollment_year) : '',
      school_class_id: currentEnrollment?.school_class_id ?? '',
      stream_id: currentEnrollment?.stream_id ?? '',
    },
  })

  const selectedClassId = form.watch('school_class_id')
  const selectedClass = classes?.find((c) => c.id === selectedClassId)
  const classStreams = streams?.filter((s) => s.school_class_id === selectedClassId) ?? []

  function onSubmit(values: z.infer<typeof editStudentSchema>) {
    updateStudent.mutate(
      {
        admission_number: values.admission_number,
        first_name: values.first_name,
        last_name: values.last_name,
        status: values.status,
        enrollment_year: values.enrollment_year ? Number(values.enrollment_year) : undefined,
      },
      {
        onSuccess: () => {
          const classChanged =
            values.school_class_id &&
            (values.school_class_id !== currentEnrollment?.school_class_id ||
              (values.stream_id ?? '') !== (currentEnrollment?.stream_id ?? ''))

          if (!classChanged) {
            toast.success('Student updated')
            onOpenChange(false)
            return
          }

          if (!currentEnrollment) {
            toast.success('Student updated')
            toast.info('Use "Enroll" below to assign this student to a class for the first time.')
            onOpenChange(false)
            return
          }

          enrollStudent.mutate(
            {
              academic_year_id: currentEnrollment.academic_year_id,
              school_class_id: values.school_class_id!,
              stream_id: values.stream_id || undefined,
              enrolled_at: new Date().toISOString().slice(0, 10),
            },
            {
              onSuccess: () => {
                toast.success('Student updated')
                onOpenChange(false)
              },
              onError: (error) => {
                const message = isAxiosError(error)
                  ? (error.response?.data?.message ?? 'Could not update class')
                  : 'Something went wrong'
                toast.error(message)
              },
            }
          )
        },
        onError: (error) => {
          const message = isAxiosError(error)
            ? (error.response?.data?.message ?? 'Could not update student')
            : 'Something went wrong'
          toast.error(message)
        },
      }
    )
  }

  const saving = updateStudent.isPending || enrollStudent.isPending

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit student</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="admission_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Admission number</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="first_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>First name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="last_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Last name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="graduated">Graduated</SelectItem>
                        <SelectItem value="transferred">Transferred</SelectItem>
                        <SelectItem value="withdrawn">Withdrawn</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="enrollment_year"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Enrollment year (optional)</FormLabel>
                    <FormControl>
                      <Input type="number" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="school_class_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Class</FormLabel>
                  <Select
                    onValueChange={(value) => {
                      field.onChange(value)
                      form.setValue('stream_id', '')
                    }}
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="No class" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {classes?.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {selectedClassId && classStreams.length > 0 && (
              <FormField
                control={form.control}
                name="stream_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stream (optional)</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="No stream" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {classStreams.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <div>
              <p className="text-sm text-muted-foreground">Branch</p>
              <p className="text-sm">{selectedClass?.branch_name ?? 'No branch — set by the class chosen above'}</p>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

export function StudentDetailPage() {
  const feeEnabled = useFeeManagementEnabled()
  const { id } = useParams<{ id: string }>()
  const studentId = id ?? ''
  const { data: student, isLoading } = useStudent(studentId)
  const { data: enrollments } = useEnrollments(studentId)
  const detachGuardian = useDetachGuardian(studentId)
  const [pendingDetachGuardianId, setPendingDetachGuardianId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  if (isLoading || !student) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 w-full rounded-xl" />
        <div className="grid gap-6 xl:grid-cols-3">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl xl:col-span-2" />
        </div>
      </div>
    )
  }

  const currentEnrollment = enrollments?.find((e) => e.status === 'active') ?? enrollments?.[0]
  const classLabel = currentEnrollment?.school_class_name
    ? `${currentEnrollment.school_class_name}${currentEnrollment.stream_name ? ` (${currentEnrollment.stream_name})` : ''}`
    : null

  const facts: [string, string][] = [
    ['Date of birth', student.date_of_birth?.slice(0, 10) ?? '—'],
    ['Gender', student.gender ?? '—'],
    ['Enrollment year', student.enrollment_year ? String(student.enrollment_year) : '—'],
    ['Blood group', student.blood_group ?? '—'],
    ['Emergency contact', student.emergency_contact_name ?? '—'],
  ]

  return (
    <div className="space-y-6">
      <Breadcrumbs extra={student.full_name} />

      <Card className="overflow-hidden border-none shadow-sm">
        <div className="h-24 bg-sidebar" />
        <CardContent className="-mt-12 flex flex-wrap items-end justify-between gap-4 pt-0">
          <div className="flex min-w-0 items-end gap-4">
            <span className="flex size-24 shrink-0 items-center justify-center rounded-2xl border-4 border-card bg-primary text-3xl font-semibold text-primary-foreground shadow-sm">
              {studentInitials(student)}
            </span>
            <div className="min-w-0 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{student.full_name}</h1>
                <StudentStatusBadge status={student.status} />
              </div>
              <p className="text-sm text-muted-foreground">
                Admission #{student.admission_number}
                {classLabel && <> · {classLabel}</>}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  Documents
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() =>
                    window.open(`${apiOrigin}/api/school/students/${studentId}/certificate?type=enrollment`, '_blank')
                  }
                >
                  Certificate of enrollment
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    window.open(`${apiOrigin}/api/school/students/${studentId}/certificate?type=completion`, '_blank')
                  }
                >
                  Certificate of completion
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => window.open(`${apiOrigin}/api/school/students/${studentId}/transcript`, '_blank')}
                >
                  Academic transcript
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardContent>
      </Card>

      {editing && <EditStudentDialog student={student} onOpenChange={setEditing} />}

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="space-y-6">
          <Card className="border-none shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Profile</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                {facts.map(([label, value]) => (
                  <div key={label} className={label === 'Emergency contact' ? 'col-span-2' : undefined}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-0.5 font-medium capitalize">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Student QR code</CardTitle>
              <CardDescription>
                Print this on the student's ID card or a report. Scanning it takes a parent straight to this student's
                performance and fees, once they sign in as a linked guardian.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-4">
              <div className="rounded-xl border bg-white p-3">
                <QRCodeSVG value={`${window.location.origin}/scan/${student.qr_code}`} size={112} />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Code</p>
                <p className="truncate font-mono text-xs">{student.qr_code}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-base">Guardians</CardTitle>
              <AddGuardianDialog studentId={studentId} />
            </CardHeader>
            <CardContent className="space-y-3">
              {student.guardians?.length === 0 && (
                <p className="text-sm text-muted-foreground">No guardians linked yet.</p>
              )}
              {student.guardians?.map((guardian) => (
                <div key={guardian.id} className="rounded-xl border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{guardian.name}</p>
                      <p className="truncate text-xs text-muted-foreground capitalize">
                        {guardian.relationship ?? 'Guardian'}
                        {guardian.phone ? ` · ${guardian.phone}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${guardian.name}`}
                      onClick={() => setPendingDetachGuardianId(guardian.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  <div className="mt-2">
                    {guardian.has_portal_access ? (
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                        Portal access on
                      </Badge>
                    ) : (
                      <GrantPortalAccessDialog
                        studentId={studentId}
                        guardianId={guardian.id}
                        guardianEmail={guardian.email}
                      />
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
            <ConfirmDialog
              open={pendingDetachGuardianId !== null}
              onOpenChange={(open) => !open && setPendingDetachGuardianId(null)}
              title="Remove this guardian from the student?"
              description="This can't be undone."
              confirmLabel="Remove"
              onConfirm={() => {
                if (pendingDetachGuardianId) detachGuardian.mutate(pendingDetachGuardianId)
                setPendingDetachGuardianId(null)
              }}
            />
          </Card>
        </div>

        <div className="space-y-6 xl:col-span-2">
          <Card className="border-none shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-base">Enrollment history</CardTitle>
              <EnrollDialog studentId={studentId} />
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-xl border">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Academic year</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Stream</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {enrollments?.length === 0 && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                          No enrollment history yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {enrollments?.map((enr) => (
                      <TableRow key={enr.id}>
                        <TableCell className="font-medium">{enr.academic_year_name}</TableCell>
                        <TableCell>{enr.school_class_name}</TableCell>
                        <TableCell className="text-muted-foreground">{enr.stream_name ?? '—'}</TableCell>
                        <TableCell>
                          <StudentStatusBadge status={enr.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <AttendanceCard studentId={studentId} />
          {feeEnabled && <FeeExclusionsCard studentId={studentId} />}
          <DocumentsCard studentId={studentId} />
          <ReportCardsCard studentId={studentId} />
        </div>
      </div>
    </div>
  )
}
