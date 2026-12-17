import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  activateAccount as activateAccountRequest,
  changePassword as changePasswordRequest,
  fetchCurrentUser,
  forgotPassword as forgotPasswordRequest,
  login as loginRequest,
  logout as logoutRequest,
  resendTwoFactor as resendTwoFactorRequest,
  resetPassword as resetPasswordRequest,
  verifyTwoFactor as verifyTwoFactorRequest,
} from '@/api/auth'
import type {
  ActivateAccountPayload,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  LoginPayload,
  ResetPasswordPayload,
} from '@/api/auth'

export const AUTH_QUERY_KEY = ['auth', 'me'] as const

export function useCurrentUser() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 30 * 1000,
    refetchInterval: 30 * 1000,
    refetchOnWindowFocus: true,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: LoginPayload) => loginRequest(payload),
    onSuccess: (result) => {
      // A held sign-in has no session yet; the code step decides when the user is in.
      if (result.status === 'signed_in') {
        queryClient.setQueryData(AUTH_QUERY_KEY, result.user)
      }
    },
  })
}

export function useVerifyTwoFactor() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (code: string) => verifyTwoFactorRequest(code),
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
    },
  })
}

export function useResendTwoFactor() {
  return useMutation({
    mutationFn: () => resendTwoFactorRequest(),
  })
}

export function useActivateAccount() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ActivateAccountPayload) => activateAccountRequest(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
    },
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (payload: ForgotPasswordPayload) => forgotPasswordRequest(payload),
  })
}

export function useResetPassword() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ResetPasswordPayload) => resetPasswordRequest(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
    },
  })
}

export function useChangePassword() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ChangePasswordPayload) => changePasswordRequest(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: logoutRequest,
    // onSettled, not onSuccess: a logout button must clear local state and
    // let the caller navigate away even if the server call itself fails
    // (expired session, CSRF mismatch, network blip) — the alternative is
    // a user stuck on an authenticated-looking screen with no way out
    // short of a manual refresh.
    onSettled: () => {
      // Full clear (not just the auth query) — the persisted cache in
      // localStorage (see main.tsx) holds real school data (students,
      // grades, fees) for offline viewing, and must not survive a logout
      // on a shared device for the next person to open.
      queryClient.clear()
      window.localStorage.removeItem('schoolhub-query-cache')
    },
  })
}
