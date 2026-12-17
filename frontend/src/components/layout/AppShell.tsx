import { useState } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { TopBar } from '@/components/layout/TopBar'
import { SidebarNav } from '@/components/layout/SidebarNav'
import { FestiveBanner } from '@/components/festive/FestiveBanner'
import { FestiveLayer } from '@/components/festive/FestiveLayer'
import { useSeasonalTheme } from '@/lib/seasonal'
import { useSchoolProfile } from '@/hooks/useSchoolSetup'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { QuickAddMenu } from '@/components/layout/QuickAddMenu'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { Button } from '@/components/ui/button'
import { useCurrentUser } from '@/hooks/useAuth'
import { useExitActingSchool } from '@/hooks/useSchools'

/** Shown only while a Super Admin has "entered" a school — see SchoolsPage. */
function ActingSchoolBanner({ schoolName }: { schoolName: string }) {
  const navigate = useNavigate()
  const exitActingSchool = useExitActingSchool()

  function handleExit() {
    exitActingSchool.mutate(undefined, {
      onSuccess: () => {
        toast.success('Back to platform admin')
        navigate('/platform/schools')
      },
    })
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-sm font-medium text-amber-950">
      <span>Platform admin — viewing {schoolName} with full access</span>
      <Button
        variant="outline"
        size="sm"
        className="h-6 border-amber-950/30 bg-transparent px-2 text-xs text-amber-950 hover:bg-amber-950/10 hover:text-amber-950"
        onClick={handleExit}
        disabled={exitActingSchool.isPending}
      >
        Exit
      </Button>
    </div>
  )
}

export function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false)
  // Any route with an :id param renders its own <Breadcrumbs extra="..." />
  // with the real entity name — this avoids maintaining a route whitelist
  // here that's guaranteed to go stale as detail pages are added.
  const { id } = useParams()
  const { data: user } = useCurrentUser()
  const { data: school } = useSchoolProfile()
  const festive = useSeasonalTheme(school?.timezone ?? undefined)

  return (
    <div className="flex min-h-screen bg-background">
      <SidebarNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 shadow-md shadow-black/5">
          <FestiveBanner theme={festive} />
          {user?.acting_school && <ActingSchoolBanner schoolName={user.acting_school.name} />}
          <TopBar onOpenSearch={() => setSearchOpen(true)} />
        </div>
        <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
        <main className="app-content mx-auto w-full min-w-0 max-w-7xl px-3 py-5 pb-24 sm:px-6 lg:py-8 lg:pb-24">
          {!id && <Breadcrumbs />}
          <Outlet />
        </main>
      </div>
      <FestiveLayer theme={festive} />
      <QuickAddMenu floating />
    </div>
  )
}
