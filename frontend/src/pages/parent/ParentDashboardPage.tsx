import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { isAxiosError } from 'axios'
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Megaphone,
  MessageCircle,
  NotebookPen,
  Send,
  Wallet,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useChildAttendance,
  useChildFees,
  useChildHomework,
  useChildResults,
  useMyChildren,
  useParentAnnouncements,
  useParentConversationMessages,
  useParentConversations,
  useSendParentMessage,
} from '@/hooks/useParentPortal'
import { useCurrentUser } from '@/hooks/useAuth'
import { isParentView, viewUrl, type ParentView } from '@/lib/parentViews'
import { useFeeManagementEnabled } from '@/hooks/useFeeManagement'
import { cn } from '@/lib/utils'
import { studentInitials } from '@/lib/studentInitials'
import { AttendanceTrendChart } from '@/components/school/AttendanceTrendChart'
import { AttendanceStatusBadge } from '@/components/school/AttendanceStatusBadge'
import { PerformanceTrendChart } from '@/components/school/PerformanceTrendChart'
import { ParentRewardCard } from '@/components/parent/ParentRewardCard'
import { FeesTable } from '@/components/parent/FeesTable'
import { ExamResultsList } from '@/components/parent/ExamResultsList'
import type { Student } from '@/types/students'
import type { ParentAnnouncementsResponse, ParentAttendanceRecord, ParentResultGroup } from '@/types/parent'
import type { Invoice } from '@/types/finance'

/** Subjects scoring under this percentage are flagged as needing attention. */
const PASS_MARK = 50

