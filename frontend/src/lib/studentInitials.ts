/** Two-letter initials for a student avatar, e.g. "Amina Hassan" -> "AH". */
export function studentInitials(student: { first_name?: string; last_name?: string }) {
  const initials = `${student.first_name?.[0] ?? ''}${student.last_name?.[0] ?? ''}`.toUpperCase()
  return initials || '?'
}
