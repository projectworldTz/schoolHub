import { zodResolver } from '@hookform/resolvers/zod'
import { FestiveBanner } from '@/components/festive/FestiveBanner'
import { FestiveLayer } from '@/components/festive/FestiveLayer'
import { useSeasonalTheme } from '@/lib/seasonal'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { isAxiosError } from 'axios'
import { useLogin, useResendTwoFactor, useVerifyTwoFactor } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

const codeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your email'),
})

type LoginFormValues = z.infer<typeof loginSchema>
type CodeFormValues = z.infer<typeof codeSchema>

function errorMessage(error: unknown, fallback: string): string {
  return isAxiosError(error) ? (error.response?.data?.message ?? fallback) : 'Something went wrong'
}

export function LoginPage() {
  const festive = useSeasonalTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const loginMutation = useLogin()
  const verifyMutation = useVerifyTwoFactor()
  const resendMutation = useResendTwoFactor()
  // Set when the server holds a sign-in from a new device for an emailed code.
  const [pendingCode, setPendingCode] = useState<{ emailHint: string } | null>(null)
  // ProtectedRoute stashes where an unauthenticated visit was headed (e.g.
  // a scanned QR link, /scan/:qrCode) — send them back there instead of
  // always landing on the role's default home.
  const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from
  const afterSignIn = () => navigate(from ? `${from.pathname}${from.search}` : '/')

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const codeForm = useForm<CodeFormValues>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
  })

  function onSubmit(values: LoginFormValues) {
    loginMutation.mutate(values, {
      onSuccess: (result) => {
        if (result.status === 'two_factor') {
          codeForm.reset({ code: '' })
          setPendingCode({ emailHint: result.emailHint })
          toast.info('We sent a 6-digit code to your email.')
          return
        }
        toast.success(`Welcome back, ${result.user.name}`)
        afterSignIn()
      },
      onError: (error) => {
        toast.error(errorMessage(error, 'Invalid email or password'))
      },
    })
  }

  function onVerify(values: CodeFormValues) {
    verifyMutation.mutate(values.code, {
      onSuccess: (user) => {
        toast.success(`Welcome back, ${user.name}`)
        afterSignIn()
      },
      onError: (error) => {
        codeForm.setValue('code', '')
        toast.error(errorMessage(error, 'That code is not valid. Check your email and try again.'))
      },
    })
  }

  function onResend() {
    resendMutation.mutate(undefined, {
      onSuccess: (data) => {
        codeForm.reset({ code: '' })
        setPendingCode({ emailHint: data.email_hint })
        toast.success('A new code has been sent to your email.')
      },
      onError: (error) => {
        toast.error(errorMessage(error, 'Could not send a new code. Sign in again to get one.'))
      },
    })
  }

  function startOver() {
    setPendingCode(null)
    loginMutation.reset()
    verifyMutation.reset()
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-muted/40 p-4">
      <FestiveLayer theme={festive} />
      <div className="absolute inset-x-0 top-0 z-30"><FestiveBanner theme={festive} /></div>
      <img src="/schoolhub-emblem.png" alt="SchoolHub Africa" className="h-24 w-auto rounded-2xl shadow-lg shadow-primary/20" />
      <Card className="w-full max-w-sm">
        {pendingCode ? (
          <>
            <CardHeader>
              <CardTitle>Check your email</CardTitle>
              <CardDescription>
                We sent a 6-digit code to {pendingCode.emailHint}. Enter it below to finish signing in.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...codeForm}>
                <form onSubmit={codeForm.handleSubmit(onVerify)} className="space-y-4">
                  <FormField
                    control={codeForm.control}
                    name="code"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Verification code</FormLabel>
                        <FormControl>
                          <Input
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="123456"
                            className="text-center text-lg tracking-[0.4em]"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full" disabled={verifyMutation.isPending}>
                    {verifyMutation.isPending ? 'Verifying…' : 'Verify and sign in'}
                  </Button>
                </form>
              </Form>
              <div className="mt-4 flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={onResend}
                  disabled={resendMutation.isPending}
                  className="text-muted-foreground underline underline-offset-4 disabled:opacity-60"
                >
                  {resendMutation.isPending ? 'Sending…' : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={startOver}
                  className="text-muted-foreground underline underline-offset-4"
                >
                  Use a different account
                </button>
              </div>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle>Sign in</CardTitle>
              <CardDescription>Sign in to your account</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" autoComplete="email" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between">
                          <FormLabel>Password</FormLabel>
                          <Link
                            to="/forgot-password"
                            className="text-sm text-muted-foreground underline underline-offset-4"
                          >
                            Forgot password?
                          </Link>
                        </div>
                        <FormControl>
                          <Input type="password" autoComplete="current-password" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
                    {loginMutation.isPending ? 'Signing in…' : 'Sign in'}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  )
}
