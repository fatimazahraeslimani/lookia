--liquibase formatted sql

-- Table « migrations » de Laravel, remplie avec les migrations déjà couvertes par le changelog 001.
-- Ainsi, « php artisan migrate » ne tente pas de recréer des tables que Liquibase a déjà créées.

--changeset lookia:100-create-laravel-migrations-table
CREATE TABLE `migrations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--rollback DROP TABLE `migrations`;

--changeset lookia:101-register-laravel-migrations
INSERT INTO `migrations` (`migration`, `batch`) VALUES
('2026_01_01_000000_create_framework_tables', 1),
('2026_01_01_000100_create_business_tables', 1),
('2026_11_05_000000_upgrade_ai_tryon_and_social', 1),
('2026_11_06_000000_create_instagram_studio', 1),
('2026_11_07_000000_add_original_and_stage_to_generated_images', 1),
('2026_11_08_000000_till_and_payments', 1),
('2026_11_08_000100_backfill_sale_payments', 1),
('2026_11_09_000000_social_studio_v2', 1);
--rollback DELETE FROM `migrations` WHERE `migration` IN ('2026_01_01_000000_create_framework_tables', '2026_01_01_000100_create_business_tables', '2026_11_05_000000_upgrade_ai_tryon_and_social', '2026_11_06_000000_create_instagram_studio', '2026_11_07_000000_add_original_and_stage_to_generated_images', '2026_11_08_000000_till_and_payments', '2026_11_08_000100_backfill_sale_payments', '2026_11_09_000000_social_studio_v2');
