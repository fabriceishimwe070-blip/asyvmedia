<?php
// Which container types does the server actually recognise on the chunk path?
foreach (glob(__DIR__ . '/uploads/videos/*') as $f) {
    printf("%-46s %-22s %10d  magic=%s\n", basename($f), (string)mime_content_type($f), filesize($f),
        bin2hex(file_get_contents($f, false, null, 0, 12)));
}
