<?php
declare(strict_types=1);

/**
 * GET api_list.php                 → усі рослини (JSON-масив plants)
 * GET api_list.php?q=фікус         → жива фільтрація за назвою (LIKE)
 * GET api_list.php?needs_water=1   → лише ті, що потребують поливу
 */
require_once __DIR__ . '/json_helpers.php';

require_method('GET');
$pdo = get_pdo();

$q = trim((string)($_GET['q'] ?? ''));
$onlyNeedsWater = ($_GET['needs_water'] ?? '') === '1';

$where = [];
$params = [];

if ($q !== '') {
    // Екрануємо спецсимволи LIKE (зворотний слеш — типовий escape-символ MySQL),
    // щоб "%" і "_" у запиті користувача шукались буквально
    $where[] = 'name LIKE :q';
    $params[':q'] = '%' . addcslashes($q, '%_\\') . '%';
}
if ($onlyNeedsWater) {
    $where[] = 'DATE_ADD(last_watered_at, INTERVAL watering_interval_days DAY) <= CURDATE()';
}

$sql = 'SELECT ' . PLANT_COLUMNS . ' FROM plants';
if ($where) {
    $sql .= ' WHERE ' . implode(' AND ', $where);
}
$sql .= $onlyNeedsWater ? ' ORDER BY next_watering_at, id' : ' ORDER BY id';

try {
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $plants = array_map('format_plant', $stmt->fetchAll());
} catch (PDOException $e) {
    send_error('Помилка запиту до бази даних', 500);
}

send_json($plants);
