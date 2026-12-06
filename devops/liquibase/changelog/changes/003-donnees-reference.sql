--liquibase formatted sql

-- Données de référence indispensables au fonctionnement (identiques à DatabaseSeeder).
-- Le compte administrateur n'est pas créé ici : son mot de passe doit être haché par Laravel
-- (« php artisan db:seed --force », lancé au démarrage du conteneur backend).

--changeset lookia:200-roles
INSERT INTO `roles` (`id`, `code`, `label`) VALUES
(1, 'admin', 'Administrateur'),
(2, 'merchant', 'Commerçant'),
(3, 'stock_manager', 'Gestionnaire de stock');
--rollback DELETE FROM `roles` WHERE `id` IN (1, 2, 3);

--changeset lookia:201-settings
INSERT INTO `settings` (`key`, `value`) VALUES
('platform_name', 'LOOKIA'),
('registrations_open', '1'),
('max_daily_generations', '50');
--rollback DELETE FROM `settings` WHERE `key` IN ('platform_name', 'registrations_open', 'max_daily_generations');
