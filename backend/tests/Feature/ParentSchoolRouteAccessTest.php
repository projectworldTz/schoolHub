<?php

namespace Tests\Feature;

use App\Models\InventoryItem;
use App\Models\InventoryTransaction;
use Database\Seeders\Phase6PermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SetsUpTenant;
use Tests\TestCase;

/**
 * Parents must not be able to read school-wide operational data. The
 * /api/school/* group is gated only by feature flags, not by role, so any
 * authenticated account reaching it is limited solely by each controller's
 * own checks. This pins the expected behaviour for one endpoint that has
 * no permission check at all (InventoryTransactionController::index).
 */
class ParentSchoolRouteAccessTest extends TestCase
{
    use RefreshDatabase, SetsUpTenant;

    public function test_a_parent_cannot_read_school_inventory_transactions(): void
    {
        $this->seedPermissions();
        $this->seed(Phase6PermissionsSeeder::class);
        $school = $this->createSchool(['inventory_enabled' => true]);

        $item = InventoryItem::create([
            'school_id' => $school->id,
            'name' => 'Chalk',
            'unit' => 'box',
            'quantity' => 10,
        ]);
        InventoryTransaction::create([
            'school_id' => $school->id,
            'inventory_item_id' => $item->id,
            'type' => 'out',
            'quantity' => 2,
            'transaction_date' => '2026-03-01',
        ]);

        $parent = $this->createUser($school, 'Parent');

        $this->actingAs($parent, 'web')
            ->getJson('/api/school/inventory-transactions')
            ->assertForbidden();
    }

    public function test_a_school_owner_can_read_school_inventory_transactions(): void
    {
        // Control case: proves the endpoint works for authorised staff, so the
        // parent assertion above is failing on access, not on a broken fixture.
        $this->seedPermissions();
        $this->seed(Phase6PermissionsSeeder::class);
        $school = $this->createSchool(['inventory_enabled' => true]);

        $item = InventoryItem::create([
            'school_id' => $school->id,
            'name' => 'Chalk',
            'unit' => 'box',
            'quantity' => 10,
        ]);
        InventoryTransaction::create([
            'school_id' => $school->id,
            'inventory_item_id' => $item->id,
            'type' => 'out',
            'quantity' => 2,
            'transaction_date' => '2026-03-01',
        ]);

        $owner = $this->createUser($school, 'School Owner');

        $this->actingAs($owner, 'web')
            ->getJson('/api/school/inventory-transactions')
            ->assertOk();
    }
}
