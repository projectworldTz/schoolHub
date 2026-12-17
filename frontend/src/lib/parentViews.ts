/** The panels of the parent dashboard. Each one is shown via ?view=<name>. */
export const PARENT_VIEWS = ['overview', 'results', 'attendance', 'fees', 'announcements', 'messages'] as const

export type ParentView = (typeof PARENT_VIEWS)[number]

export function isParentView(value: string | null): value is ParentView {
  return value !== null && (PARENT_VIEWS as readonly string[]).includes(value)
}

export function viewUrl(view: ParentView): string {
  return view === 'overview' ? '/parent/dashboard' : `/parent/dashboard?view=${view}`
}
