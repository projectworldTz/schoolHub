<?php

namespace Tests\Concerns;

use App\Mail\TwoFactorCodeMail;
use Illuminate\Support\Facades\Mail;

/** For tests that sign in from a new device: reads the emailed code (Mail must be faked). */
trait ReadsTwoFactorCode
{
    protected function emailedTwoFactorCode(): string
    {
        $code = null;
        Mail::assertSent(TwoFactorCodeMail::class, function (TwoFactorCodeMail $mail) use (&$code) {
            $code = $mail->code;

            return true;
        });

        $this->assertNotNull($code, 'No two-factor code was emailed.');

        return $code;
    }
}
