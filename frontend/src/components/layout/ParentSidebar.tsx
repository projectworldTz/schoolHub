import { Link, useSearchParams } from 'react-router-dom'
import { CalendarCheck, GraduationCap, House, LogOut, Megaphone, MessageCircle, Receipt } from 'lucide-react'
import { Logo } from '@/components/layout/Logo'
import { useFeeManagementEnabled } from '@/hooks/useFeeManagement'
import { isParentView, viewUrl, type ParentView } from '@/lib/parentViews'
import { cn } from '@/lib/utils'

interface ParentNavItem {
  label: string
  view: ParentView
  icon: typeof House
}

/** Each item opens one panel of the dashboard, showing the data that panel is built from. */
function useParentNavItems(): ParentNavItem[] {
  const feeEnabled = useFeeManagementEnabled()
  const items: ParentNavItem[] = [
    { label: 'Overview', view: 'overview', icon: House },
    { label: 'Academic Results', view: 'results', icon: GraduationCap },
    { label: 'Attendance', view: 'attendance', icon: CalendarCheck },
  ]
  if (feeEnabled) items.push({ label: 'School Fees', view: 'fees', icon: Receipt })
  items.push(
    { label: 'Announcements', view: 'announcements', icon: Megaphone },
    { label: 'Messages', view: 'messages', icon: MessageCircle },
  )
  return items
}

const linkBase =
  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:bg-sidebar-accent hover:text-white'
const linkActive = 'bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground'

/** Navigation list shared by the desktop sidebar and the mobile drawer. */
export function ParentNavList({ onNavigate }: { onNavigate?: () => void }) {
  const items = useParentNavItems()
  const [searchParams] = useSearchParams()
  const requested = searchParams.get('view')
  const activeView: ParentView = isParentView(requested) ? requested : 'overview'

  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Parent portal">
      {items.map((item) => {
        const active = item.view === activeView
        return (
          <Link
            key={item.view}
            to={viewUrl(item.view)}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(linkBase, active && linkActive)}
          >
            <item.icon className="size-4.5 shrink-0" />
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

/** Desktop navigation: a fixed vertical panel on the left (xl and up). */
export function ParentSidebar({ onSignOut }: { onSignOut: () => void }) {
  return (
    <aside className="bg-sidebar border-sidebar-border sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r xl:flex">
      <div className="border-sidebar-border flex h-16 items-center border-b px-5">
        <Logo onDark />
      </div>
      <ParentNavList />
      <div className="border-sidebar-border border-t p-3">
        <button type="button" onClick={onSignOut} className={cn(linkBase, 'w-full')}>
          <LogOut className="size-4.5 shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
