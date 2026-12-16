<?php
declare(strict_types=1);

/** Надсилає JSON-відповідь із заданим HTTP-кодом і завершує скрипт. */
function send_json(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Відповідь-помилка: {"error": "...", "details": {...}} */
function send_error(string $message, int $status, array $details = []): never
{
    $body = ['error' => $message];
    if ($details) {
        $body['details'] = $details;
    }
    send_json($body, $status);
}

/** Дозволяє лише вказаний HTTP-метод, інакше 405. */
function require_method(string $method): void
{
    if ($_SERVER['REQUEST_METHOD'] !== $method) {
        header('Allow: ' . $method);
        send_error("Метод не дозволено, використовуйте $method", 405);
    }
}

/** Дані запиту: JSON-тіло (php://input) або звичайна форма ($_POST). */
function request_data(): array
{
    $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
    if (str_contains($contentType, 'application/json')) {
        $data = json_decode(file_get_contents('php://input'), true);
        if (!is_array($data)) {
            send_error('Некоректне JSON-тіло запиту', 400);
        }
        return $data;
    }
    return $_POST;
}

/** Підключення до БД; при збої — JSON-помилка 500 замість HTML. */
function get_pdo(): PDO
{
    try {
        return require __DIR__ . '/db.php';
    } catch (PDOException $e) {
        send_error('Не вдалося підключитися до бази даних', 500);
    }
}

/**
 * Приводить рядок з БД до типів JSON (PDO віддає числа рядками)
 * і додає обчислені поля next_watering_at та needs_water.
 */
function format_plant(array $row): array
{
    return [
        'id' => (int)$row['id'],
        'name' => $row['name'],
        'watering_interval_days' => (int)$row['watering_interval_days'],
        'last_watered_at' => $row['last_watered_at'],
        'next_watering_at' => $row['next_watering_at'],
        'needs_water' => (bool)$row['needs_water'],
    ];
}

/** Спільна частина SELECT з обчисленими полями (дата за годинником MySQL). */
const PLANT_COLUMNS = "id, name, watering_interval_days, last_watered_at,
    DATE_ADD(last_watered_at, INTERVAL watering_interval_days DAY) AS next_watering_at,
    DATE_ADD(last_watered_at, INTERVAL watering_interval_days DAY) <= CURDATE() AS needs_water";
