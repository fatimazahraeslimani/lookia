<?php

namespace Tests\Feature;

use App\Services\Tunnel;
use Tests\TestCase;

/** Tunnel HTTPS local : l'adresse n'est utilisée que tant que le battement de cœur est récent. */
class TunnelTest extends TestCase
{
    protected function tearDown(): void
    {
        Tunnel::clear();
        parent::tearDown();
    }

    public function test_tunnel_address_is_only_active_while_heartbeat_is_fresh(): void
    {
        Tunnel::clear();
        $this->assertNull(Tunnel::active());

        Tunnel::write('https://abc-def.trycloudflare.com', false, time());
        $this->assertSame('https://abc-def.trycloudflare.com', Tunnel::active()['url']);

        // Arrêt brutal (fenêtre fermée) : plus de battement de cœur -> adresse ignorée
        file_put_contents(Tunnel::file(), json_encode(['url' => 'https://abc-def.trycloudflare.com', 'full' => false,
            'started_at' => time() - 120, 'heartbeat' => time() - Tunnel::STALE_AFTER - 1]));
        $this->assertNull(Tunnel::active());
    }
}
