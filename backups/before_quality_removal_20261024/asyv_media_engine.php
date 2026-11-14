<?php
/**
 * ASYVMEDIA STUDIO — Video Quality Engine
 * ----------------------------------------------------------
 * Real FFmpeg transcoding for uploaded videos.
 *
 * Guarantees enforced here:
 *  - The uploaded MASTER file is never modified, moved or replaced.
 *  - A quality tier is only attempted when the master is genuinely LARGER
 *    than that tier (no upscaling, no invented resolutions).
 *  - Every generated file is re-probed with ffprobe; a rendition row is only
 *    written when the produced file really plays at the recorded size.
 *    If it does not verify, nothing is published and the failure is reported.
 *  - When FFmpeg/ffprobe cannot be found the job is marked `awaiting_ffmpeg`
 *    with the exact requirement text - never a fake success.
 *
 * This file is additive: it is only loaded by the API actions that need it.
 */

require_once __DIR__ . '/config.php';

// ---------------------------------------------------------------
// Binary discovery & engine status
// ---------------------------------------------------------------

/**
 * Extra folders where ffmpeg/ffprobe are commonly installed.
 * A drop-in folder inside the project also works: asyvmedia/bin/ffmpeg.exe
 */
function asyv_engine_search_dirs(): array
{
    $dirs = [
        __DIR__ . '/bin',
        __DIR__ . '/ffmpeg/bin',
        __DIR__ . '/tools/ffmpeg/bin',
    ];

    if (DIRECTORY_SEPARATOR === '\\') {
        $dirs = array_merge($dirs, [
            'C:\\ffmpeg\\bin',
            'C:\\tools\\ffmpeg\\bin',
            'C:\\tools',
            'C:\\Program Files\\ffmpeg\\bin',
            'C:\\Program Files (x86)\\ffmpeg\\bin',
            'C:\\ProgramData\\chocolatey\\bin',
            'C:\\xampp\\ffmpeg\\bin',
            'C:\\laragon\\bin\\ffmpeg',
            getenv('SystemRoot') . '\\System32',
        ]);
        $local = getenv('LOCALAPPDATA');
        $user = getenv('USERPROFILE');
        if ($local) {
            $dirs[] = rtrim($local, '\\/') . '\\Microsoft\\WinGet\\Links';
            $dirs[] = rtrim($local, '\\/') . '\\Programs\\ffmpeg\\bin';
        }
        if ($user) {
            $dirs[] = rtrim($user, '\\/') . '\\scoop\\shims';
            $dirs[] = rtrim($user, '\\/') . '\\AppData\\Local\\Microsoft\\WinGet\\Links';
        }
    } else {
        $dirs = array_merge($dirs, [
            '/usr/local/bin', '/usr/bin', '/bin', '/opt/homebrew/bin',
            '/usr/local/ffmpeg/bin', '/opt/ffmpeg/bin',
        ]);
    }

    $pathEnv = getenv('PATH') ?: ($_SERVER['PATH'] ?? '');
    foreach (explode(PATH_SEPARATOR, (string)$pathEnv) as $p) {
        $p = trim($p);
        if ($p !== '') $dirs[] = $p;
    }

    return array_values(array_unique($dirs));
}

/** Locate an FFmpeg family binary, or null when it is not installed. */
function asyv_find_binary(string $name): ?string
{
    $override = $name === 'ffprobe' ? ASYV_FFPROBE_PATH : ASYV_FFMPEG_PATH;
    if ($override !== '') {
        if (is_file($override)) return $override;
        // Configured but missing: report honestly instead of silently falling back.
        return null;
    }

    $exe = DIRECTORY_SEPARATOR === '\\' ? $name . '.exe' : $name;
    foreach (asyv_engine_search_dirs() as $dir) {
        $cand = rtrim($dir, '\\/') . DIRECTORY_SEPARATOR . $exe;
        if (@is_file($cand)) return $cand;
        if (DIRECTORY_SEPARATOR === '\\' && @is_file(rtrim($dir, '\\/') . DIRECTORY_SEPARATOR . $name)) {
            return rtrim($dir, '\\/') . DIRECTORY_SEPARATOR . $name;
        }
    }
    return null;
}

/**
 * Detects the transcoding engine once per request (and caches the answer on disk
 * for a short while) so a slow host does not pay for repeated lookups.
 */
