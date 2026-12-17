<?php

namespace Tests\Feature;

use App\Mail\TwoFactorCodeMail;
use App\Models\TrustedDevice;
use App\Models\User;
use App\Services\Auth\TwoFactorService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\Concerns\SetsUpTenant;
use Tests\TestCase;

/**
 * Sign-ins from an unknown device must prove the mailbox with an emailed
 * one-time code before a session is created.
 */
class TwoFactorLoginTest extends TestCase
{
    use RefreshDatabase, SetsUpTenant;

    private const PASSWORD = 'Correct-Horse-9';

    protected function setUp(): void
    {
        parent::setUp();

        // Session-backed routes only run for requests from a stateful (SPA) origin.
        $this->withHeader('Referer', 'http://localhost:5173');
        // JSON requests only carry cookies when credentials are enabled, as a browser's fetch would.
        $this->withCredentials();
    }

    private function account(): User
    {
        $school = $this->createSchool();

        return $this->createUser($school, 'School Owner', [
            'email' => 'amina@riverside.test',
            'password' => Hash::make(self::PASSWORD),
        ]);
    }

    private function login(): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/auth/login', [
            'email' => 'amina@riverside.test',
            'password' => self::PASSWORD,
        ]);
    }

    /** Reads the code from the most recent email sent by the app. */
    private function emailedCode(): string
    {
        $code = null;
        Mail::assertSent(TwoFactorCodeMail::class, function (TwoFactorCodeMail $mail) use (&$code) {
            $code = $mail->code;

            return true;
        });

        $this->assertNotNull($code);

        return $code;
    }

    private function meIsSignedIn(): bool
    {
        return $this->getJson('/api/auth/me')->status() === 200;
    }

    public function test_a_new_device_is_sent_a_code_and_not_signed_in(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $this->account();

        $response = $this->login();

        $response->assertStatus(202)
            ->assertJsonPath('two_factor_required', true)
            ->assertJsonPath('email_hint', 'a****@riverside.test');
        Mail::assertSent(TwoFactorCodeMail::class, fn (TwoFactorCodeMail $mail) => $mail->hasTo('amina@riverside.test'));
        $this->assertFalse($this->meIsSignedIn());
    }

    public function test_the_correct_code_signs_in_and_trusts_the_device(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $this->account();
        $this->login()->assertStatus(202);

        $response = $this->postJson('/api/auth/two-factor/verify', ['code' => $this->emailedCode()]);

        $response->assertOk()->assertJsonPath('data.email', 'amina@riverside.test');
        $response->assertCookie(TwoFactorService::COOKIE);
        $this->assertTrue($this->meIsSignedIn());
        $this->assertDatabaseCount('trusted_devices', 1);
    }

    public function test_a_wrong_code_is_refused(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $this->account();
        $this->login()->assertStatus(202);

        $this->postJson('/api/auth/two-factor/verify', ['code' => '000000'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('code');
        $this->assertFalse($this->meIsSignedIn());
    }

    public function test_five_wrong_attempts_lock_the_code_even_if_it_is_then_correct(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $this->account();
        $this->login()->assertStatus(202);
        $real = $this->emailedCode();
        $wrong = $real === '000000' ? '111111' : '000000';

        for ($i = 0; $i < TwoFactorService::MAX_ATTEMPTS; $i++) {
            $this->postJson('/api/auth/two-factor/verify', ['code' => $wrong])->assertStatus(422);
        }

        $this->postJson('/api/auth/two-factor/verify', ['code' => $real])->assertStatus(422);
        $this->assertFalse($this->meIsSignedIn());
    }

    public function test_an_expired_code_is_refused(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $this->account();
        $this->login()->assertStatus(202);
        $code = $this->emailedCode();

        $this->travel(TwoFactorService::CODE_TTL_MINUTES + 1)->minutes();

        $this->postJson('/api/auth/two-factor/verify', ['code' => $code])->assertStatus(422);
        $this->assertFalse($this->meIsSignedIn());
    }

    public function test_a_resent_code_replaces_the_previous_one(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $this->account();
        $this->login()->assertStatus(202);
        $first = $this->emailedCode();

        $this->postJson('/api/auth/two-factor/resend')->assertOk();
        $second = $this->emailedCode();

        if ($first !== $second) {
            $this->postJson('/api/auth/two-factor/verify', ['code' => $first])->assertStatus(422);
        }
        $this->postJson('/api/auth/two-factor/verify', ['code' => $second])->assertOk();
    }

    public function test_a_trusted_device_signs_in_without_a_code(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $user = $this->account();
        TrustedDevice::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', 'known-device-token'),
            'expires_at' => now()->addDays(5),
        ]);

        $this->withCookie(TwoFactorService::COOKIE, 'known-device-token')
            ->postJson('/api/auth/login', ['email' => 'amina@riverside.test', 'password' => self::PASSWORD])
            ->assertOk()
            ->assertJsonPath('data.email', 'amina@riverside.test');
        Mail::assertNotSent(TwoFactorCodeMail::class);
    }

    public function test_an_expired_trusted_device_still_needs_a_code(): void
    {
        $this->seedPermissions();
        Mail::fake();
        $user = $this->account();
        TrustedDevice::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', 'old-device-token'),
            'expires_at' => now()->subDay(),
        ]);

        $this->withCookie(TwoFactorService::COOKIE, 'old-device-token')
            ->postJson('/api/auth/login', ['email' => 'amina@riverside.test', 'password' => self::PASSWORD])
            ->assertStatus(202);
    }

    public function test_verifying_without_a_sign_in_in_progress_is_refused(): void
    {
        $this->seedPermissions();

        $this->postJson('/api/auth/two-factor/verify', ['code' => '123456'])->assertStatus(422);
    }
}
