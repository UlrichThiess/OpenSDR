<?php
// Nur Hauptfenster der Anwendung registrieren. Die Projektseite liest per GET.
declare(strict_types=1);

const OPENSDR_WINDOW_TIMEOUT = 150;

function windowEvent(string $body): array
{
    $event = json_decode($body, true);
    if (!is_array($event) || count($event) !== 3 ||
        !is_string($event['id'] ?? null) || !preg_match('/^[a-f0-9]{32}$/D', $event['id']) ||
        !in_array($event['action'] ?? null, ['start', 'live', 'end'], true) ||
        !is_int($event['seq'] ?? null) || $event['seq'] < 1) {
        throw new InvalidArgumentException();
    }
    return $event;
}

function windowCounts(string $dir, ?array $event, int $now): array
{
    // Separates Schloss, damit auch parallele IIS-Prozesse den Zaehler
    // beim atomaren Ersetzen der Datendatei nicht gegenseitig ueberschreiben.
    $path = $dir . '/usage.json';
    $lock = fopen($dir . '/usage.lock', 'c+');
    if (!$lock || !flock($lock, LOCK_EX)) {
        throw new RuntimeException();
    }
    $tmp = null;
    try {
        clearstatcache(true, $path);
        $data = is_file($path) ? json_decode((string)file_get_contents($path), true) : ['total' => 0, 'windows' => []];
        if (!is_int($data['total'] ?? null) || !is_array($data['windows'] ?? null)) {
            throw new RuntimeException();
        }
        $windows = &$data['windows'];
        $changed = false;
        foreach ($windows as $id => $entry) {
            if ($entry['time'] <= $now - OPENSDR_WINDOW_TIMEOUT) {
                unset($windows[$id]);
                $changed = true;
            }
        }
        if ($event !== null) {
            $id = $event['id'];
            $entry = $windows[$id] ?? ['seq' => 0, 'counted' => false];
            // Ein verspaeteter Start darf ein bereits geschlossenes Fenster
            // nicht wieder oeffnen. Wiederholungen zaehlen nur einmal.
            if ($event['action'] === 'start' && !$entry['counted']) {
                $data['total']++;
                $entry['counted'] = true;
            }
            if ($event['seq'] > $entry['seq']) {
                $entry['seq'] = $event['seq'];
                $entry['time'] = $now;
                $entry['active'] = $event['action'] !== 'end';
            }
            $windows[$id] = $entry;
            $changed = true;
        }
        if ($changed) {
            $json = json_encode($data);
            $tmp = tempnam($dir, 'osd');
            if ($json === false || !$tmp || file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $path)) {
                throw new RuntimeException();
            }
            $tmp = null;
        }
        $active = 0;
        foreach ($windows as $entry) {
            if ($entry['active']) $active++;
        }
        return ['active' => $active, 'total' => $data['total']];
    } finally {
        if ($tmp && is_file($tmp)) unlink($tmp);
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

if (PHP_SAPI === 'cli') return;
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
try {
    $method = $_SERVER['REQUEST_METHOD'];
    $event = null;
    if ($method === 'POST') {
        if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin' ||
            ($_SERVER['CONTENT_TYPE'] ?? '') !== 'application/json' ||
            (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 160) {
            http_response_code(403);
            return;
        }
        $event = windowEvent((string)file_get_contents('php://input', false, null, 0, 161));
    } elseif ($method !== 'GET') {
        header('Allow: GET, POST');
        http_response_code(405);
        return;
    }
    echo json_encode(windowCounts(__DIR__ . '/App_Data', $event, time()));
} catch (InvalidArgumentException $error) {
    http_response_code(400);
} catch (Throwable $error) {
    http_response_code(503);
}
