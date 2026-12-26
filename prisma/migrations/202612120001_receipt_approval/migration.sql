CREATE TABLE `Notification` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `orderId` CHAR(36) NOT NULL,
    `type` VARCHAR(40) NOT NULL DEFAULT 'ORDER_CONFIRMED',
    `message` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `Notification_orderId_type_key` (`orderId`, `type`),
    INDEX `Notification_userId_createdAt_idx` (`userId`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `Notification_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `Notification_valid_type` CHECK (`type` = 'ORDER_CONFIRMED')
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Prisma does not represent this functional index. Keep it in migration history.
CREATE UNIQUE INDEX `Payment_one_approved_per_order` ON `Payment`
    ((CASE WHEN `status` = 'APPROVED' THEN `orderId` ELSE NULL END));