function asyv_engine_info(bool $fresh = false): array
{
    static $cached = null;
    if ($cached !== null && !$fresh) return $cached;

    $cacheFile = TMP_CHUNK_DIR . '/.media_engine.json';
    $ttl = 900;          // remember a good install for 15 min
    $missTtl = 45;       // re-check quickly right after the user installs FFmpeg

    if (!$fresh && is_file($cacheFile)) {
        $data = json_decode((string)@file_get_contents($cacheFile), true);
        if (is_array($data)) {
            $age = time() - (int)($data['checked_at'] ?? 0);
            $limit = !empty($data['available']) ? $ttl : $missTtl;
            if ($age <= $limit) { $cached = $data; return $cached; }
        }
    }

    $ffmpeg  = asyv_find_binary('ffmpeg');
    $ffprobe = asyv_find_binary('ffprobe');

    $info = [
        'available'      => false,
        'ffmpeg_path'    => $ffmpeg,
        'ffprobe_path'   => $ffprobe,
        'ffmpeg_version' => null,
        'ffprobe_version'=> null,
        'exec_enabled'   => function_exists('proc_open') || function_exists('exec'),
        'os'             => DIRECTORY_SEPARATOR === '\\' ? 'windows' : 'unix',
        'checked_at'     => time(),
        'requirement'    => null,
    ];

    if ($ffmpeg && function_exists('exec')) {
        $out = [];
        $code = -1;
        @exec(escapeshellarg($ffmpeg) . ' -version 2>&1', $out, $code);
        if ($code === 0 && !empty($out)) {
            $info['ffmpeg_version'] = trim(preg_replace('/\s+UIA?.*/', '', (string)($out[0] ?? '')));
        }
    }
    if ($ffprobe && function_exists('exec')) {
        $out = [];
        $code = -1;
        @exec(escapeshellarg($ffprobe) . ' -version 2>&1', $out, $code);
        if ($code === 0 && !empty($out)) {
            $info['ffprobe_version'] = trim((string)($out[0] ?? ''));
        }
    }

    $info['available'] = $ffmpeg !== null && $ffprobe !== null
        && $info['ffmpeg_version'] !== null && $info['ffprobe_version'] !== null
        && $info['exec_enabled'];

    if (!$info['available']) {
        if (!$info['exec_enabled']) {
            $info['requirement'] = 'PHP process control (proc_open/exec) is disabled by this host. Ask the hosting provider to enable it, or run the queue with the CLI worker.';
        } elseif ($ffmpeg === null || $ffprobe === null) {
            $dropIn = __DIR__ . '/bin';
            $info['requirement'] = 'FFmpeg is not installed on this server. Install FFmpeg (which provides ffmpeg and ffprobe) and make sure both binaries are reachable on PATH, '
                . 'or set ASYV_FFMPEG_PATH / ASYV_FFPROBE_PATH in config.php, or place them in ' . $dropIn . '/. '
                . 'Until then no quality renditions are generated and nothing is labelled with a resolution it does not have.';
        } else {
            $info['requirement'] = 'ffmpeg/ffprobe were found but did not run successfully (' . ($ffmpeg ?: 'ffmpeg missing') . ', ' . ($ffprobe ?: 'ffprobe missing') . '). Check that the binaries are executable by the web server user.';
        }
    }

    if (!is_dir(TMP_CHUNK_DIR)) @mkdir(TMP_CHUNK_DIR, 0777, true);
    @file_put_contents($cacheFile, json_encode($info));

    $cached = $info;
    return $cached;
}

// ---------------------------------------------------------------
// Process execution (deadline-aware, no shell string interpolation)
// ---------------------------------------------------------------

/**
 * Runs a binary with an argument array (never a composed shell string), streams
 * stdout/stderr, and hard-stops it at the deadline. Returns exit code, or -1 on
 * timeout / spawn failure. $progressCb can read progress files while it runs.
 */
