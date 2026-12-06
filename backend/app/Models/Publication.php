<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Publication multi-réseaux (Instagram, Facebook, TikTok).
 * - content_type : post (photo ou carrousel), story, video (Reel / vidéo).
 * - status (global) : draft | scheduled | publishing | published | partial | failed | manual_required.
 * - platform_status[réseau] : {state, id?, ref?, kind?, url?, message?, account_id?, stats?, at}
 *   state : published | published_manually | processing | inbox | manual | reconnect | failed.
 */
class Publication extends Model
{
    use BelongsToMerchant;

    public const TYPES = ['post', 'story', 'video'];

    /** Statuts depuis lesquels une publication peut (re)partir vers les réseaux. */
    public const CLAIMABLE = ['draft', 'scheduled', 'failed', 'partial', 'manual_required'];

    /** Onglets de la page Publications. */
    public const TABS = [
        'todo' => ['failed', 'partial', 'manual_required'],
        'scheduled' => ['scheduled', 'publishing'],
        'published' => ['published'],
        'drafts' => ['draft'],
    ];

    protected $fillable = ['generated_image_id', 'studio_project_id', 'content_type', 'image_path', 'media_paths', 'video_path', 'cover_path',
        'video_meta', 'ai_generated', 'caption', 'hashtags', 'platforms', 'platform_options', 'scheduled_at', 'published_at', 'locked_at', 'status',
        'external_ids', 'platform_status', 'error_message', 'views_count', 'likes_count', 'comments_count', 'shares_count'];

    protected $casts = ['platforms' => 'array', 'platform_options' => 'array', 'external_ids' => 'array', 'platform_status' => 'array',
        'media_paths' => 'array', 'video_meta' => 'array', 'ai_generated' => 'boolean',
        'scheduled_at' => 'datetime', 'published_at' => 'datetime', 'locked_at' => 'datetime'];

    protected $appends = ['image_url', 'media_urls', 'video_url', 'cover_url', 'post_urls', 'needs_action'];

    /** Toutes les images à publier (carrousel : plusieurs ; sinon l'image principale). */
    public function mediaPaths(): array
    {
        if ($this->content_type === 'video') {
            return [];
        }
        $paths = array_values(array_filter($this->media_paths ?? []));

        return $paths ?: array_values(array_filter([$this->image_path]));
    }

    public function isVideo(): bool
    {
        return $this->content_type === 'video' || ($this->content_type === 'story' && $this->video_path);
    }

    /** Texte à publier sur un réseau : texte personnalisé éventuel, sinon texte commun, puis hashtags. */
    public function textFor(string $platform): string
    {
        $custom = $this->platform_options['captions'][$platform] ?? null;
        $caption = is_string($custom) && trim($custom) !== '' ? $custom : ($this->caption ?? '');

        return trim($caption."\n\n".($this->hashtags ?? ''));
    }

    private static function url(?string $path): ?string
    {
        return $path ? asset("storage/{$path}") : null;
    }

    public function getImageUrlAttribute(): ?string
    {
        return self::url($this->image_path ?: $this->cover_path);
    }

    public function getMediaUrlsAttribute(): array
    {
        return array_map(fn ($p) => self::url($p), $this->mediaPaths());
    }

    public function getVideoUrlAttribute(): ?string
    {
        return self::url($this->video_path);
    }

    public function getCoverUrlAttribute(): ?string
    {
        return self::url($this->cover_path);
    }

    /** Liens vers les publications en ligne (quand le réseau fournit un lien ou un identifiant exploitable). */
    public function getPostUrlsAttribute(): array
    {
        $urls = [];
        foreach ($this->platform_status ?? [] as $platform => $s) {
            if (! empty($s['url'])) {
                $urls[$platform] = $s['url'];
            }
        }
        if (empty($urls['facebook']) && ! empty($this->external_ids['facebook']) && ($this->platform_status['facebook']['kind'] ?? null) === null) {
            $urls['facebook'] = 'https://www.facebook.com/'.$this->external_ids['facebook'];
        }

        return $urls;
    }

    /** Programmée mais en retard (planificateur arrêté) ou action attendue du commerçant. */
    public function getNeedsActionAttribute(): bool
    {
        return in_array($this->status, self::TABS['todo'], true)
            || ($this->status === 'scheduled' && $this->scheduled_at && $this->scheduled_at->lt(now()->subMinutes(10)));
    }

    public function scopeTab(Builder $q, string $tab): Builder
    {
        if ($tab === 'todo') {
            return $q->where(fn ($w) => $w->whereIn('status', self::TABS['todo'])
                ->orWhere(fn ($o) => $o->where('status', 'scheduled')->where('scheduled_at', '<', now()->subMinutes(10))));
        }

        return $q->whereIn('status', self::TABS[$tab] ?? []);
    }

    public function generatedImage()
    {
        return $this->belongsTo(GeneratedImage::class);
    }

    public function studioProject()
    {
        return $this->belongsTo(StudioProject::class);
    }
}