function percentOf(marks: string | null, max: string): number | null {
  const obtained = Number(marks)
  const total = Number(max)
  if (marks === null || !Number.isFinite(obtained) || !Number.isFinite(total) || total <= 0) return null
  return (obtained / total) * 100
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Parses an API date (YYYY-MM-DD, optionally with a time) as a local calendar day. */
function parseDay(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00`)
}

function formatDay(iso: string | null): string {
  if (!iso) return '—'
  return parseDay(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatMoney(amount: number): string {
  return amount.toLocaleString(undefined, { maximumFractionDigits: 0 })
}

function greetingFor(date: Date): string {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const DOT_STYLE: Record<ParentAttendanceRecord['status'], string> = {
  present: 'bg-emerald-500',
  absent: 'bg-red-500',
  late: 'bg-amber-500',
  excused: 'bg-blue-500',
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'primary',
}: {
  icon: typeof Wallet
  label: string
  value: string
  hint: string
  tone?: 'primary' | 'success' | 'warning' | 'danger'
}) {
  const toneClass = {
    primary: 'bg-primary/10 text-primary',
    success: 'bg-emerald-50 text-emerald-600',
    warning: 'bg-amber-50 text-amber-600',
    danger: 'bg-red-50 text-red-600',
  }[tone]
  return (
    <Card className="border-none shadow-sm transition-shadow hover:shadow-md">
      <CardContent className="flex items-start gap-4 p-5">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', toneClass)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="font-display mt-0.5 text-2xl font-semibold tracking-tight">{value}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function MonthCalendar({
  records,
  month,
  onMonthChange,
}: {
  records: ParentAttendanceRecord[]
  month: Date
  onMonthChange: (next: Date) => void
}) {
  const statusByDay = useMemo(() => {
    const map = new Map<string, ParentAttendanceRecord['status']>()
    for (const record of records) map.set(record.date.slice(0, 10), record.status)
    return map
  }, [records])

  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const today = dateKey(new Date())
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-medium">
          {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </p>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous month"
            onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next month"
            onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day} className="py-1 font-medium">
            {day}
          </div>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <div key={`blank-${index}`} />
          const key = dateKey(new Date(month.getFullYear(), month.getMonth(), day))
          const status = statusByDay.get(key)
          return (
            <div
              key={key}
              title={status ? `${key}: ${status}` : key}
              className={cn(
                'relative mx-auto flex aspect-square w-full max-w-10 flex-col items-center justify-center rounded-lg text-sm',
                key === today && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
                status && 'bg-muted/60 font-medium'
              )}
            >
              {day}
              {status && <span className={cn('absolute bottom-1 size-1.5 rounded-full', DOT_STYLE[status])} />}
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(Object.keys(DOT_STYLE) as ParentAttendanceRecord['status'][]).map((status) => (
          <span key={status} className="flex items-center gap-1.5 capitalize">
            <span className={cn('size-2 rounded-full', DOT_STYLE[status])} />
            {status}
          </span>
        ))}
      </div>
    </div>
  )
}

function messageTimeLabel(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const sameDay = date.toDateString() === new Date().toDateString()
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * Read/reply only — parents never start a conversation, they only reply
 * within a thread a school administrator already started with them.
 */
function ParentMessagesCard() {
  const [activeId, setActiveId] = useState('')
  const [draft, setDraft] = useState('')

  const { data: conversations, isLoading: conversationsLoading } = useParentConversations()
  const { data: thread, isLoading: threadLoading } = useParentConversationMessages(activeId)
  const send = useSendParentMessage(activeId)

  useEffect(() => {
    if (!activeId && conversations && conversations.length > 0) {
      setActiveId(conversations[0].id)
    }
  }, [activeId, conversations])

  const active = conversations?.find((c) => c.id === activeId)

  function handleSend() {
    const body = draft.trim()
    if (!body) return
    send.mutate(body, {
      onSuccess: () => setDraft(''),
      onError: (error) => {
        const message = isAxiosError(error)
          ? (error.response?.data?.message ?? 'Could not send message')
          : 'Something went wrong'
        toast.error(message)
      },
    })
  }

  if (!conversationsLoading && conversations?.length === 0) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <span className="flex items-center gap-2">
            <MessageCircle className="size-4" /> Messages
          </span>
        </CardTitle>
        <CardDescription>Direct messages from the school.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr]" style={{ minHeight: '22rem' }}>
          <div className="border-r">
            {conversationsLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
            <div className="divide-y">
              {conversations?.map((conversation) => (
                <button
                  key={conversation.id}
                  onClick={() => setActiveId(conversation.id)}
                  className={cn(
                    'flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-accent',
                    conversation.id === activeId && 'bg-accent'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{conversation.other_user_name ?? 'School'}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {messageTimeLabel(conversation.last_message_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">{conversation.last_message ?? 'No messages yet'}</span>
                    {conversation.unread_count > 0 && <Badge className="shrink-0">{conversation.unread_count}</Badge>}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col p-0">
            {!active && (
              <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
                Select a conversation.
              </div>
            )}
            {active && (
              <>
                <div className="border-b px-4 py-3 font-medium">{active.other_user_name}</div>
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {threadLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
                  {thread?.data.map((message) => (
                    <div key={message.id} className={cn('flex', message.is_mine ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'max-w-[75%] rounded-2xl px-3 py-2 text-sm',
                          message.is_mine ? 'bg-primary text-primary-foreground' : 'bg-muted'
                        )}
                      >
                        <p className="whitespace-pre-wrap">{message.body}</p>
                        <p className="mt-1 text-[10px] opacity-70">{messageTimeLabel(message.created_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 border-t p-3">
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSend()
                      }
                    }}
                    placeholder="Type a message…"
                  />
                  <Button size="icon" onClick={handleSend} disabled={send.isPending || !draft.trim()}>
                    <Send className="size-4" />
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ChildViews({
  student,
  feeEnabled,
  view,
  announcements,
}: {
  student: Student
  feeEnabled: boolean
  view: ParentView
  announcements: ParentAnnouncementsResponse | undefined
}) {
  const { data: attendance, isLoading: attendanceLoading } = useChildAttendance(student.id)
  const { data: homework, isLoading: homeworkLoading } = useChildHomework(student.id)
  const { data: results, isLoading: resultsLoading } = useChildResults(student.id)
  const { data: invoices, isLoading: invoicesLoading } = useChildFees(student.id)

  const records = attendance?.records ?? []
  const presentCount = records.filter((r) => r.status === 'present').length
  const absentCount = records.filter((r) => r.status === 'absent').length
  const lateCount = records.filter((r) => r.status === 'late').length
  const unexplainedAbsences = records.filter((r) => r.status === 'absent' && !r.remarks).length
  const attendanceRate = records.length > 0 ? (presentCount / records.length) * 100 : null

  // Average of the per-exam averages, using only exams that have a percentage.
  const percentages = (results ?? []).map((r) => r.average_percentage).filter((p): p is number => p !== null)
  const academicAverage = percentages.length > 0 ? percentages.reduce((a, b) => a + b, 0) / percentages.length : null

  const latestResult: ParentResultGroup | undefined = results?.[0]
  const latestSubjects = (latestResult?.subjects ?? []).map((s) => ({
    ...s,
    percent: percentOf(s.marks_obtained, s.max_marks),
  }))

  const invoiceList: Invoice[] = invoices ?? []
  const billed = invoiceList.reduce((sum, inv) => sum + Number(inv.total_amount), 0)
  const paid = invoiceList.reduce((sum, inv) => sum + Number(inv.amount_paid), 0)
  const outstanding = invoiceList.reduce((sum, inv) => sum + Number(inv.balance), 0)
  const unpaidCount = invoiceList.filter((inv) => Number(inv.balance) > 0).length

  const todayKey = dateKey(new Date())
  const upcoming = [
    ...(homework ?? [])
      .filter((h) => h.status === 'pending' && h.due_date && h.due_date.slice(0, 10) >= todayKey)
      .map((h) => ({ key: `hw-${h.id}`, date: h.due_date as string, title: h.homework_title, meta: h.subject_name ?? 'Assignment', kind: 'assignment' as const })),
    ...(feeEnabled
      ? invoiceList
          .filter((inv) => Number(inv.balance) > 0 && inv.due_date && inv.due_date.slice(0, 10) >= todayKey)
          .map((inv) => ({ key: `fee-${inv.id}`, date: inv.due_date as string, title: `Fee balance ${formatMoney(Number(inv.balance))}`, meta: inv.invoice_number, kind: 'fee' as const }))
      : []),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5)

  const [calendarMonth, setCalendarMonth] = useState(() => new Date())
  const latestAttendanceDate = records.reduce((max, r) => (r.date > max ? r.date : max), '')
  useEffect(() => {
    // Open the calendar on the month of the latest record when records arrive.
    if (!latestAttendanceDate) return
    const day = parseDay(latestAttendanceDate)
    setCalendarMonth(new Date(day.getFullYear(), day.getMonth(), 1))
  }, [latestAttendanceDate])

  const recentHistory = [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)

  if (view === 'results') {
    return (
      <div className="space-y-6">
        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Academic performance</CardTitle>
            <CardDescription>
              {latestResult ? `Latest: ${latestResult.exam_name}` : 'Results appear here once exams are recorded.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="min-h-48">
              {!resultsLoading && results && results.length > 0 ? (
                <PerformanceTrendChart results={results} />
              ) : (
                <p className="pt-12 text-center text-sm text-muted-foreground">
                  {resultsLoading ? 'Loading…' : 'No results to chart yet.'}
                </p>
              )}
            </div>
            <SubjectBars subjects={latestSubjects} loading={resultsLoading} />
          </CardContent>
        </Card>
        <ExamResultsList results={results} loading={resultsLoading} />
      </div>
    )
  }

  if (view === 'attendance') {
    return (
      <Card className="border-none shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Attendance</CardTitle>
          <CardDescription>Last 12 months for {student.first_name}.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'School days', value: records.length },
                { label: 'Present', value: presentCount },
                { label: 'Absent', value: absentCount },
                { label: 'Late', value: lateCount },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">{attendanceLoading ? '…' : item.value}</p>
                </div>
              ))}
            </div>
            {unexplainedAbsences > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                {unexplainedAbsences} absence{unexplainedAbsences === 1 ? '' : 's'} without a recorded reason.
              </div>
            )}
            <div>
              <p className="mb-2 text-sm font-medium">Recent history</p>
              {recentHistory.length === 0 && (
                <p className="text-sm text-muted-foreground">{attendanceLoading ? 'Loading…' : 'No attendance recorded yet.'}</p>
              )}
              <ul className="divide-y rounded-lg border">
                {recentHistory.map((record) => (
                  <li key={record.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span>{formatDay(record.date)}</span>
                    <span className="flex min-w-0 items-center gap-2">
                      {record.remarks && <span className="truncate text-xs text-muted-foreground">{record.remarks}</span>}
                      <AttendanceStatusBadge status={record.status} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="space-y-6">
            <MonthCalendar records={records} month={calendarMonth} onMonthChange={setCalendarMonth} />
            {!attendanceLoading && attendance && attendance.trend.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium">Monthly rate</p>
                <AttendanceTrendChart data={attendance.trend} />
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    )
  }

  if (view === 'fees') {
    if (!feeEnabled) {
      return (
        <Card className="border-none shadow-sm">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Fee management is not enabled for this school.
          </CardContent>
        </Card>
      )
    }
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Total billed', value: billed },
            { label: 'Paid', value: paid },
            { label: 'Outstanding', value: outstanding },
          ].map((item) => (
            <Card key={item.label} className="border-none shadow-sm">
              <CardContent className="p-5">
                <p className="text-sm text-muted-foreground">{item.label}</p>
                <p className={cn('font-display mt-0.5 text-xl font-semibold tabular-nums', item.label === 'Outstanding' && item.value > 0 && 'text-red-600')}>
                  {invoicesLoading ? '…' : formatMoney(item.value)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
        <FeesTable invoices={invoices} loading={invoicesLoading} studentId={student.id} />
        {!invoicesLoading && invoices && <ParentRewardCard studentName={student.first_name} invoices={invoices} />}
      </div>
    )
  }

  if (view === 'announcements') {
    return <AnnouncementsList data={announcements} />
  }

  if (view === 'messages') {
    return <ParentMessagesCard />
  }

  // Overview: short summaries from the same data, each linking to its panel.
  return (
    <div className="space-y-6">
      <div className={cn('grid grid-cols-2 gap-4', feeEnabled ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
        <StatTile
          icon={GraduationCap}
          label="Academic average"
          value={resultsLoading ? '…' : academicAverage === null ? '—' : `${academicAverage.toFixed(1)}%`}
          hint={resultsLoading ? '' : percentages.length > 0 ? `Across ${percentages.length} assessment${percentages.length === 1 ? '' : 's'}` : 'No results recorded yet'}
        />
        <StatTile
          icon={CalendarCheck}
          label="Attendance"
          value={attendanceLoading ? '…' : attendanceRate === null ? '—' : `${attendanceRate.toFixed(0)}%`}
          hint={attendanceLoading ? '' : records.length > 0 ? `${presentCount} present of ${records.length} days` : 'No attendance recorded yet'}
          tone={attendanceRate !== null && attendanceRate < 75 ? 'warning' : 'success'}
        />
        {feeEnabled && (
          <StatTile
            icon={Wallet}
            label="Outstanding fees"
            value={invoicesLoading ? '…' : formatMoney(outstanding)}
            hint={invoicesLoading ? '' : unpaidCount > 0 ? `${unpaidCount} unpaid invoice${unpaidCount === 1 ? '' : 's'}` : 'All invoices settled'}
            tone={outstanding > 0 ? 'danger' : 'success'}
          />
        )}
        <StatTile
          icon={NotebookPen}
          label="Completed assessments"
          value={resultsLoading ? '…' : String(results?.length ?? 0)}
          hint={resultsLoading ? '' : latestResult ? `Latest: ${latestResult.exam_name}` : 'No exams yet'}
        />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <SummaryCard
          className="xl:col-span-2"
          title="Academic performance"
          description={latestResult ? `Latest: ${latestResult.exam_name}` : 'No exams recorded yet.'}
          linkTo="results"
          linkLabel="Open results"
        >
          <SubjectBars subjects={latestSubjects} loading={resultsLoading} />
        </SummaryCard>

        <SummaryCard title="Upcoming" description={`Assignment deadlines${feeEnabled ? ' and fee due dates' : ''}.`}>
          {upcoming.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {homeworkLoading || invoicesLoading ? 'Loading…' : 'Nothing due in the coming weeks.'}
            </p>
          )}
          {upcoming.map((item) => (
            <div key={item.key} className="flex items-center gap-3 rounded-lg border p-3">
              <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/10 text-primary">
                <span className="text-sm leading-none font-semibold">{parseDay(item.date).getDate()}</span>
                <span className="text-[10px] uppercase">{parseDay(item.date).toLocaleDateString(undefined, { month: 'short' })}</span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.meta} · {item.kind === 'fee' ? 'Fee deadline' : 'Due'} {formatDay(item.date)}
                </p>
              </div>
            </div>
          ))}
          <p className="pt-1 text-xs text-muted-foreground">Exam dates and school holidays aren't available to parents yet.</p>
        </SummaryCard>

        <SummaryCard
          className="xl:col-span-2"
          title="Attendance"
          description={records.length > 0 ? `${presentCount} present, ${absentCount} absent, ${lateCount} late` : 'No attendance recorded yet.'}
          linkTo="attendance"
          linkLabel="Open attendance"
        >
          {unexplainedAbsences > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {unexplainedAbsences} absence{unexplainedAbsences === 1 ? '' : 's'} without a recorded reason.
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'School days', value: records.length },
              { label: 'Present', value: presentCount },
              { label: 'Absent', value: absentCount },
              { label: 'Late', value: lateCount },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums">{attendanceLoading ? '…' : item.value}</p>
              </div>
            ))}
          </div>
        </SummaryCard>

        {feeEnabled && (
          <SummaryCard title="School fees" description={unpaidCount > 0 ? `${unpaidCount} unpaid invoice(s)` : 'All invoices settled.'} linkTo="fees" linkLabel="Open fees">
            <p className="text-sm text-muted-foreground">Outstanding balance</p>
            <p className={cn('font-display text-2xl font-semibold tabular-nums', outstanding > 0 && 'text-red-600')}>
              {invoicesLoading ? '…' : formatMoney(outstanding)}
            </p>
          </SummaryCard>
        )}
      </div>
    </div>
  )
}

/** Subject-by-subject bars for the latest exam, flagged when under the pass mark. */
function SubjectBars({
  subjects,
  loading,
}: {
  subjects: { subject_name: string; grade: string | null; percent: number | null }[]
  loading: boolean
}) {
  const weak = subjects.filter((s) => s.percent !== null && s.percent < PASS_MARK)
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Subjects in the latest exam</p>
      {subjects.length === 0 && <p className="text-sm text-muted-foreground">{loading ? 'Loading…' : 'No subject marks yet.'}</p>}
      {subjects.map((subject) => (
        <div key={subject.subject_name} className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="truncate">{subject.subject_name}</span>
            <span className="shrink-0 font-medium tabular-nums">
              {subject.percent === null ? '—' : `${subject.percent.toFixed(0)}%`}
              {subject.grade ? ` · ${subject.grade}` : ''}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                subject.percent === null ? 'bg-muted' : subject.percent < PASS_MARK ? 'bg-red-500' : subject.percent < 70 ? 'bg-amber-500' : 'bg-emerald-500'
              )}
              style={{ width: `${Math.min(100, Math.max(0, subject.percent ?? 0))}%` }}
            />
          </div>
        </div>
      ))}
      {weak.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p className="font-medium">Needs attention</p>
          <p className="mt-0.5 text-xs">{weak.map((s) => s.subject_name).join(', ')}</p>
        </div>
      )}
    </div>
  )
}

function SummaryCard({
  title,
  description,
  linkTo,
  linkLabel,
  className,
  children,
}: {
  title: string
  description: string
  linkTo?: ParentView
  linkLabel?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <Card className={cn('border-none shadow-sm', className)}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {linkTo && (
          <Button asChild variant="outline" size="sm">
            <Link to={viewUrl(linkTo)}>{linkLabel}</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  )
}

function AnnouncementsList({ data }: { data: ParentAnnouncementsResponse | undefined }) {
  return (
    <Card className="border-none shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone className="size-4" /> Announcements
        </CardTitle>
        {Boolean(data?.unread_count) && <Badge variant="default">{data!.unread_count} new</Badge>}
      </CardHeader>
      <CardContent className="space-y-3">
        {data?.records.length === 0 && <p className="text-sm text-muted-foreground">No announcements yet.</p>}
        {data?.records.map((a) => (
          <div key={a.id} className="flex items-start gap-3 rounded-lg border p-3">
            {a.is_new && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{a.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{a.body}</p>
              {a.published_at && <p className="mt-2 text-xs text-muted-foreground">{formatDay(a.published_at)}</p>}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export function ParentDashboardPage() {
  const feeEnabled = useFeeManagementEnabled()
  const { data: user } = useCurrentUser()
  const { data: children, isLoading } = useMyChildren()
  const { data: announcements } = useParentAnnouncements()
  const [searchParams] = useSearchParams()
  const [selectedId, setSelectedId] = useState('')

  const requested = searchParams.get('view')
  const view: ParentView = isParentView(requested) ? requested : 'overview'
  const selected = children?.find((c) => c.id === selectedId) ?? children?.[0]
  const firstName = user?.name?.split(' ')[0]
  const viewTitle: Record<ParentView, string> = {
    overview: 'Overview',
    results: 'Academic results',
    attendance: 'Attendance',
    fees: 'School fees',
    announcements: 'Announcements',
    messages: 'Messages',
  }

  return (
    <div className="space-y-6">
      <Card className="border-none shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">{viewTitle[view]}</p>
            <h1 className="text-2xl font-semibold tracking-tight">
              {view === 'overview' ? `${greetingFor(new Date())}${firstName ? `, ${firstName}` : ''}` : viewTitle[view]}
            </h1>
          </div>
          {children && children.length > 1 && selected ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Student</span>
              <Select value={selected.id} onValueChange={setSelectedId}>
                <SelectTrigger className="w-64 bg-card">
                  <SelectValue placeholder="Choose a student" />
                </SelectTrigger>
                <SelectContent>
                  {children.map((child) => (
                    <SelectItem key={child.id} value={child.id}>
                      {child.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            selected && (
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
                  {studentInitials(selected)}
                </span>
                <div>
                  <p className="font-medium">{selected.full_name}</p>
                  <p className="text-xs text-muted-foreground">Admission #{selected.admission_number}</p>
                </div>
              </div>
            )
          )}
        </CardContent>
      </Card>

      {isLoading && (
        <div className="space-y-6">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      )}

      {!isLoading && children?.length === 0 && (
        <Card className="border-none shadow-sm">
          <CardContent className="py-12 text-center">
            <p className="font-medium">No children are linked to your account yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Ask the school to link your account to your child.</p>
          </CardContent>
        </Card>
      )}

      {selected && (
        <ChildViews
          key={selected.id}
          student={selected}
          feeEnabled={feeEnabled}
          view={view}
          announcements={announcements}
        />
      )}
    </div>
  )
}
