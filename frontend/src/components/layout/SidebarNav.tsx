import { useState } from 'react'
import { NavLink as RouterNavLink, useLocation } from 'react-router-dom'
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Logo } from '@/components/layout/Logo'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { type NavLink } from '@/config/nav'
import { useCurrentUser } from '@/hooks/useAuth'
import { useSchoolProfile } from '@/hooks/useSchoolSetup'
import { hasPermission } from '@/lib/permissions'
import { visibleNavSections } from '@/lib/navigation'
import { lmsTerm } from '@/lib/schoolTerms'
import { cn } from '@/lib/utils'
import type { SchoolType } from '@/types/school'

const COLLAPSED_KEY = 'schoolhub.sidebar.collapsed'

function resolveLmsLabel(link: NavLink, schoolType: SchoolType | undefined): NavLink {
  if (link.to !== '/app/courses') return link
  const term = lmsTerm(schoolType)
  return { ...link, label: term.plural, description: term.description }
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

const linkBase =
  'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:bg-sidebar-accent hover:text-white'
const linkActive = 'bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground'

/** One page entry. In collapsed mode it's an icon with a tooltip. */
function NavItem({ link, collapsed }: { link: NavLink; collapsed: boolean }) {
  if (link.comingSoon) {
    if (collapsed) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={cn(linkBase, 'cursor-default justify-center opacity-50 hover:bg-transparent hover:text-white/70')}>
              <link.icon className="size-4.5 shrink-0" />
            </span>
          </TooltipTrigger>
          <TooltipContent side="right">{link.label} (coming soon)</TooltipContent>
        </Tooltip>
      )
    }
    return (
      <span className={cn(linkBase, 'cursor-default opacity-50 hover:bg-transparent hover:text-white/70')}>
        <link.icon className="size-4 shrink-0" />
        <span className="flex-1 truncate">{link.label}</span>
        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-normal">Soon</span>
      </span>
    )
  }

  const item = (
    <RouterNavLink
      to={link.to}
      title={collapsed ? undefined : link.description}
      aria-label={collapsed ? link.label : undefined}
      className={({ isActive }) => cn(linkBase, collapsed && 'justify-center px-0', isActive && linkActive)}
    >
      <link.icon className="size-4.5 shrink-0" />
      {!collapsed && <span className="flex-1 truncate">{link.label}</span>}
    </RouterNavLink>
  )

  if (!collapsed) return item

  return (
    <Tooltip>
      <TooltipTrigger asChild>{item}</TooltipTrigger>
      <TooltipContent side="right">{link.label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * Desktop navigation: a fixed, full-height vertical panel on the left.
 * Expanded it shows module groups that open to reveal their pages; the group
 * holding the current page opens by default. Collapsed it becomes a narrow
 * icon rail with tooltips. The choice is remembered per browser. Hidden below
 * xl, where MobileNav's drawer takes over.
 */
export function SidebarNav() {
  const { data: user } = useCurrentUser()
  const { data: school } = useSchoolProfile()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  // Explicit open/close choices made by the user. Anything not in here falls
  // back to "open only if this group holds the current page".
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // Storage can be unavailable (private mode); the toggle still works for this session.
      }
      return next
    })
  }

  const sections = visibleNavSections(user).map((section) => ({
    ...section,
    links: (section.links ?? [])
      .filter((link) => hasPermission(user, link.permission))
      .map((link) => resolveLmsLabel(link, school?.type)),
  }))

  const activeKey = sections.find((section) =>
    section.links.some((link) => location.pathname.startsWith(link.to))
  )?.key

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        className={cn(
          'bg-sidebar border-sidebar-border sticky top-0 hidden h-screen shrink-0 flex-col border-r transition-[width] duration-200 ease-out xl:flex',
          collapsed ? 'w-18' : 'w-64'
        )}
      >
        <div className={cn('border-sidebar-border flex h-16 items-center border-b', collapsed ? 'justify-center px-2' : 'justify-between px-5')}>
          {collapsed ? <Logo iconOnly onDark /> : <Logo onDark />}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'rounded-lg p-1.5 text-white/60 transition-colors hover:bg-sidebar-accent hover:text-white',
              collapsed && 'hidden'
            )}
          >
            <PanelLeftClose className="size-4.5" />
          </button>
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            className="mx-auto mt-2 rounded-lg p-1.5 text-white/60 transition-colors hover:bg-sidebar-accent hover:text-white"
          >
            <PanelLeftOpen className="size-4.5" />
          </button>
        )}

        <nav className={cn('flex-1 overflow-y-auto py-4', collapsed ? 'space-y-2 px-2' : 'space-y-1 px-3')} aria-label="Main">
          {sections.map((section) => {
            if (section.to) {
              const item = (
                <RouterNavLink
                  to={section.to}
                  aria-label={collapsed ? section.label : undefined}
                  className={({ isActive }) => cn(linkBase, collapsed && 'justify-center px-0', isActive && linkActive)}
                >
                  <section.icon className="size-4.5 shrink-0" />
                  {!collapsed && section.label}
                </RouterNavLink>
              )
              if (!collapsed) return <div key={section.key}>{item}</div>
              return (
                <Tooltip key={section.key}>
                  <TooltipTrigger asChild>{item}</TooltipTrigger>
                  <TooltipContent side="right">{section.label}</TooltipContent>
                </Tooltip>
              )
            }

            if (section.links.length === 0) return null

            if (collapsed) {
              // Icon rail: every page in the module is one icon, grouped by a thin divider.
              return (
                <div key={section.key} className="space-y-1 border-t border-white/10 pt-2 first:border-t-0 first:pt-0">
                  {section.links.map((link) => (
                    <NavItem key={link.label} link={link} collapsed />
                  ))}
                </div>
              )
            }

            const isOpen = overrides[section.key] ?? section.key === activeKey

            return (
              <div key={section.key} className="pt-2">
                <button
                  type="button"
                  onClick={() => setOverrides((prev) => ({ ...prev, [section.key]: !isOpen }))}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-semibold tracking-wider text-white/50 uppercase transition-colors hover:text-white"
                >
                  <section.icon className="size-4 shrink-0" />
                  <span className="flex-1 text-left">{section.label}</span>
                  <ChevronDown className={cn('size-4 transition-transform', !isOpen && '-rotate-90')} />
                </button>

                {isOpen && (
                  <ul className="mt-1 space-y-0.5 pl-3">
                    {section.links.map((link) => (
                      <li key={link.label}>
                        <NavItem link={link} collapsed={false} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </nav>

        {!collapsed && (
          <div className="border-sidebar-border truncate border-t px-5 py-3 text-xs text-white/40">
            {school?.name ?? 'SchoolHub Africa'}
          </div>
        )}
      </aside>
    </TooltipProvider>
  )
}
