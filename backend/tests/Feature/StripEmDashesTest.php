<?php

namespace Tests\Feature;

use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StripEmDashesTest extends TestCase
{
    use RefreshDatabase;

    private const D = "\u{2014}";

    public function test_command_reports_then_removes_em_dashes_from_stored_content(): void
    {
        $this->seed(DatabaseSeeder::class);
        $merchant = DB::table('users')->where('role_id', 2)->value('id')
            ?? DB::table('users')->insertGetId(['name' => 'M', 'email' => 'm@x.ma', 'password' => 'x', 'role_id' => 2, 'created_at' => now(), 'updated_at' => now()]);
        $note = DB::table('notifications')->insertGetId(['merchant_id' => $merchant, 'type' => 'system', 'title' => 'Compte expiré',
            'message' => 'Boutique '.self::D.' jeton expiré', 'is_read' => false, 'created_at' => now(), 'updated_at' => now()]);
        $clean = DB::table('notifications')->insertGetId(['merchant_id' => $merchant, 'type' => 'system', 'title' => 'OK',
            'message' => 'Rien à corriger', 'is_read' => false, 'created_at' => now(), 'updated_at' => now()]);

        $this->artisan('lookia:strip-em-dashes', ['--dry-run' => true])->expectsOutputToContain('1 valeur(s) à corriger')->assertSuccessful();
        $this->assertSame('Boutique '.self::D.' jeton expiré', DB::table('notifications')->where('id', $note)->value('message'), 'Simulation : aucune écriture');

        $this->artisan('lookia:strip-em-dashes')->assertSuccessful();
        $this->assertSame('Boutique, jeton expiré', DB::table('notifications')->where('id', $note)->value('message'));
        $this->assertSame('Rien à corriger', DB::table('notifications')->where('id', $clean)->value('message'));
        $this->artisan('lookia:strip-em-dashes', ['--dry-run' => true])->expectsOutputToContain('Aucun tiret cadratin')->assertSuccessful();
    }
}