function asyv_run_process(array $argv, int $timeoutSeconds, callable $progressCb = null): array
{
    $cmd = array_values($argv);
    $bin = array_shift($cmd);
    $out = '';
    $err = '';
    $exit = -1;
    $timedOut = false;

    if (!is_file($bin) && strpbrk($bin, '/\\') !== false) {
        return ['exit' => -1, 'out' => '', 'err' => 'Binary not found: ' . $bin, 'timed_out' => false];
    }

    if (function_exists('proc_open')) {
        $descriptors = [1 => ['pipe', 'r'], 2 => ['pipe', 'r']];
        $proc = @proc_open($cmd, $descriptors, $pipes, __DIR__, null, ['bypass_shell' => true]);
        if (!is_resource($proc)) {
            return ['exit' => -1, 'out' => '', 'err' => 'The host blocked process execution (proc_open failed).', 'timed_out' => false];
        }
        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);

        $start = microtime(true);
        $deadline = $start + max(5, $timeoutSeconds);
        while (true) {
            $status = proc_get_status($proc);
            if (!$status['running']) break;
            $out .= (string)@fread($pipes[1], 65536);
            $err .= (string)@fread($pipes[2], 65536);
            if ($progressCb) $progressCb();
            if (microtime(true) > $deadline) {
                $timedOut = true;
                @proc_terminate($proc, 9);
                usleep(300000);
                break;
            }
            usleep(120000);
        }
        $out .= (string)@stream_get_contents($pipes[1]);
        $err .= (string)@stream_get_contents($pipes[2]);
        @fclose($pipes[1]);
        @fclose($pipes[2]);
        $exit = $timedOut ? -1 : (int)proc_close($proc);
        if ($timedOut) proc_close($proc);

        return [
            'exit'      => $exit,
            'out'       => $out,
            'err'       => $err ?: 'Processing timed out after ' . $timeoutSeconds . 's.',
            'timed_out' => $timedOut,
        ];
    }

    // Fallback: plain exec() (no streaming progress)
    $quoted = escapeshellarg($bin);
    foreach ($cmd as $a) $quoted .= ' ' . escapeshellarg((string)$a);
    $line = [];
    $code = 0;
    @exec($quoted . ' 2>&1', $line, $code);
    return ['exit' => (int)$code, 'out' => '', 'err' => implode("\n", $line), 'timed_out' => false];
}

// ---------------------------------------------------------------
// ffprobe
// ---------------------------------------------------------------

/** Probes a media file and returns honest technical facts (or null). */
function asyv_probe_file(string $absPath, int $timeoutSeconds = 30): ?array
{
    if (!is_file($absPath)) return null;
    $engine = asyv_engine_info();
    if (empty($engine['ffprobe_path'])) return null;

    $argv = [
        $engine['ffprobe_path'], '-v', 'error', '-print_format', 'json',
        '-show_format', '-show_streams', '-show_entries',
        'stream=index,codec_type,codec_name,width,height,bit_rate,avg_frame_rate:format=duration,bit_rate,size,format_name',
        $absPath,
    ];

    $run = asyv_run_process($argv, $timeoutSeconds);
    $json = json_decode(trim($run['out']), true);
    if ($run['exit'] !== 0 || !is_array($json)) return null;

    $video = null;
    $hasAudio = false;
    foreach ((array)($json['streams'] ?? []) as $s) {
        if (($s['codec_type'] ?? '') === 'video' && $video === null
            && (int)($s['width'] ?? 0) > 0 && (int)($s['height'] ?? 0) > 0) {
            $video = $s;
        }
        if (($s['codec_type'] ?? '') === 'audio') $hasAudio = true;
    }
    if ($video === null) return null;

    $fmt = $json['format'] ?? [];
    $duration = (float)($fmt['duration'] ?? 0);
    if ($duration <= 0) $duration = (float)($video['duration'] ?? 0);
    $bitrate = (int)($fmt['bit_rate'] ?? 0) ?: (int)($video['bit_rate'] ?? 0);

    $w = (int)$video['width'];
    $h = (int)$video['height'];

    return [
        'width'          => $w,
        'height'         => $h,
        'short_side'     => min($w, $h),
        'long_side'      => max($w, $h),
        'orientation'    => $w >= $h ? 'landscape' : 'portrait',
        'duration'       => round($duration, 3),
        'bitrate_kbps'   => $bitrate > 0 ? (int)round($bitrate / 1000) : 0,
        'video_codec'    => (string)($video['codec_name'] ?? ''),
        'has_audio'      => $hasAudio,
        'format'         => (string)($fmt['format_name'] ?? ''),
        'filesize_bytes' => (int)($fmt['size'] ?? (@filesize($absPath) ?: 0)),
    ];
}

/** Human label built ONLY from measured pixel heights. */
function asyv_quality_label(int $shortSide, ?int $bitrateKbps = 0): string
{
    if ($shortSide <= 0) return 'Original';
    $label = $shortSide . 'p';
    if ($shortSide >= 1920) $label .= ' · Ultra HD';
    elseif ($shortSide >= 720) $label .= ' · HD';
    return $label;
}

