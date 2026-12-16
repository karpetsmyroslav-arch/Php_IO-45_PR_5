<?php
declare(strict_types=1);

/**
 * Підключення до БД (з практикуму №4).
 * На відміну від lab_4, тут немає die() з HTML-текстом: ендпоінти самі
 * перехоплюють PDOException і повертають помилку у форматі JSON.
 */
$dsn = 'mysql:host=localhost;dbname=practicum4;charset=utf8mb4';
$user = 'root';
$password = '';

return new PDO($dsn, $user, $password, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
