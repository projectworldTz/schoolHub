<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ActivateAccountRequest;
use App\Http\Requests\Auth\ChangePasswordRequest;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\TwoFactorVerifyRequest;
use App\Http\Resources\UserResource;
use App\Mail\PasswordResetMail;
use App\Models\User;
use App\Services\Auth\TwoFactorService;
use App\Services\Notifications\InAppNotificationService;
use App\Support\Tenancy\Tenant;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** Session key holding the user id whose email code is still outstanding. */
    private const PENDING_TWO_FACTOR = 'two_factor.user_id';

    public function __construct(
        private InAppNotificationService $notifications,
        private TwoFactorService $twoFactor,
    ) {}

    public function login(LoginRequest $request)
    {
        $credentials = $request->validated();

        // Looking a user up by email is inherently cross-tenant: we don't
        // know which school they belong to until we've found them.
        $attempted = Tenant::runAsPlatform(
            fn () => Auth::attempt($credentials, remember: true)
        );

        if (! $attempted) {
            throw ValidationException::withMessages([
                'email' => __('auth.failed'),
            ]);
        }

        /** @var User $user */
        $user = Auth::user();

        // The tenant context set by ResolveTenantFromUser at the start of
        // this request predates knowing who just logged in — refresh it so
        // any tenant-scoped queries later in this request see the right school.
        Tenant::set($user->school_id);

        if (! $user->is_active) {
            Auth::logout();

            throw ValidationException::withMessages([
                'email' => 'This account has been deactivated.',
            ]);
        }

        // A device the account hasn't verified yet must prove it has the
        // mailbox first: the user is signed out again and asked for a code.
        if ($this->twoFactor->requiresCode($user, $request)) {
            Auth::logout();
            $request->session()->regenerate();
            $request->session()->put(self::PENDING_TWO_FACTOR, $user->id);
            $this->twoFactor->sendCode($user);

            return response()->json([
                'two_factor_required' => true,
                'email_hint' => $this->twoFactor->maskedEmail($user),
                'message' => 'We sent a 6-digit code to your email. Enter it to finish signing in.',
            ], 202);
        }

        $request->session()->regenerate();
        $this->notifyIfNewDevice($request, $user);

        return new UserResource($user);
    }

    /** Completes a sign-in that login() paused for an email code. */
    public function verifyTwoFactor(TwoFactorVerifyRequest $request)
    {
        $user = $this->pendingTwoFactorUser($request);

        if (! $this->twoFactor->verify($user, $request->validated()['code'])) {
            throw ValidationException::withMessages([
                'code' => 'That code is incorrect or has expired. Check your email or request a new code.',
            ]);
        }

        $request->session()->forget(self::PENDING_TWO_FACTOR);
        Auth::login($user, remember: true);
        $request->session()->regenerate();
        $this->notifyIfNewDevice($request, $user);

        $cookie = $this->twoFactor->trust($user, $request);

        return (new UserResource($user))->response()->withCookie($cookie);
    }

    /** Sends a new code for the sign-in in progress. Older codes stop working. */
    public function resendTwoFactor(Request $request)
    {
        $user = $this->pendingTwoFactorUser($request);

        $this->twoFactor->sendCode($user);

        return response()->json([
            'message' => 'A new code has been sent to your email.',
            'email_hint' => $this->twoFactor->maskedEmail($user),
        ]);
    }

    /**
     * The account waiting on an email code. Looked up across tenants because
     * this public step runs before any school context exists.
     */
    private function pendingTwoFactorUser(Request $request): User
    {
        $userId = $request->session()->get(self::PENDING_TWO_FACTOR);

        $user = $userId
            ? Tenant::runAsPlatform(fn () => User::find($userId))
            : null;

        if (! $user || ! $user->is_active) {
            $request->session()->forget(self::PENDING_TWO_FACTOR);

            throw ValidationException::withMessages([
                'code' => 'Your sign-in session has expired. Please sign in again.',
            ]);
        }

        Tenant::set($user->school_id);

        return $user;
    }

    /**
     * Completes the School Owner activation flow (see
     * App\Services\Platform\SchoolService::create()): the owner is created
     * with a random, never-shared password and a Laravel password-reset
     * token is emailed instead — this is where that token gets redeemed for
     * a real, owner-chosen password, and the owner is signed straight in.
     */
    public function activate(ActivateAccountRequest $request)
    {
        return $this->redeemPasswordResetToken(
            $request,
            invalidTokenMessage: 'This activation link is invalid or has expired.',
        );
    }

    /**
     * Requests a password-reset email for an existing account. Always
     * responds the same way whether or not the email is registered, so this
     * public endpoint can't be used to enumerate accounts.
     */
    public function forgotPassword(ForgotPasswordRequest $request)
    {
        $email = $request->validated()['email'];

        // Same cross-tenant reasoning as login()/activate(): which school
        // this email belongs to (if any) isn't known yet.
        Tenant::runAsPlatform(function () use ($email) {
            $user = User::where('email', $email)->first();

            if (! $user) {
                return;
            }

            $token = Password::broker()->createToken($user);

            Mail::to($user)->send(new PasswordResetMail($user, $token, $user->school));
        });

        return response()->json([
            'message' => 'If an account exists for that email, a password reset link has been sent.',
        ]);
    }

    /**
     * Redeems the link forgotPassword() emailed, sets a new password, and
     * signs the user in — the redemption side is identical to activate(),
     * just for an account that already existed.
     */
    public function resetPassword(ResetPasswordRequest $request)
    {
        return $this->redeemPasswordResetToken(
            $request,
            invalidTokenMessage: 'This reset link is invalid or has expired.',
        );
    }

    private function redeemPasswordResetToken(FormRequest $request, string $invalidTokenMessage)
    {
        $credentials = $request->validated();
        $resetUser = null;

        // The user's school_id isn't known until the broker resolves them by
        // email below — same chicken-and-egg reason login() uses
        // runAsPlatform(), since Tenant isn't set yet on this public route.
        $status = Tenant::runAsPlatform(function () use ($credentials, &$resetUser) {
            return Password::broker()->reset(
                [
                    'email' => $credentials['email'],
                    'token' => $credentials['token'],
                    'password' => $credentials['password'],
                ],
                function (User $user, string $password) use (&$resetUser) {
                    $user->forceFill(['password' => Hash::make($password)])->save();
                    $user->tokens()->delete();
                    $this->twoFactor->revokeTrustedDevices($user);
                    $resetUser = $user;
                }
            );
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'token' => match ($status) {
                    Password::INVALID_USER => 'We could not find an account for that email.',
                    Password::RESET_THROTTLED => 'Please wait a moment before trying again.',
                    default => $invalidTokenMessage,
                },
            ]);
        }

        Auth::login($resetUser);
        Tenant::set($resetUser->school_id);

        if (! $resetUser->is_active) {
            Auth::logout();

            throw ValidationException::withMessages([
                'email' => ['This account has been deactivated.'],
            ]);
        }

        $request->session()->regenerate();

        return new UserResource($resetUser);
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    public function me(Request $request)
    {
        return new UserResource($request->user());
    }

    private function notifyIfNewDevice(Request $request, User $user): void
    {
        if (config('session.driver') !== 'database') {
            return;
        }

        $sessions = DB::table(config('session.table', 'sessions'))->where('user_id', $user->id);
        if (! (clone $sessions)->exists()) {
            return;
        }

        $known = (clone $sessions)
            ->where('ip_address', $request->ip())
            ->where('user_agent', (string) $request->userAgent())
            ->exists();

        if ($known) {
            return;
        }

        $fingerprint = hash('sha256', $request->ip().'|'.$request->userAgent());
        rescue(fn () => $this->notifications->send(
            $user,
            'suspicious_login',
            'New sign-in detected',
            "Your account was signed in from {$request->ip()}. Review your active sessions if this was not you.",
            '/app/settings',
            ['ip_address' => $request->ip(), 'user_agent' => $request->userAgent()],
            "new-device:{$fingerprint}",
        ), report: true);
    }

    /**
     * Redeems the temporary password an admin generated (SchoolService::
     * create()) for a real one the user chose themselves. No old-password
     * confirmation is required — they've already proven who they are by
     * signing in with the temporary one to reach this point, and
     * EnsurePasswordHasBeenChanged blocks everything else in the app until
     * this is done.
     */
    public function changePassword(ChangePasswordRequest $request)
    {
        $user = $request->user();

        $user->forceFill([
            'password' => Hash::make($request->validated()['password']),
            'must_change_password' => false,
        ])->save();

        // A changed password must end every API token issued under the old
        // one, including any a compromised device may still hold.
        $user->tokens()->delete();
        $this->twoFactor->revokeTrustedDevices($user);

        return new UserResource($user);
    }
}
