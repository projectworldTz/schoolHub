<x-mail::message>
# Your sign-in code

Hi {{ $user->name }},

Someone is signing in to your {{ config('app.name') }} account from a device we don't recognise. Enter this code to continue:

<x-mail::panel>
# {{ $code }}
</x-mail::panel>

This code expires in {{ $ttlMinutes }} minutes. If you didn't try to sign in, ignore this email and consider changing your password.

Thanks,<br>
{{ config('app.name') }}
</x-mail::message>
