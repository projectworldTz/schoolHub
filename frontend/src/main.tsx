import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { BrowserRouter } from 'react-router-dom'
import { ThemeProvider } from 'next-themes'
import { toast } from 'sonner'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

// registerType: 'prompt' (vite.config.ts) means a new service worker
// installs itself in the background but waits for updateSW() before an
// open tab actually reloads onto it — a silent auto-reload could wipe out
// someone's half-entered attendance/gradebook/invoice form. duration:
// Infinity keeps the toast up until they act, since there's no "wrong
// time" to eventually reload other than mid-edit, which they'd know
// better than a timer would.
const updateSW = registerSW({
  onNeedRefresh() {
    toast('Update available', {
      description: 'A new version of SchoolHub is ready.',
      duration: Infinity,
      action: {
        label: 'Reload',
        onClick: () => updateSW(true),
      },
    })
  },
})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      // Render whatever's cached immediately (even before the browser's
      // online/offline status is known) instead of blocking on a network
      // request — the read-caching half of offline resilience. Mutations
      // deliberately keep the default 'online' mode: a save attempted
      // while offline should fail visibly, not queue silently and risk a
      // later conflict with someone else's edit — see ROADMAP.md.
      networkMode: 'offlineFirst',
      gcTime: 24 * 60 * 60 * 1000,
    },
  },
})

// Bump this string if a cached query's shape ever changes incompatibly
// (a field renamed/removed) — it invalidates every persisted cache entry
// on load rather than risk the UI rendering a stale, mismatched shape.
const PERSIST_CACHE_BUSTER = 'v3-school-features'

const persister = createSyncStoragePersister({
  storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  key: 'schoolhub-query-cache',
})

// Personal and financial records are never written to localStorage: they stay
// in memory for the session and are refetched on the next visit. Only
// non-sensitive reference data (e.g. nav and config) is kept for offline
// rendering. Keys follow ['school', <resource>, ...] or [<resource>, ...].
const SENSITIVE_CACHE_RESOURCES = new Set([
  'students', 'staff', 'users', 'admissions', 'guardians', 'attendance',
  'exams', 'report-cards', 'invoices', 'payments', 'finance', 'expenses',
  'budgets', 'payroll-runs', 'staff-salaries', 'analytics', 'command-palette',
  'conversations', 'notifications',
])

const isSensitiveQuery = (queryKey: readonly unknown[]) =>
  queryKey.some((part) => typeof part === 'string' && SENSITIVE_CACHE_RESOURCES.has(part))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          maxAge: 24 * 60 * 60 * 1000,
          buster: PERSIST_CACHE_BUSTER,
          dehydrateOptions: {
            shouldDehydrateQuery: (query) => !isSensitiveQuery(query.queryKey),
          },
        }}
      >
        <TooltipProvider delayDuration={200}>
          <BrowserRouter>
            <App />
            <Toaster />
          </BrowserRouter>
        </TooltipProvider>
        {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />}
      </PersistQueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
