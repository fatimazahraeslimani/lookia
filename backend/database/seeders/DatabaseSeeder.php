<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([[1, Role::ADMIN, 'Administrateur'], [2, Role::MERCHANT, 'Commerçant'], [3, Role::STOCK_MANAGER, 'Gestionnaire de stock']] as [$id, $code, $label]) {
            Role::updateOrCreate(['id' => $id], ['code' => $code, 'label' => $label]);
        }

        User::firstOrCreate(['email' => env('ADMIN_EMAIL', 'admin@lookia.ma')], [
            'name' => 'Administrateur LOOKIA', 'password' => env('ADMIN_PASSWORD', 'Admin12345'), 'role_id' => 1,
        ]);

        foreach (['platform_name' => 'LOOKIA', 'registrations_open' => '1', 'max_daily_generations' => '50'] as $k => $v) {
            Setting::firstOrCreate(['key' => $k], ['value' => $v]);
        }
    }
}
