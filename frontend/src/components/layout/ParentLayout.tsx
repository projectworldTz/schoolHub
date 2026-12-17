import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Bell, LogOut, Menu, MessageCircle } from 'lucide-react'
import { useCurrentUser, useLogout } from '@/hooks/useAuth'
import { useMyChildren, useParentAnnouncements, useParentConversations } from '@/hooks/useParentPortal'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Logo } from '@/components/layout/Logo'
import { ParentNavList, ParentSidebar } from '@/components/layout/ParentSidebar'
import { NavigationButtons } from '@/components/layout/NavigationButtons'
import { RefreshButton } from '@/components/layout/RefreshButton'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { FestiveBanner } from '@/components/festive/FestiveBanner'
import { FestiveLayer } from '@/components/festive/FestiveLayer'
import { useSeasonalTheme } from '@/lib/seasonal'

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <Badge
      variant="destructive"
      className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px]"
    >
      {count > 9 ? '9+' : count}
    </Badge>
  )
}

/**
 * Parent portal shell: the same vertical sidebar as the school app, a slim
 * top bar (academic year, notifications, profile) and a drawer below xl.
 */
export function ParentLayout() {
  const { data: user } = useCurrentUser()
  const { data: children } = useMyChildren()
  const { data: announcements } = useParentAnnouncements()
  const { data: conversations } = useParentConversations()
  const logoutMutation = useLogout()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const festive = useSeasonalTheme()

  const unreadMessageCount = conversations?.reduce((sum, c) => sum + c.unread_count, 0) ?? 0
  const unreadAnnouncementCount = announcements?.unread_count ?? 0
  const academicYear = children?.find((c) => c.current_enrollment?.academic_year_name)?.current_enrollment?.academic_year_name

  function handleLogout() {
    logoutMutation.mutate(undefined, {
      onSettled: () => {
        toast.success('Signed out')
        navigate('/login')
      },
    })
  }

  return (
    <div className="flex min-h-screen bg-background">
      <ParentSidebar onSignOut={handleLogout} />

      <div className="flex min-w-0 flex-1 flex-col">
        <FestiveBanner theme={festive} />
        <header className="bg-sidebar text-sidebar-foreground sticky top-0 z-30 shadow-md shadow-black/5">
          <div className="flex min-h-16 items-center gap-3 px-3 py-2 sm:px-6">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full text-white hover:bg-sidebar-accent hover:text-white xl:hidden">
                  <Menu className="size-4" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetHeader className="border-b">
                  <SheetTitle>
                    <Logo />
                  </SheetTitle>
                </SheetHeader>
                <div className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
                  <ParentNavList onNavigate={() => setDrawerOpen(false)} />
                  <div className="border-sidebar-border border-t p-3">
                    <Button variant="ghost" className="w-full justify-start text-white/80 hover:bg-sidebar-accent hover:text-white" onClick={handleLogout}>
                      <LogOut className="size-4" />
                      Sign out
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <div className="xl:hidden">
              <Logo className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" onDark />
            </div>

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              {academicYear && (
                <Badge variant="outline" className="hidden border-white/20 text-white/80 sm:inline-flex">
                  {academicYear}
                </Badge>
              )}

              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Announcements${unreadAnnouncementCount ? `, ${unreadAnnouncementCount} new` : ''}`}
                  className="rounded-full text-white hover:bg-sidebar-accent hover:text-white"
                  onClick={() => navigate('/parent/dashboard?view=announcements')}
                >
                  <Bell className="size-4" />
                </Button>
                <CountBadge count={unreadAnnouncementCount} />
              </div>

              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Messages${unreadMessageCount ? `, ${unreadMessageCount} unread` : ''}`}
                  className="rounded-full text-white hover:bg-sidebar-accent hover:text-white"
                  onClick={() => navigate('/parent/dashboard?view=messages')}
                >
                  <MessageCircle className="size-4" />
                </Button>
                <CountBadge count={unreadMessageCount} />
              </div>

              <div className="hidden text-white md:block">
                <NavigationButtons />
              </div>
              <RefreshButton className="text-white hover:bg-sidebar-accent hover:text-white" />
              <ThemeToggle className="text-white hover:bg-sidebar-accent hover:text-white" />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="ml-1 h-9 gap-2 rounded-full px-1.5 text-white hover:bg-sidebar-accent hover:text-white">
                    <Avatar className="size-7">
                      <AvatarFallback className="bg-primary text-xs text-primary-foreground">{user?.name?.[0] ?? '?'}</AvatarFallback>
                    </Avatar>
                    <span className="hidden max-w-40 truncate text-sm font-medium lg:inline">{user?.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="flex flex-col gap-0.5">
                    <span className="truncate">{user?.name}</span>
                    <span className="truncate text-xs font-normal text-muted-foreground">Parent / guardian</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem onClick={() => navigate('/parent/dashboard?view=messages')}>Messages</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                    <LogOut className="size-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="app-content mx-auto w-full min-w-0 max-w-7xl px-3 py-5 sm:px-6 sm:py-8">
          <Outlet />
        </main>
        <FestiveLayer theme={festive} />
      </div>
    </div>
  )
}
