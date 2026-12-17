<?php

namespace App\Support\Auth;

use App\Models\User;
use Spatie\Permission\Models\Role;

/**
 * Who may grant a role to, or change, a staff account. Shared by the user
 * management and staff removal flows so the rules can't drift apart.
 *
 * An actor may only touch an account whose protected authority (the
 * permissions below) they already hold. The School Owner is the exception:
 * the owner role is off-limits to everyone except another School Owner.
 */
class AccountAuthority
{
    public const PROTECTED_PERMISSIONS = ['users.manage', 'school-settings.manage'];

    /** Roles an actor may assign. Throws 403 otherwise. */
    public static function assertCanGrantRoles(array $roleNames, User $actor): void
    {
        if ($actor->hasRole('School Owner')) {
            return;
        }

        abort_if(
            in_array('School Owner', $roleNames, true),
            403,
            'Only the School Owner can assign the School Owner role.'
        );

        foreach ($roleNames as $roleName) {
            $role = Role::findByName($roleName, 'web');
            self::assertHoldsProtectedPermissions(
                $actor,
                $role->permissions->pluck('name')->all(),
                'You cannot assign a role with more authority than your own.'
            );
        }
    }

    /** Edit, email change or removal of an existing account. Throws 403 otherwise. */
    public static function assertCanManageTarget(User $target, User $actor): void
    {
        if ($actor->hasRole('School Owner')) {
            return;
        }

        abort_if(
            $target->hasRole('School Owner'),
            403,
            'Only the School Owner can change the School Owner account.'
        );

        self::assertHoldsProtectedPermissions(
            $actor,
            $target->getAllPermissions()->pluck('name')->all(),
            'You cannot change an account with more authority than your own.'
        );
    }

    private static function assertHoldsProtectedPermissions(User $actor, array $permissionNames, string $message): void
    {
        foreach (array_intersect($permissionNames, self::PROTECTED_PERMISSIONS) as $permission) {
            abort_unless($actor->can($permission), 403, $message);
        }
    }
}
