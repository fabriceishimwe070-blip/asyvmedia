<?php
/**
 * ASYVMEDIA STUDIO — Quality Engine CLI Worker
 * ----------------------------------------------------------
 * Drains the transcode_jobs queue from the command line / cron, which is the
 * reliable option on hosts where a background HTTP self-request is not allowed.
 *
 * Usage (always point at the PHP that has pdo_mysql enabled):
 *   C:\xampp\php\php.exe transcode_worker.php --once
 *   /usr/bin/php transcode_worker.php --loops=0 --budget=120      (keep running)
 *
 * Cron example (every 5 minutes, quiet) - the schedule field is written as
 * a minute list so this comment block stays valid PHP:
 *   0,5,10,15,20,25,30,35,40,45,50,55 * * * * /usr/bin/php /home/USER/public_html/transcode_worker.php --once >/dev/null 2>&1
 *
 * Nothing here touches the master uploads: it only writes derived files into
 * uploads/renditions/ and rows into transcode_jobs / post_renditions.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'The quality worker is a command-line tool only.']);
    exit;
}

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/asyv_media_engine.php';

$opts = getopt('', ['once', 'loops::', 'budget::', 'idle::', 'quiet']);
$single   = isset($opts['once']);
$loops    = isset($opts['loops']) ? (int)$opts['loops'] : ($single ? 1 : 200);
$budget   = isset($opts['budget']) ? (int)$opts['budget'] : 600;   // seconds per job
$idleWait = isset($opts['idle']) ? (int)$opts['idle'] : 20;        // sleep when queue is empty
$quiet    = isset($opts['quiet']);

$log = function ($msg) use ($quiet) {
    if ($quiet) return;
    echo '[' . date('Y-m-d H:i:s') . '] ' . $msg . PHP_EOL;
};

$engine = asyv_engine_info(true);
if (!$engine['available']) {
    $log('FFmpeg NOT detected. Jobs stay parked as "awaiting_ffmpeg" - no renditions are faked.');
    $log('Requirement: ' . $engine['requirement']);
} else {
    $log('Engine ready: ' . $engine['ffmpeg_version'] . ' | ffprobe: ' . basename((string)$engine['ffprobe_path']));
}

$pdo = DB::getConnection();
$processed = 0;

for ($loop = 0; $loop < $loops; $loop++) {
    $ids = $pdo->query("
        SELECT id, status FROM transcode_jobs
        WHERE status IN ('queued', 'partial', 'failed', 'awaiting_ffmpeg')
        ORDER BY FIELD(status, 'queued', 'partial', 'failed', 'awaiting_ffmpeg'), id ASC
        LIMIT 1
    ")->fetchAll();

    if (!$ids) {
        if ($engine['available']) {
            // No queue entries yet: register videos that were published before the
            // engine existed, so the backfill also works without the admin panel.
            $missing = $pdo->query("
                SELECT p.id, p.user_id, p.media_url FROM posts p
                WHERE p.media_type IN ('short_video','long_video','live_replay')
                  AND NOT EXISTS (SELECT 1 FROM transcode_jobs tj WHERE tj.post_id = p.id)
                ORDER BY p.id DESC LIMIT 3
            ")->fetchAll();
            if (!$missing) {
                if ($loop + 1 < $loops) { usleep($idleWait * 1000000); continue; }
                $log('Queue is empty and every video is already registered. Done.');
                break;
            }
            foreach ($missing as $m) {
                $enq = asyv_transcode_enqueue($pdo, (int)$m['id'], $m['user_id'] !== null ? (int)$m['user_id'] : null, (string)$m['media_url']);
                $log('Registered post #' . $m['id'] . ' -> ' . $enq['status'] . ($enq['note'] ? ' (' . $enq['note'] . ')' : ''));
            }
            continue;
        }
        // Without FFmpeg there is nothing productive to do; park the pending rows.
        $parked = $pdo->exec("UPDATE transcode_jobs SET status='awaiting_ffmpeg', step_label='Waiting for FFmpeg', error_message=" . $pdo->quote((string)$engine['requirement']) . " WHERE status IN ('queued','partial','failed')");
        $log('No FFmpeg: parked ' . (int)$parked . ' job(s) as awaiting_ffmpeg, then stopping.');
        break;
    }

    $jobId = (int)$ids[0]['id'];
    $t0 = microtime(true);
    $res = asyv_transcode_run($pdo, $jobId, $budget);
    $secs = round(microtime(true) - $t0, 1);

    if (!empty($res['awaiting_ffmpeg'])) {
        $log('Job #' . $jobId . ' parked: awaiting FFmpeg.');
        break;
    }
    if (!empty($res['busy'])) {
        $log('Job #' . $jobId . ' is already being processed elsewhere.');
        usleep(5000000);
        continue;
    }
    if (!empty($res['error'])) {
        $log('Job #' . $jobId . ' error: ' . $res['error']);
        continue;
    }

    $processed++;
    $made = !empty($res['generated']) ? implode(', ', $res['generated']) : 'none new';
    $failed = !empty($res['failures']) ? json_encode($res['failures']) : '';
    $log('Job #' . $jobId . ' finished in ' . $secs . 's -> generated: ' . $made . ($failed ? ' | failed: ' . $failed : ''));
}

if (!$quiet) {
    $final = $pdo->query("SELECT status, COUNT(*) c FROM transcode_jobs GROUP BY status")->fetchAll();
    $summary = [];
    foreach ($final as $f) $summary[] = $f['status'] . '=' . $f['c'];
    $log('Worker exit. Jobs: ' . ($summary ? implode(', ', $summary) : 'none') . ' | processed this run: ' . $processed);
}
