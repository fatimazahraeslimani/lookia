<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        abort_if(Setting::get('registrations_open', '1') === '0', 403, 'Les inscriptions sont fermées.');
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'shop_name' => 'required|string|max:150',
            'email' => 'required|email|max:190|unique:users,email',
            'phone' => 'nullable|string|max:30',
            'password' => ['required', 'confirmed', PasswordRule::min(8)->letters()->numbers()],
        ]);
        $user = User::create($data + ['role_id' => Role::idFor(Role::MERCHANT)]);

        return $this->tokenResponse($user, 201);
    }

    public function login(Request $request)
    {
        $data = $request->validate(['email' => 'required|email', 'password' => 'required|string']);
        $key = 'login:'.Str::lower($data['email']).'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['email' => 'Trop de tentatives. Réessayez dans '.RateLimiter::availableIn($key).' s.']);
        }
        $user = User::where('email', $data['email'])->first();
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            RateLimiter::hit($key, 60);
            throw ValidationException::withMessages(['email' => 'Identifiants incorrects.']);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => 'Ce compte est désactivé.']);
        }
        RateLimiter::clear($key);
        $user->forceFill(['last_login_at' => now()])->save();

        return $this->tokenResponse($user);
    }

    public function me(Request $request)
    {
        return $this->present($request->user());
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->noContent();
    }

    public function forgot(Request $request)
    {
        $request->validate(['email' => 'required|email']);
        Password::sendResetLink($request->only('email'));

        // Same answer whether the e-mail exists or not: the broker status is never returned
        // (it would reveal which addresses have an account).
        return response()->json(['message' => 'Si un compte existe, un lien de réinitialisation a été envoyé.',
            'mailer' => config('mail.default')]);
    }

    public function reset(Request $request)
    {
        $request->validate([
            'token' => 'required', 'email' => 'required|email',
            'password' => ['required', 'confirmed', PasswordRule::min(8)->letters()->numbers()],
        ]);
        $status = Password::reset($request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                $user->forceFill(['password' => $password])->save();
                $user->tokens()->delete();
            });
        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }

        return response()->json(['message' => 'Mot de passe réinitialisé.']);
    }

    private function tokenResponse(User $user, int $code = 200)
    {
        $token = $user->createToken('lookia-spa')->plainTextToken;

        return response()->json(['token' => $token, 'user' => $this->present($user)], $code);
    }

    public static function present(User $user): array
    {
        $owner = $user->merchant_id ? $user->owner : $user;

        return $user->only(['id', 'name', 'email', 'phone', 'shop_name', 'timezone', 'currency', 'showcase_opt_in', 'is_active', 'merchant_id', 'last_login_at'])
            + ['role' => $user->role->code, 'role_label' => $user->role->label,
                'shop' => $owner?->shop_name, 'shop_currency' => $owner?->currency ?? 'DH',
                'avatar_url' => $user->avatar_path ? asset('storage/'.$user->avatar_path) : null];
    }
}
