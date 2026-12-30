<?php
declare(strict_types=1);

require __DIR__ . '/../../usage.php';

$dir = sys_get_temp_dir() . '/opensdr-' . bin2hex(random_bytes(8));
mkdir($dir);
function checkCounts(int $now, int $active, int $total, string $action = '', string $key = 'a', int $seq = 1): void
{
    global $dir;
    $event = $action ? windowEvent(json_encode(['id' => str_repeat($key, 32), 'seq' => $seq, 'action' => $action])) : null;
    $actual = windowCounts($dir, $event, $now);
    if ($actual !== ['active' => $active, 'total' => $total]) {
        throw new RuntimeException("Expected $active / $total at $now, got " . json_encode($actual));
    }
}

try {
    checkCounts(0, 0, 0);
    checkCounts(1, 1, 1, 'start');
    checkCounts(2, 1, 1, 'start');
    checkCounts(3, 1, 1, 'live', 'a', 2);
    checkCounts(4, 2, 2, 'start', 'b');
    checkCounts(5, 1, 2, 'end', 'b', 3);
    checkCounts(6, 1, 2, 'live', 'b', 2);
    checkCounts(7, 1, 2);
    checkCounts(8, 2, 2, 'live', 'b', 4);
    checkCounts(9, 2, 2, 'end', 'c', 2);
    checkCounts(10, 2, 3, 'start', 'c');
    checkCounts(153, 1, 3);
    checkCounts(160, 0, 3);
    checkCounts(200, 1, 3, 'live', 'a', 3);
    checkCounts(201, 0, 3, 'end', 'a', 4);
    foreach (['{}', '{"action":"start","id":"x","seq":1}', '[]', 'not json'] as $body) {
        try {
            windowEvent($body);
            throw new RuntimeException('Invalid event accepted');
        } catch (InvalidArgumentException $expected) {}
    }
    file_put_contents($dir . '/usage.json', 'broken');
    try {
        windowCounts($dir, null, 220);
        throw new LogicException('Broken data silently reset');
    } catch (RuntimeException $expected) {}
    echo "Usage counter OK\n";
} finally {
    foreach (glob($dir . '/*') as $file) unlink($file);
    rmdir($dir);
}
