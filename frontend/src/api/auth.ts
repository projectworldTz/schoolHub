import { apiClient, ensureCsrfCookie } from '@/api/client'
import type { User } from '@/types/auth'

export interface LoginPayload {
  email: string
  password: string
}

/**
 * A sign-in from a device the account hasn't verified yet is held until the
 * emailed code is entered: the server answers 202 with `two_factor_required`
 * instead of a user.
 */
export type LoginResult =
  | { status: 'signed_in'; user: User }
  | { status: 'two_factor'; emailHint: string }

interface TwoFactorRequiredBody {
  two_factor_required: true
  email_hint: string
}

export async function login(payload: LoginPayload): Promise<LoginResult> {
  await ensureCsrfCookie()
  const { data } = await apiClient.post<{ data: User } | TwoFactorRequiredBody>('/auth/login', payload)

  if ('two_factor_required' in data) {
    return { status: 'two_factor', emailHint: data.email_hint }
  }

  return { status: 'signed_in', user: data.data }
}

export async function verifyTwoFactor(code: string): Promise<User> {
  await ensureCsrfCookie()
  const { data } = await apiClient.post<{ data: User }>('/auth/two-factor/verify', { code })
  return data.data
}

export async function resendTwoFactor(): Promise<{ email_hint: string }> {
  await ensureCsrfCookie()
  const { data } = await apiClient.post<{ email_hint: string }>('/auth/two-factor/resend')
  return data
}

export interface ActivateAccountPayload {
  email: string
  token: string
  password: string
}

export async function activateAccount(payload: ActivateAccountPayload): Promise<User> {
  await ensureCsrfCookie()
  const { data } = await apiClient.post<{ data: User }>('/auth/activate-account', payload)
  return data.data
}

export interface ForgotPasswordPayload {
  email: string
}

export async function forgotPassword(payload: ForgotPasswordPayload): Promise<void> {
  await ensureCsrfCookie()
  await apiClient.post('/auth/forgot-password', payload)
}

export interface ResetPasswordPayload {
  email: string
  token: string
  password: string
}

export async function resetPassword(payload: ResetPasswordPayload): Promise<User> {
  await ensureCsrfCookie()
  const { data } = await apiClient.post<{ data: User }>('/auth/reset-password', payload)
  return data.data
}

export interface ChangePasswordPayload {
  password: string
}

export async function changePassword(payload: ChangePasswordPayload): Promise<User> {
  await ensureCsrfCookie()
  const { data } = await apiClient.post<{ data: User }>('/auth/change-password', payload)
  return data.data
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout')
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<{ data: User }>('/auth/me')
  return data.data
}
