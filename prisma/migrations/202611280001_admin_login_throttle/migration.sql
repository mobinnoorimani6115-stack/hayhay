CREATE TABLE `AdminLoginThrottle` (
  `key` VARCHAR(128) NOT NULL,
  `count` INTEGER NOT NULL DEFAULT 0,
  `expiresAt` DATETIME(3) NOT NULL,
  INDEX `AdminLoginThrottle_expiresAt_idx` (`expiresAt`),
  PRIMARY KEY (`key`),
  CONSTRAINT `AdminLoginThrottle_nonnegative` CHECK (`count` >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
