<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\GeneratedImage;
use App\Models\Product;
use App\Models\Publication;
use App\Models\Role;
use App\Models\Sale;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Espace administrateur : comptes, rôles, statistiques globales, paramètres. */
class AdminController extends Controller
{
    public function stats()
    {
        return [
            'merchants' => User::whereHas('role', fn ($q) => $q->where('code', Role::MERCHANT))->count(),
            'users' => User::count(),
            'products' => Product::count(),
            'sales' => Sale::where('status', '!=', 'cancelled')->count(),
            'revenue' => (float) Sale::where('status', '!=', 'cancelled')->sum(DB::raw('total_amount - returned_amount')),
            'generations' => GeneratedImage::count(),
            'publications' => Publication::where('status', 'published')->count(),
            'activity' => ActivityLog::with('user:id,name')->latest()->limit(30)->get(),
        ];
    }

    public function users(Request $request)
    {
        return User::with('owner:id,name,shop_name')
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%")->orWhere('shop_name', 'like', "%{$s}%")))
            ->when($request->role, fn ($q, $r) => $q->whereHas('role', fn ($w) => $w->where('code', $r)))
            ->latest()->paginate(30)->through(fn ($u) => AuthController::present($u) + ['owner' => $u->owner?->only(['id', 'name', 'shop_name']), 'created_at' => $u->created_at]);
    }

    public function updateUser(Request $request, User $user)
    {
        $data = $request->validate(['is_active' => 'boolean', 'role' => 'nullable|in:admin,merchant,stock_manager']);
        abort_if($user->id === $request->user()->id && isset($data['is_active']) && ! $data['is_active'], 422, 'Vous ne pouvez pas désactiver votre propre compte.');
        if (isset($data['role'])) {
            $user->role_id = Role::idFor($data['role']);
        }
        if (isset($data['is_active'])) {
            $user->is_active = $data['is_active'];
            if (! $user->is_active) {
                $user->tokens()->delete();
            }
        }
        $user->save();

        return AuthController::present($user->fresh());
    }

    /** État des intégrations externes (variables manquantes, URL de rappel à déclarer), sans aucun secret. */
    public function integrations()
    {
        $tryon = \App\Services\TryOn\TryOnManager::status();
        $oauth = \App\Services\Social\OAuthService::configured();
        $sample = \App\Services\Social\Media::publicUrl('x.jpg');

        return [
            'tryon' => $tryon,
            'studio' => ['text' => \App\Services\AI\AiTextService::status(), 'image' => \App\Services\AI\ImageGenService::status()],
            'social' => collect(['facebook' => ['META_APP_ID', 'META_APP_SECRET'], 'instagram' => ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET'],
                'tiktok' => ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET']])->map(fn ($vars, $p) => [
                    'configured' => $oauth[$p], 'env' => $vars,
                    'redirect_uri' => \App\Services\Social\OAuthService::redirectUri($p),
                ]),
            'public_media' => ['base' => substr($sample, 0, -strlen('/storage/x.jpg')), 'reachable' => \App\Services\Social\Media::isPubliclyReachable($sample)],
            'queue' => ['connection' => config('queue.default'), 'pending_jobs' => rescue(fn () => \Illuminate\Support\Facades\DB::table('jobs')->count(), null, false)],
        ];
    }

    public function roles()
    {
        return Role::all();
    }

    public function settings()
    {
        return Setting::pluck('value', 'key');
    }

    public function saveSettings(Request $request)
    {
        $data = $request->validate(['platform_name' => 'nullable|string|max:80', 'support_email' => 'nullable|email',
            'registrations_open' => 'nullable|in:0,1', 'max_daily_generations' => 'nullable|integer|min:1|max:10000', 'max_daily_studio_ai' => 'nullable|integer|min:1|max:10000']);
        foreach ($data as $k => $v) {
            Setting::put($k, $v);
        }

        return Setting::pluck('value', 'key');
    }
}