/**
 * Which tiers are genuinely worth building for this master.
 * A tier is included only when the master short side is strictly bigger,
 * so nothing is ever upscaled and no fake quality is offered.
 */
function asyv_quality_plan(array $probe): array
{
    $plan = [];
    $srcShort = (int)($probe['short_side'] ?? 0);
    $w = (int)($probe['width'] ?? 0);
    $h = (int)($probe['height'] ?? 0);
    if ($srcShort <= 0 || $w <= 0 || $h <= 0) return $plan;

    foreach ((array)ASYV_QUALITY_TIERS as $tier) {
        $tier = (int)$tier;
        if ($tier <= 0 || $tier >= $srcShort) continue;   // never upscale / never equal

        if ($probe['orientation'] === 'landscape') {
            $tw = (int)round($w * ($tier / $h));
            $th = $tier;
        } else {
            $tw = $tier;
            $th = (int)round($h * ($tier / $w));
        }
        $tw -= $tw % 2;                                    // h264 needs even dims
        $th -= $th % 2;
        if ($tw < 16 || $th < 16) continue;
        if ($tw >= $w || $th >= $h) continue;              // must really be smaller

        $plan[] = [
            'tier'  => $tier,
            'profile' => 'p' . $tier,
            'label' => asyv_quality_label($tier),
            'width' => $tw,
            'height' => $th,
        ];
    }
    usort($plan, fn($a, $b) => $b['tier'] <=> $a['tier']);
    return $plan;
}

/** Encoder settings per tier (crf / rate ceiling / audio bitrate). */
function asyv_tier_encoder_settings(int $tier): array
{
    if ($tier >= 1440) return ['crf' => 22, 'maxrate' => '9000k', 'bufsize' => '13500k', 'audio' => '192k', 'preset' => 'veryfast'];
    if ($tier >= 1080) return ['crf' => 23, 'maxrate' => '5000k', 'bufsize' => '7500k',  'audio' => '160k', 'preset' => 'veryfast'];
    if ($tier >= 720)  return ['crf' => 24, 'maxrate' => '3000k', 'bufsize' => '4500k',  'audio' => '128k', 'preset' => 'veryfast'];
    if ($tier >= 480)  return ['crf' => 26, 'maxrate' => '1200k', 'bufsize' => '1800k',  'audio' => '128k', 'preset' => 'veryfast'];
    return                  ['crf' => 28, 'maxrate' => '750k',  'bufsize' => '1125k',  'audio' => '96k',  'preset' => 'veryfast'];
}

// ---------------------------------------------------------------
// Paths
// ---------------------------------------------------------------

/** Safely resolves a stored media_url to an absolute path inside uploads/. */
function asyv_resolve_media_path(string $mediaUrl): ?string
{
    $mediaUrl = str_replace('\\', '/', trim($mediaUrl));
    if ($mediaUrl === '') return null;

    // Accept both "uploads/videos/x.mp4" and a full URL to the same file.
    if (preg_match('#(^|/)(uploads/.+)$#', $mediaUrl, $m)) $mediaUrl = $m[2];
    if (strpos($mediaUrl, 'uploads/') !== 0) return null;
    if (strpos($mediaUrl, '..') !== false) return null;

    $abs = realpath(__DIR__ . '/' . $mediaUrl);
    $root = realpath(UPLOAD_DIR);
    if (!$abs || !$root) return null;
    if (stripos(str_replace('\\', '/', $abs), str_replace('\\', '/', $root)) !== 0) return null;
    return is_file($abs) ? $abs : null;
}

function asyv_rendition_dir(int $postId): string
{
    $dir = RENDITION_DIR . '/p' . $postId;
    if (!is_dir($dir)) @mkdir($dir, 0777, true);
    return $dir;
}

function asyv_rendition_url(int $postId, string $profile): string
{
    return RENDITION_URL . '/p' . $postId . '/' . $profile . '.mp4';
}

// ---------------------------------------------------------------
// Job queue
// ---------------------------------------------------------------

function asyv_transcode_job_lock(int $jobId)
{
    if (!is_dir(TMP_CHUNK_DIR)) @mkdir(TMP_CHUNK_DIR, 0777, true);
    $fh = @fopen(TMP_CHUNK_DIR . '/job_' . $jobId . '.lock', 'c+');
    if (!$fh) return null;
    if (!@flock($fh, LOCK_EX | LOCK_NB)) {
        fclose($fh);
        return null;
    }
    return $fh;
}

