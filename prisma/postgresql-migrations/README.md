# بایگانی PostgreSQL

این migrationها متعلق به طرح اولیهٔ PostgreSQL هستند و Prisma آن‌ها را اجرا نمی‌کند. migrationهای فعال MySQL در [migrations](../migrations/) قرار دارند و مسیر آن‌ها در [تنظیمات Prisma](../../prisma.config.ts) ثبت شده است.

بایگانی برای حفظ تاریخچه است. SQL آن را روی MySQL اجرا نکنید؛ انتقال رکوردهای PostgreSQL، اگر وجود داشته باشند، باید جداگانه انجام شود. جزئیات تبدیل و وضعیت فعلی در [راهنمای دیتابیس](../../docs/database.md) و [گزارش بررسی‌ها](../../docs/verification.md) ثبت شده است.
