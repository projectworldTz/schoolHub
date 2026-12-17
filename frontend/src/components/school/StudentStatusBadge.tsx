import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

/** Status colours shared by the student list, profile and enrollment history. */
const STATUS_STYLE: Record<string, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  graduated: 'border-blue-200 bg-blue-50 text-blue-700',
  promoted: 'border-blue-200 bg-blue-50 text-blue-700',
  transferred: 'border-amber-200 bg-amber-50 text-amber-700',
  withdrawn: 'border-slate-200 bg-slate-100 text-slate-600',
}

export function StudentStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn('capitalize', STATUS_STYLE[status] ?? STATUS_STYLE.withdrawn, className)}>
      {status}
    </Badge>
  )
}

