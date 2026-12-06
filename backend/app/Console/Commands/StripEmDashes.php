<?php

namespace App\Console\Commands;

use App\Support\Typography;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * One-off clean-up of stored content: removes the em dash (U+2014) from every text and JSON column
 * of the application tables (product descriptions, notifications, captions, Studio texts…).
 * JSON columns are decoded and re-encoded, since Laravel's json cast stores the character as an escaped Unicode sequence.
 * Run with --dry-run first to see what would change.
 */
class StripEmDashes extends Command
{
    protected $signature = 'lookia:strip-em-dashes {--dry-run : Only count the values that would change}';

    protected $description = 'Remove the em dash from stored application content';

    /** Framework / technical tables: no user-facing content. */
    private const SKIP = ['migrations', 'password_reset_tokens', 'sessions', 'personal_access_tokens', 'cache', 'cache_locks',
        'jobs', 'job_batches', 'failed_jobs'];

    private const TEXT_TYPES = ['char', 'varchar', 'text', 'tinytext', 'mediumtext', 'longtext', 'json', 'string'];

    public function handle(): int
    {
        $dry = (bool) $this->option('dry-run');
        $dash = "\u{2014}";
        $escaped = '\\u2014'; // JSON-encoded form
        $total = 0;
        $rows = [];

        foreach (Schema::getTableListing(schemaQualified: false) as $table) {
            if (in_array($table, self::SKIP, true) || ! Schema::hasColumn($table, 'id')) {
                continue;
            }
            foreach (Schema::getColumns($table) as $col) {
                if (! in_array(strtolower($col['type_name']), self::TEXT_TYPES, true)) {
                    continue;
                }
                $name = $col['name'];
                $json = strtolower($col['type_name']) === 'json';
                $hits = DB::table($table)->select(['id', $name])
                    ->where(fn ($q) => $q->where($name, 'like', "%{$dash}%")->when($json, fn ($q) => $q->orWhere($name, 'like', '%'.str_replace('\\', '\\\\', $escaped).'%')))
                    ->get();
                $changed = 0;
                foreach ($hits as $row) {
                    $new = $json ? $this->cleanJson($row->{$name}) : Typography::withoutEmDash($row->{$name});
                    if ($new === $row->{$name}) {
                        continue;
                    }
                    $changed++;
                    if (! $dry) {
                        DB::table($table)->where('id', $row->id)->update([$name => $new]);
                    }
                }
                if ($changed) {
                    $rows[] = [$table, $name, $changed];
                    $total += $changed;
                }
            }
        }

        $rows ? $this->table(['Table', 'Colonne', $dry ? 'À corriger' : 'Corrigées'], $rows) : $this->info('Aucun tiret cadratin trouvé.');
        $this->info(($dry ? 'Simulation : ' : 'Terminé : ').$total.' valeur(s)'.($dry ? ' à corriger.' : ' corrigée(s).'));

        return self::SUCCESS;
    }

    private function cleanJson(?string $value): ?string
    {
        $data = json_decode((string) $value, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            return Typography::withoutEmDash($value);
        }
        $clean = $data;
        if (is_array($clean)) {
            array_walk_recursive($clean, function (&$v) {
                if (is_string($v)) {
                    $v = Typography::withoutEmDash($v);
                }
            });
        } elseif (is_string($clean)) {
            $clean = Typography::withoutEmDash($clean);
        }

        // Re-encoded (same flags as Laravel's json cast) only when a value really changed
        return $clean === $data ? $value : json_encode($clean);
    }
}
