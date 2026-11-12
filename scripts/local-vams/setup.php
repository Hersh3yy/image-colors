<?php

// Local-only: give Image Colors its own user and API key on a VAMS running on
// this machine, so the app and its scripts can be developed without the
// production key. Run from the VAMS repo, against the LOCAL database:
//
//   cd ~/Code/VAMS
//   DB_HOST=127.0.0.1 php artisan db:seed --class=ImageColorsSeeder > /dev/null   # entry types (prints a key: keep it out of logs)
//   IMAGE_COLORS_ENV=~/Code/image-colors/.env DB_HOST=127.0.0.1 \
//     php artisan tinker --execute 'include "/abs/path/to/image-colors/scripts/local-vams/setup.php";'
//   DB_HOST=127.0.0.1 php artisan strapi:import-image-colors --user=image-colors-dev@vams.test | tail -1
//
// It creates (or reuses) image-colors-dev@vams.test, grants it the Image Colors
// entry types, and writes VAMS_API_KEY and friends into the given .env without
// printing the key. It refuses to run unless APP_ENV=local and the database
// host is this machine.

use App\Models\User;
use Database\Seeders\ImageColorsSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

$db = config('database.connections.'.config('database.default'));
$localHosts = ['127.0.0.1', 'localhost', '::1', 'postgres'];
if (! app()->environment('local') || ! in_array($db['host'] ?? '', $localHosts, true)) {
    echo "Refusing to run: APP_ENV=".app()->environment().", DB host=".($db['host'] ?? '?').". This script is for a local VAMS only.\n";

    return;
}

$email = 'image-colors-dev@vams.test';
$user = User::firstOrCreate(
    ['email' => $email],
    [
        'name' => 'Image Colors (local dev)',
        'password' => Hash::make(Str::random(40)),
        'email_verified_at' => now(),
        'is_admin' => false,
        'is_approved' => true,
        'approved_at' => now(),
    ]
);
$user->entry_type_permissions = array_values(array_unique(array_merge(
    $user->entry_type_permissions ?? [],
    ImageColorsSeeder::SLUGS
)));
if (! $user->api_key) {
    $user->api_key = Str::random(32);
}
$user->save();

echo "user: {$email} (".($user->wasRecentlyCreated ? 'created' : 'existing').")\n";
echo 'permissions: '.implode(', ', $user->entry_type_permissions)."\n";

$envPath = getenv('IMAGE_COLORS_ENV') ?: '';
if ($envPath === '') {
    echo "IMAGE_COLORS_ENV not set: nothing written. Set it to the app's .env path to store the key.\n";

    return;
}
$envPath = preg_replace('/^~/', getenv('HOME') ?: '~', $envPath);
$baseUrl = getenv('VAMS_LOCAL_URL') ?: 'http://127.0.0.1:8787';
$lines = is_file($envPath) ? preg_split('/\R/', rtrim((string) file_get_contents($envPath))) : [];
$set = function (string $key, string $value, bool $overwrite) use (&$lines): string {
    foreach ($lines as $i => $line) {
        if (preg_match('/^'.preg_quote($key, '/').'=/', $line)) {
            if (! $overwrite) {
                return 'kept';
            }
            $lines[$i] = "{$key}={$value}";

            return 'updated';
        }
    }
    $lines[] = "{$key}={$value}";

    return 'added';
};
$report = [
    'CMS_SOURCE' => $set('CMS_SOURCE', 'vams', true),
    'VAMS_BASE_URL' => $set('VAMS_BASE_URL', $baseUrl, true),
    'VAMS_API_KEY' => $set('VAMS_API_KEY', $user->api_key, true),
    // The gate on the app's own functions; any local value works.
    'PRESET_ACCESS_TOKEN' => $set('PRESET_ACCESS_TOKEN', 'local-dev', false),
    'NUXT_PUBLIC_PRESET_ACCESS_TOKEN' => $set('NUXT_PUBLIC_PRESET_ACCESS_TOKEN', 'local-dev', false),
];
file_put_contents($envPath, implode("\n", $lines)."\n");
echo "wrote {$envPath}: ".implode(', ', array_map(fn ($k, $v) => "{$k} {$v}", array_keys($report), $report))." (key: ".strlen($user->api_key)." chars, not shown)\n";