/** Registers (or refreshes) the measured master rendition row. */
function asyv_record_source_rendition(PDO $pdo, int $postId, ?int $jobId, array $probe, string $mediaUrl): void
{
    $stmt = $pdo->prepare("
        INSERT INTO post_renditions
            (post_id, job_id, profile, label, width, height, short_side, bitrate_kbps,
             duration_seconds, filesize_bytes, media_url, codec, is_source, verified)
        VALUES (?, ?, 'source', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
        ON DUPLICATE KEY UPDATE
            label = VALUES(label), width = VALUES(width), height = VALUES(height),
            short_side = VALUES(short_side), bitrate_kbps = VALUES(bitrate_kbps),
            duration_seconds = VALUES(duration_seconds), filesize_bytes = VALUES(filesize_bytes),
            media_url = VALUES(media_url), codec = VALUES(codec), verified = 1
    ");
    $stmt->execute([
        $postId, $jobId,
        asyv_quality_label((int)$probe['short_side'], (int)$probe['bitrate_kbps']) . ' · Original',
        (int)$probe['width'], (int)$probe['height'], (int)$probe['short_side'],
        (int)$probe['bitrate_kbps'], (float)$probe['duration'], (int)$probe['filesize_bytes'],
        $mediaUrl, $probe['video_codec'],
    ]);
}

/**
 * Creates the queue entry for a freshly published video.
 * Returns ['job_id' => int, 'queued' => bool, 'engine' => array, 'note' => string]
 */
function asyv_transcode_enqueue(PDO $pdo, int $postId, ?int $userId, string $mediaUrl): array
{
    $engine = asyv_engine_info();
    $abs = asyv_resolve_media_path($mediaUrl);

    $wanted = '';
    $sw = $sh = $ss = $sb = 0;
    $sdur = 0.0;
    $note = '';

    if (!$abs) {
        $note = 'Master file could not be located on disk, so no renditions were started.';
    } elseif ($engine['available']) {
        $probe = asyv_probe_file($abs);
        if (!$probe) {
            $note = 'ffprobe could not read this file - it may not be a valid video.';
        } else {
            $sw = $probe['width']; $sh = $probe['height']; $ss = $probe['short_side'];
            $sb = $probe['bitrate_kbps']; $sdur = $probe['duration'];
            asyv_record_source_rendition($pdo, $postId, null, $probe, $mediaUrl);
            $tiers = asyv_quality_plan($probe);
            $wanted = implode(',', array_column($tiers, 'profile'));
            if (!$tiers) {
                $note = 'Master measures ' . $sw . '×' . $sh . ' (' . asyv_quality_label($ss) . '), which is at or below the '
                    . implode('/', ASYV_QUALITY_TIERS) . ' ladder - there is nothing lower to generate, so only the original is offered.';
            }
        }
    } else {
        $note = (string)$engine['requirement'];
    }

    $spawnKey = bin2hex(random_bytes(16));
    $status = $abs && $engine['available'] && $wanted !== '' ? 'queued'
        : ($abs && !$engine['available'] ? 'awaiting_ffmpeg' : 'failed');

    // One job per post: re-publishing simply refreshes the queue row.
    $pdo->prepare("DELETE FROM transcode_jobs WHERE post_id = ? AND status IN ('queued','running')")->execute([$postId]);
    $stmt = $pdo->prepare("
        INSERT INTO transcode_jobs
            (post_id, user_id, source_path, source_width, source_height, source_short_side,
             source_duration_seconds, source_bitrate_kbps, wanted_profiles, status,
             step_label, engine, error_message, spawn_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([
        $postId, $userId, $mediaUrl, $sw, $sh, $ss, $sdur, $sb, $wanted, $status,
        $wanted !== '' ? 'Queued for transcoding' : $note,
        $engine['ffmpeg_version'] ?: null,
        $note !== '' ? $note : null,
        $spawnKey,
    ]);

    return [
        'job_id' => (int)$pdo->lastInsertId(),
        'queued' => $status === 'queued',
        'status' => $status,
        'engine' => $engine,
        'note'   => $note,
        'spawn_key' => $spawnKey,
    ];
}

/**
 * Resumable worker: converts the remaining tiers for one job inside a time
 * budget, verifying every output before publishing it.
 */
function asyv_transcode_run(PDO $pdo, int $jobId, int $budgetSeconds = 55): array
{
    @set_time_limit(0);
    $start = microtime(true);

    $stmt = $pdo->prepare("SELECT * FROM transcode_jobs WHERE id = ?");
    $stmt->execute([$jobId]);
    $job = $stmt->fetch();
    if (!$job) return ['ok' => false, 'error' => 'Job not found.'];

    $lock = asyv_transcode_job_lock($jobId);
    if ($lock === null) {
        return ['ok' => true, 'busy' => true, 'job' => $job,
                'note' => 'Another process is already working on this job.'];
    }

    $engine = asyv_engine_info(true);
    if (!$engine['available']) {
        $msg = (string)$engine['requirement'];
        $pdo->prepare("UPDATE transcode_jobs SET status='awaiting_ffmpeg', step_label=?, error_message=?, attempts=attempts+1 WHERE id=?")
            ->execute(['Waiting for FFmpeg', $msg, $jobId]);
        flock($lock, LOCK_UN); fclose($lock);
        return ['ok' => false, 'awaiting_ffmpeg' => true, 'error' => $msg, 'engine' => $engine];
    }

    $abs = asyv_resolve_media_path($job['source_path']);
    if (!$abs) {
        $pdo->prepare("UPDATE transcode_jobs SET status='failed', step_label=?, error_message=? WHERE id=?")
            ->execute(['Master file missing', 'The master file is no longer on disk: ' . $job['source_path'], $jobId]);
        flock($lock, LOCK_UN); fclose($lock);
        return ['ok' => false, 'error' => 'Master file missing on server.'];
    }

    $postId = (int)$job['post_id'];
    $probe = asyv_probe_file($abs);
    if (!$probe) {
        $pdo->prepare("UPDATE transcode_jobs SET status='failed', step_label=?, error_message=? WHERE id=?")
            ->execute(['Unreadable master', 'ffprobe could not read the master file - the upload may be corrupt or unsupported.', $jobId]);
        flock($lock, LOCK_UN); fclose($lock);
        return ['ok' => false, 'error' => 'ffprobe could not read the master file.'];
    }
    asyv_record_source_rendition($pdo, $postId, $jobId, $probe, $job['source_path']);

    $plan = asyv_quality_plan($probe);
    $done = array_filter(array_map('trim', explode(',', (string)$job['done_profiles'])));
    $existing = $pdo->prepare("SELECT profile FROM post_renditions WHERE post_id = ? AND verified = 1");
    $existing->execute([$postId]);
    foreach ($existing->fetchAll(PDO::FETCH_COLUMN) as $p) {
        if (!in_array($p, $done, true)) $done[] = $p;
    }

    $pdo->prepare("UPDATE transcode_jobs SET status='running', attempts=attempts+1, started_at=COALESCE(started_at, NOW()), error_message=NULL, engine=? WHERE id=?")
        ->execute([$engine['ffmpeg_version'], $jobId]);

    // Progress reporting feeds the player/admin status while ffmpeg is running.
    $progressFile = TMP_CHUNK_DIR . '/job_' . $jobId . '.progress';
    $updateProgress = function (int $percent, string $label) use ($pdo, $jobId) {
        $pdo->prepare("UPDATE transcode_jobs SET progress_percent = ?, step_label = ? WHERE id = ?")
            ->execute([max(0, min(100, $percent)), $label, $jobId]);
    };

    $generated = [];
    $failures = [];
    $remaining = array_values(array_filter($plan, fn($t) => !in_array($t['profile'], $done, true)));
    $totalSteps = max(1, count($plan));
    $interrupted = false;

    foreach ($remaining as $i => $tierSpec) {
        $profile = $tierSpec['profile'];
        $globalIndex = count($done) + $i;
        $base = (int)floor(($globalIndex / $totalSteps) * 100);

        $left = $budgetSeconds - (microtime(true) - $start);
        if ($left < 8) { $interrupted = true; break; }

        $enc = asyv_tier_encoder_settings((int)$tierSpec['tier']);
        $finalPath = asyv_rendition_dir($postId) . '/' . $profile . '.mp4';
        $partPath  = $finalPath . '.part.mp4';
        @unlink($partPath);
        @file_put_contents($progressFile, '');

        $label = 'Generating ' . $tierSpec['label'] . ' (' . $tierSpec['width'] . '×' . $tierSpec['height'] . ')';
        $updateProgress($base, $label);

        $argv = [
            $engine['ffmpeg_path'], '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
            '-progress', $progressFile,
            '-i', $abs,
            '-map', '0:v:0', '-map', '0:a:0?',
            '-vf', 'scale=' . $tierSpec['width'] . ':' . $tierSpec['height'] . ',setsar=1',
            '-c:v', 'libx264', '-preset', $enc['preset'], '-crf', (string)$enc['crf'],
            '-maxrate', $enc['maxrate'], '-bufsize', $enc['bufsize'],
            '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
            '-c:a', 'aac', '-b:a', $enc['audio'], '-ac', '2',
            '-movflags', '+faststart',
            '-strict', '-2',
            $partPath,
        ];

        $stepLabel = $label;
        $srcDuration = (float)$probe['duration'];
        $run = asyv_run_process($argv, (int)max(10, floor($left)), function () use ($base, $totalSteps, $progressFile, $updateProgress, $stepLabel, $srcDuration) {
            // ffmpeg's -progress file reports out_time_us / out_time_ms while encoding,
            // which gives a truthful per-tier percentage instead of a fake spinner.
            $txt = @file_get_contents($progressFile);
            if ($txt === false) return;
            if (!preg_match('/out_time_(?:us|ms)=(\d+)/', $txt, $m)) return;
            // Both out_time_us and (legacy-named) out_time_ms carry microseconds in
            // ffmpeg's -progress stream.
            $seconds = ((int)$m[1]) / 1000000;
            $fraction = $srcDuration > 0 ? min(0.99, $seconds / $srcDuration) : 0;
            $updateProgress($base + (int)floor($fraction * (100 / $totalSteps)), $stepLabel . ' - ' . (int)round($fraction * 100) . '%');
        });
        @unlink($progressFile);

        if ($run['exit'] !== 0 || !is_file($partPath) || filesize($partPath) < 2048) {
            @unlink($partPath);
            $detail = trim(substr((string)$run['err'], -500));
            $failures[$profile] = $run['timed_out']
                ? 'Timed out after ' . $budgetSeconds . 's budget.'
                : ($detail !== '' ? $detail : 'FFmpeg returned an error.');
            $pdo->prepare("UPDATE transcode_jobs SET error_message = ? WHERE id = ?")
                ->execute([json_encode([$profile => $failures[$profile]]), $jobId]);
            continue;
        }

        // VERIFY before publishing: the file must exist, decode, and really have
        // the declared pixel size and (near) full duration.
        $outProbe = asyv_probe_file($partPath, 20);
        if (!$outProbe) {
            @unlink($partPath);
            $failures[$profile] = 'Generated file failed ffprobe verification and was discarded.';
            continue;
        }
        $durOk = $probe['duration'] <= 0
            || ($outProbe['duration'] >= $probe['duration'] * 0.90 && $outProbe['duration'] <= $probe['duration'] * 1.15);
        $dimOk = $outProbe['width'] === (int)$tierSpec['width'] && $outProbe['height'] === (int)$tierSpec['height'];
        if (!$durOk || !$dimOk) {
            @unlink($partPath);
            $failures[$profile] = 'Output did not match the requested quality (' . $outProbe['width'] . '×' . $outProbe['height']
                . ', ' . $outProbe['duration'] . 's) and was discarded - nothing mislabelled was kept.';
            continue;
        }

        if (!@rename($partPath, $finalPath)) {
            if (!@copy($partPath, $finalPath)) {
                @unlink($partPath);
                $failures[$profile] = 'Could not store the generated file on disk.';
                continue;
            }
            @unlink($partPath);
        }

        $stmt = $pdo->prepare("
            INSERT INTO post_renditions
                (post_id, job_id, profile, label, width, height, short_side, bitrate_kbps,
                 duration_seconds, filesize_bytes, media_url, codec, is_source, verified)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
            ON DUPLICATE KEY UPDATE
                label=VALUES(label), width=VALUES(width), height=VALUES(height), short_side=VALUES(short_side),
                bitrate_kbps=VALUES(bitrate_kbps), duration_seconds=VALUES(duration_seconds),
                filesize_bytes=VALUES(filesize_bytes), media_url=VALUES(media_url), codec=VALUES(codec),
                verified=1, job_id=VALUES(job_id)
        ");
        $stmt->execute([
            $postId, $jobId, $profile,
            asyv_quality_label((int)$outProbe['short_side']) . ' · ' . $outProbe['width'] . '×' . $outProbe['height'],
            (int)$outProbe['width'], (int)$outProbe['height'], (int)$outProbe['short_side'],
            (int)$outProbe['bitrate_kbps'], (float)$outProbe['duration'], (int)filesize($finalPath),
            asyv_rendition_url($postId, $profile), $outProbe['video_codec'],
        ]);

        $done[] = $profile;
        $generated[] = $profile;
        $pdo->prepare("UPDATE transcode_jobs SET done_profiles = ?, progress_percent = ? WHERE id = ?")
            ->execute([implode(',', $done), (int)floor(((count($done)) / $totalSteps) * 100), $jobId]);
    }

    $stillMissing = array_values(array_filter($plan, fn($t) => !in_array($t['profile'], $done, true)));
    if (!$stillMissing) {
        $status = $failures ? 'partial' : 'completed';
        $pdo->prepare("UPDATE transcode_jobs SET status=?, progress_percent=100, step_label=?, finished_at=NOW(), error_message=? WHERE id=?")
            ->execute([$status, $failures ? 'Finished with failures' : 'All available qualities generated',
                       $failures ? json_encode($failures) : null, $jobId]);
    } else {
        $pdo->prepare("UPDATE transcode_jobs SET status=?, step_label=?, error_message=?, finished_at=NULL WHERE id=?")
            ->execute([$interrupted ? 'partial' : 'partial',
                       $interrupted ? 'Paused - continuing in the background' : 'Some qualities could not be generated',
                       $failures ? json_encode($failures) : null, $jobId]);
    }

    flock($lock, LOCK_UN);
    fclose($lock);

    return [
        'ok' => true,
        'generated' => $generated,
        'failures' => $failures,
        'interrupted' => $interrupted,
        'renditions' => asyv_post_renditions($pdo, $postId),
        'elapsed_seconds' => round(microtime(true) - $start, 1),
    ];
}

/** Best-effort background kick so uploads never block on transcoding. */
function asyv_transcode_dispatch(int $jobId, string $spawnKey): bool
{
    if (!function_exists('curl_init')) return false;
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (int)($_SERVER['SERVER_PORT'] ?? 80) === 443 ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/asyvmedia/index.php')), '/');
    $url = $scheme . '://' . $host . $dir . '/api.php?action=transcode_run&job_id=' . $jobId . '&spawn=' . urlencode($spawnKey);

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT_MS => 800,
        CURLOPT_TIMEOUT_MS => 900,
        CURLOPT_NOSIGNAL => 1,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => 0,
    ]);
    @curl_exec($ch);
    curl_close($ch);
    return true;
}

/** Verified renditions only - this list is what the player and downloader may use. */
function asyv_post_renditions(PDO $pdo, int $postId): array
{
    try {
        $stmt = $pdo->prepare("
            SELECT id, profile, label, width, height, short_side, bitrate_kbps, duration_seconds,
                   filesize_bytes, media_url, codec, is_source
            FROM post_renditions
            WHERE post_id = ? AND verified = 1
            ORDER BY is_source DESC, short_side DESC, id ASC
        ");
        $stmt->execute([$postId]);
        return $stmt->fetchAll();
    } catch (Exception $e) {
        return [];
    }
}

function asyv_post_job(PDO $pdo, int $postId): ?array
{
    try {
        $stmt = $pdo->prepare("SELECT * FROM transcode_jobs WHERE post_id = ? ORDER BY id DESC LIMIT 1");
        $stmt->execute([$postId]);
        $job = $stmt->fetch();
        return $job ?: null;
    } catch (Exception $e) {
        return null;
    }
}

/** Compact status block consumed by the player + admin console. */
function asyv_transcode_state(PDO $pdo, int $postId): array
{
    $job = asyv_post_job($pdo, $postId);
    $engine = asyv_engine_info();
    if (!$job) {
        return ['has_job' => false, 'engine_available' => (bool)$engine['available'], 'requirement' => $engine['requirement']];
    }
    $wanted = array_filter(array_map('trim', explode(',', (string)$job['wanted_profiles'])));
    $done = array_filter(array_map('trim', explode(',', (string)$job['done_profiles'])));
    return [
        'has_job' => true,
        'job_id' => (int)$job['id'],
        'status' => $job['status'],
        'progress' => (int)$job['progress_percent'],
        'step' => $job['step_label'],
        'attempts' => (int)$job['attempts'],
        'engine' => $job['engine'],
        'engine_available' => (bool)$engine['available'],
        'requirement' => $engine['requirement'],
        'error' => $job['error_message'],
        'pending_tiers' => array_values(array_diff($wanted, $done)),
        'source_label' => (int)$job['source_short_side'] > 0
            ? asyv_quality_label((int)$job['source_short_side'])
            : 'Original master',
        'source_dimensions' => ((int)$job['source_width']) . '×' . ((int)$job['source_height']),
    ];
}
