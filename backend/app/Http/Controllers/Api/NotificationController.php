<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        return ['unread' => Notification::where('is_read', false)->count(),
            'items' => Notification::when($request->boolean('unread'), fn ($q) => $q->where('is_read', false))
                ->latest()->paginate(30)];
    }

    public function read(Notification $notification)
    {
        $notification->update(['is_read' => true]);

        return $notification;
    }

    public function readAll()
    {
        Notification::where('is_read', false)->update(['is_read' => true]);

        return response()->noContent();
    }

    public function destroy(Notification $notification)
    {
        $notification->delete();

        return response()->noContent();
    }
}
