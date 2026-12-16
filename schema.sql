-- Практична №5 використовує ту саму БД і таблицю, що й практична №4.
-- Якщо БД practicum4 уже створена в lab_4, виконувати цей файл не обов'язково.
CREATE DATABASE IF NOT EXISTS practicum4 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE practicum4;

CREATE TABLE IF NOT EXISTS plants (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    watering_interval_days INT NOT NULL,
    last_watered_at DATE NOT NULL
);

-- Тестові дані з датами відносно сьогодні: частина рослин одразу «потребує поливу»
INSERT INTO plants (name, watering_interval_days, last_watered_at) VALUES
('Монстера делікатесна', 7,  CURDATE() - INTERVAL 9 DAY),
('Фікус Бенджаміна',     5,  CURDATE() - INTERVAL 5 DAY),
('Сансев''єрія',         21, CURDATE() - INTERVAL 3 DAY),
('Спатифілум',           3,  CURDATE() - INTERVAL 1 DAY),
('Алое вера',            14, CURDATE() - INTERVAL 20 DAY);
