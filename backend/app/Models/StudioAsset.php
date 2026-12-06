<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class StudioAsset extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['studio_project_id', 'kind', 'prompt', 'seed', 'width', 'height', 'provider', 'status', 'path', 'message', 'attempts'];

    protected $hidden = ['path'];

    public function project()
    {
        return $this->belongsTo(StudioProject::class, 'studio_project_id');
    }
}
