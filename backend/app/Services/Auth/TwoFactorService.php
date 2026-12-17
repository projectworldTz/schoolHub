<?php

namespace App\Services\Auth;

use App\Mail\TwoFactorCodeMail;
use App\Models\LoginChallenge;
use App\Models\TrustedDevice;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * Email-code verification for sign-ins from a device the account hasn't
 * verified yet. A device is "known" only when it carries a trusted-device
 * cookie issued after a successful code check for that same account.
 */
class TwoFactorService
{
    public const COOKIE = 'schoolhub_trusted_device';

    public const CODE_TTL_MINUTES = 10;

    public const MAX_ATTEMPTS = 5;

    public const TRUST_DAYS = 30;

    public function requiresCode(User $user, Request $request): bool
    {
        return ! $this->isTrustedDevice($user, $request);
    }

    public function isTrustedDevice(User $user, Request $request): bool
    {
        $token = $request->cookie(self::COOKIE);
        if (! is_string($token) || $token === '') {
            return false;
        }

        $device = TrustedDevice::query()
            ->where('user_id', $user->id)
            ->where('token_hash', hash('sha256', $token))
            ->where('expires_at', '>', now())
            ->first();

        if (! $device) {
            return false;
        }

        $device->forceFill(['last_used_at' => now()])->save();

        return true;
    }

    /** Creates a fresh code (invalidating any earlier one) and emails it. */
    public function sendCode(User $user): void
    {
        LoginChallenge::query()
            ->where('user_id', $user->id)
            ->whereNull('consumed_at')
            ->update(['consumed_at' => now()]);

        $code = (string) random_int(100000, 999999);

        LoginChallenge::create([
            'user_id' => $user->id,
            'code_hash' => Hash::make($code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes(self::CODE_TTL_MINUTES),
        ]);

        Mail::to($user)->send(new TwoFactorCodeMail($user, $code, self::CODE_TTL_MINUTES));
    }

    public function verify(User $user, string $code): bool
    {
        $challenge = LoginChallenge::query()
            ->where('user_id', $user->id)
            ->whereNull('consumed_at')
            ->latest('created_at')
            ->first();

        if (! $challenge || $challenge->expires_at->isPast() || $challenge->attempts >= self::MAX_ATTEMPTS) {
            return false;
        }

        $challenge->increment('attempts');

        if (! Hash::check($code, $challenge->code_hash)) {
            return false;
        }

        $challenge->forceFill(['consumed_at' => now()])->save();

        return true;
    }

    /** Records this browser as trusted and returns the cookie that proves it. */
    public function trust(User $user, Request $request): Cookie
    {
        $token = Str::random(64);

        TrustedDevice::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $token),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'ip_address' => $request->ip(),
            'last_used_at' => now(),
            'expires_at' => now()->addDays(self::TRUST_DAYS),
        ]);

        return cookie(
            self::COOKIE,
            $token,
            60 * 24 * self::TRUST_DAYS,
            '/',
            null,
            (bool) config('session.secure'),
            true,
            false,
            'lax',
        );
    }

    /** Ends every trusted device for an account, e.g. after a password change. */
    public function revokeTrustedDevices(User $user): void
    {
        TrustedDevice::query()->where('user_id', $user->id)->delete();
    }

    public function maskedEmail(User $user): string
    {
        [$name, $domain] = array_pad(explode('@', $user->email, 2), 2, '');
        $visible = mb_substr($name, 0, 1);

        return $visible.str_repeat('*', max(3, mb_strlen($name) - 1)).'@'.$domain;
    }
}
