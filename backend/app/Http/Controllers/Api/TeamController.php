<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password as PasswordRule;

/** Le commerçant gère ses gestionnaires de stock. */
class TeamController extends Controller
{
    public function index(Request $request)
    {
        return $request->user()->employees()->get()->map(fn ($u) => AuthController::present($u));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:120', 'email' => 'required|email|max:190|unique:users,email',
            'phone' => 'nullable|string|max:30', 'password' => ['required', PasswordRule::min(8)->letters()->numbers()],
        ]);
        $u = User::create($data + ['role_id' => Role::idFor(Role::STOCK_MANAGER), 'merchant_id' => $request->user()->id]);

        return response()->json(AuthController::present($u), 201);
    }

    public function update(Request $request, User $user)
    {
        abort_unless($user->merchant_id === $request->user()->id, 404);
        $data = $request->validate([
            'name' => 'required|string|max:120', 'email' => ['required', 'email', Rule::unique('users')->ignore($user->id)],
            'phone' => 'nullable|string|max:30', 'is_active' => 'boolean',
            'password' => ['nullable', PasswordRule::min(8)->letters()->numbers()],
        ]);
        if (empty($data['password'])) {
            unset($data['password']);
        }
        $user->update($data);
        if (! $user->is_active) {
            $user->tokens()->delete();
        }

        return AuthController::present($user);
    }

    public function destroy(Request $request, User $user)
    {
        abort_unless($user->merchant_id === $request->user()->id, 404);
        $user->delete();

        return response()->noContent();
    }
}
