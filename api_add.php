<?php
declare(strict_types=1);

/**
 * POST api_add.php — додає рослину.
 * Тіло: JSON {"name", "watering_interval_days", "last_watered_at"} або форма.
 * Успіх: 201 + JSON доданого запису. Помилки валідації: 422.
 */
require_once __DIR__ . '/json_helpers.php';

require_method('POST');
$data = request_data();

$name = trim((string)($data['name'] ?? ''));
$interval = filter_var($data['watering_interval_days'] ?? null, FILTER_VALIDATE_INT);
$lastWatered = (string)($data['last_watered_at'] ?? '');

$errors = [];
if ($name === '') {
    $errors['name'] = 'Вкажіть назву рослини';
} elseif (mb_strlen($name) > 100) {
    $errors['name'] = 'Назва не довша за 100 символів';
}
if ($interval === false || $interval < 1 || $interval > 365) {
    $errors['watering_interval_days'] = 'Інтервал — ціле число від 1 до 365';
}
$date = DateTimeImmutable::createFromFormat('!Y-m-d', $lastWatered);
if (!$date || $date->format('Y-m-d') !== $lastWatered) {
    $errors['last_watered_at'] = 'Дата у форматі РРРР-ММ-ДД';
} elseif ($date > new DateTimeImmutable('today')) {
    $errors['last_watered_at'] = 'Дата поливу не може бути в майбутньому';
}

if ($errors) {
    send_error('Перевірте введені дані', 422, $errors);
}

$pdo = get_pdo();

try {
    $stmt = $pdo->prepare(
        'INSERT INTO plants (name, watering_interval_days, last_watered_at)
         VALUES (:name, :interval, :last_watered)'
    );
    $stmt->execute([
        ':name' => $name,
        ':interval' => $interval,
        ':last_watered' => $lastWatered,
    ]);

    // Повертаємо запис так, як його бачить БД (з обчисленими полями)
    $stmt = $pdo->prepare('SELECT ' . PLANT_COLUMNS . ' FROM plants WHERE id = :id');
    $stmt->execute([':id' => (int)$pdo->lastInsertId()]);
    $plant = format_plant($stmt->fetch());
} catch (PDOException $e) {
    send_error('Не вдалося зберегти запис', 500);
}

send_json($plant, 201);
