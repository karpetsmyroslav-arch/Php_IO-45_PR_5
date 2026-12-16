<?php
declare(strict_types=1);

/**
 * POST api_water.php — позначає полив рослини сьогоднішньою датою.
 * Тіло: JSON {"id": 5} або форма id=5.
 * Відповідь: 200 + JSON оновленого запису; 404, якщо рослини немає.
 */
require_once __DIR__ . '/json_helpers.php';

require_method('POST');
$data = request_data();

$id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
if ($id === false || $id < 1) {
    send_error('Некоректний id рослини', 422);
}

$pdo = get_pdo();

try {
    $stmt = $pdo->prepare('UPDATE plants SET last_watered_at = CURDATE() WHERE id = :id');
    $stmt->execute([':id' => $id]);

    $stmt = $pdo->prepare('SELECT ' . PLANT_COLUMNS . ' FROM plants WHERE id = :id');
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch();
} catch (PDOException $e) {
    send_error('Не вдалося оновити запис', 500);
}

if (!$row) {
    send_error('Рослину не знайдено', 404);
}

send_json(format_plant($row));
