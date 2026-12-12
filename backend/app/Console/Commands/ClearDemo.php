<?php

namespace App\Console\Commands;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Supprime les boutiques de DemoSeeder (comptes, données, fichiers), y compris ce qui y a été ajouté à la main. Les autres comptes ne changent pas. */
class ClearDemo extends Command
{
    protected $signature = 'lookia:clear-demo {--force : Sans demander de confirmation}';

    protected $description = 'Supprimer les boutiques de démonstration et leurs données';

    public function handle(): int
    {
        $users = User::whereIn('email', DemoSeeder::emails())->get();
        if ($users->isEmpty()) {
            $this->info('Aucun compte de démonstration.');

            return self::SUCCESS;
        }
        $this->table(['E-mail', 'Boutique'], $users->map(fn ($u) => [$u->email, $u->shop_name])->all());
        if (! $this->option('force') && ! $this->confirm('Supprimer ces comptes et toutes leurs données ?')) {
            return self::FAILURE;
        }

        $shops = $users->whereNull('merchant_id')->pluck('id');
        DB::transaction(function () use ($shops, $users) {
            // Les lignes de vente et d'achat bloquent la suppression des produits : elles partent d'abord
            DB::table('sales')->whereIn('merchant_id', $shops)->delete();
            DB::table('purchases')->whereIn('merchant_id', $shops)->delete();
            $all = User::whereIn('id', $users->pluck('id'))->orWhereIn('merchant_id', $shops)->get();
            $all->each(fn ($u) => $u->tokens()->delete());
            $all->sortByDesc('merchant_id')->each(fn ($u) => $u->delete());
        });
        foreach (['public', 'local'] as $name) {
            $disk = Storage::disk($name);
            foreach ($disk->directories() as $dir) {
                $shops->each(fn ($id) => $disk->deleteDirectory("{$dir}/{$id}"));
            }
        }
        $this->info($users->count().' compte(s) de démonstration supprimé(s).');

        return self::SUCCESS;
    }
}
