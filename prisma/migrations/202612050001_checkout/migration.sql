ALTER TABLE `Product` ADD COLUMN `isTest` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `Order`
  ADD COLUMN `quoteVersion` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `reservationExpiresAt` DATETIME(3) NULL,
  ADD COLUMN `isTest` BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT `Order_quote_version_nonnegative` CHECK (`quoteVersion` >= 0);
CREATE INDEX `Order_status_reservationExpiresAt_idx` ON `Order` (`status`, `reservationExpiresAt`);
CREATE TABLE `IdempotencyRecord` (
  `actorId` CHAR(36) NOT NULL,
  `operation` VARCHAR(40) NOT NULL,
  `key` VARCHAR(64) NOT NULL,
  `payloadHash` CHAR(64) NOT NULL,
  `orderId` CHAR(36) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`actorId`, `operation`, `key`),
  INDEX `IdempotencyRecord_orderId_idx` (`orderId`),
  CONSTRAINT `IdempotencyRecord_actor_fk` FOREIGN KEY (`actorId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `IdempotencyRecord_order_fk` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `AuditLog` MODIFY `actorId` CHAR(36) NULL;
