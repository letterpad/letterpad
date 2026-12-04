-- AlterTable
ALTER TABLE `Author` ADD COLUMN `email_verified_at` DATETIME(3) NULL,
    ADD COLUMN `image` VARCHAR(191) NULL,
    MODIFY `name` VARCHAR(191) NULL,
    MODIFY `username` VARCHAR(191) NULL,
    MODIFY `password` VARCHAR(191) NULL,
    MODIFY `bio` TEXT NULL,
    MODIFY `occupation` VARCHAR(100) NULL,
    MODIFY `company_name` VARCHAR(100) NULL,
    MODIFY `avatar` VARCHAR(300) NULL,
    MODIFY `role_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `Post` ADD COLUMN `publication_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Setting` ADD COLUMN `publication_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Subscriber` ADD COLUMN `publication_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Upload` ADD COLUMN `publication_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Domain` ADD COLUMN `publication_id` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `Publication` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `owner_id` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Publication_slug_key`(`slug`),
    UNIQUE INDEX `Publication_owner_id_key`(`owner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PublicationMember` (
    `publication_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PublicationMember_author_id_idx`(`author_id`),
    PRIMARY KEY (`publication_id`, `author_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PublicationInvite` (
    `id` VARCHAR(191) NOT NULL,
    `publication_id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `acceptedAt` DATETIME(3) NULL,

    UNIQUE INDEX `PublicationInvite_token_hash_key`(`token_hash`),
    INDEX `PublicationInvite_publication_id_email_idx`(`publication_id`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Post_publication_id_status_slug_idx` ON `Post`(`publication_id`, `status`, `slug`);

-- CreateIndex
CREATE UNIQUE INDEX `Setting_publication_id_key` ON `Setting`(`publication_id`);

-- CreateIndex
CREATE INDEX `Subscriber_publication_id_idx` ON `Subscriber`(`publication_id`);

-- CreateIndex
CREATE UNIQUE INDEX `Subscriber_email_publication_id_key` ON `Subscriber`(`email`, `publication_id`);

-- CreateIndex
CREATE INDEX `Upload_publication_id_idx` ON `Upload`(`publication_id`);

-- CreateIndex
CREATE UNIQUE INDEX `Domain_publication_id_key` ON `Domain`(`publication_id`);

-- Copy the accounts present at migration time. New accounts opt in to publishing.
INSERT INTO `Publication` (`id`, `name`, `slug`, `owner_id`)
SELECT a.`id`,
       COALESCE(NULLIF(TRIM(s.`site_title`), ''), NULLIF(TRIM(a.`name`), ''), NULLIF(a.`username`, ''), 'Letterpad'),
       COALESCE(NULLIF(a.`username`, ''), CONCAT('legacy-', a.`id`)),
       a.`id`
FROM `Author` a
LEFT JOIN `Setting` s ON s.`author_id` = a.`id`;

INSERT INTO `PublicationMember` (`publication_id`, `author_id`, `role`)
SELECT `id`, `owner_id`, 'owner' FROM `Publication`;

UPDATE `Post` r JOIN `Publication` p ON p.`owner_id` = r.`author_id`
SET r.`publication_id` = p.`id` WHERE r.`publication_id` IS NULL;

UPDATE `Setting` r JOIN `Publication` p ON p.`owner_id` = r.`author_id`
SET r.`publication_id` = p.`id` WHERE r.`publication_id` IS NULL;

UPDATE `Domain` r JOIN `Publication` p ON p.`owner_id` = r.`author_id`
SET r.`publication_id` = p.`id` WHERE r.`publication_id` IS NULL;

UPDATE `Subscriber` r JOIN `Publication` p ON p.`owner_id` = r.`author_id`
SET r.`publication_id` = p.`id` WHERE r.`publication_id` IS NULL;

UPDATE `Upload` r JOIN `Publication` p ON p.`owner_id` = r.`author_id`
SET r.`publication_id` = p.`id` WHERE r.`publication_id` IS NULL;
