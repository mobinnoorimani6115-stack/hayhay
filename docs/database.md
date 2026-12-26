# دیتابیس MySQL

این راهنما نصب محلی، اتصال Prisma، migration، پشتیبان‌گیری و عیب‌یابی پروژهٔ نی پولیکا را توضیح می‌دهد. برای اجرای رابط سایت، [README](../README.md) را ببینید.

## وضعیت فعلی

| مورد                       | مقدار                                            |
| -------------------------- | ------------------------------------------------ |
| سرور همین سیستم            | MySQL Community Server `8.0.31`                  |
| سرور تعریف‌شده برای Docker | MySQL `8.4`                                      |
| provider در Prisma         | `mysql`                                          |
| ORM و آداپتور              | Prisma `7.10.1` و `@prisma/adapter-mariadb`      |
| میزبان و پورت محلی         | `127.0.0.1:3306`                                 |
| نام دیتابیس و کاربر برنامه | `naypolika`                                      |
| رمزها                      | تولید تصادفی؛ فقط در `.env` محلی                 |
| charset / collation        | `utf8mb4` / `utf8mb4_unicode_ci`                 |
| منطقهٔ زمانی                | UTC؛ مقدار `+00:00`                              |
| ساختار                     | ۲۴ مدل، یک جدول واسط رابطه و جدول تاریخچهٔ Prisma |
| migration فعال             | پنج مورد؛ همگی روی سیستم فعلی اجرا شده‌اند       |

نام آداپتور شامل MariaDB است، ولی سرور نصب‌شده MySQL است. اتصال واقعی با همین آداپتور آزمایش شده است. صفحات فروشگاه همچنان از فایل‌های نمونه استفاده می‌کنند؛ دو API خواندن کاتالوگ از MySQL موجودند. seed کاتالوگ و API تغییر دادهٔ فروشگاه وجود ندارند؛ ورود مدیر، Session و AdminLoginThrottle را در دیتابیس می‌نویسد. حساب مدیر با CLI خصوصی ساخته می‌شود؛ [راهنما](admin-auth.md).

## استفادهٔ روزمره روی همین سیستم

از ریشهٔ پروژه:

```powershell
npm.cmd run db:start
npm.cmd run db:status
```

خروجی معمول وضعیت: `8.0.31`، `3306`، `+00:00`. این فرمان‌ها نسخهٔ محلی ثبت‌شده توسط راه‌انداز Windows را مدیریت می‌کنند؛ برای Docker یا یک سرور خارجی نیستند.

```powershell
npm.cmd run db:studio
```

آدرس Studio را از خروجی ترمینال باز کنید. Studio مستقیماً دیتابیس را ویرایش می‌کند. ساخت رکورد در آن هنوز باعث نمایش محصول جدید در کاتالوگ سایت نمی‌شود.

برای توقف با حفظ داده‌ها:

```powershell
npm.cmd run db:stop
```

بستن سایت یا ترمینال، MySQL را متوقف نمی‌کند. در ۲۸ نوامبر ۲۰۲۶ طبق درخواست مالک، وظیفهٔ `NayPolika MySQL` در Task Scheduler برای ورود همین کاربر تنظیم شد. سرور اکنون روشن می‌ماند و بعد از ورود مجدد به Windows خودکار اجرا می‌شود؛ این تنظیم هنگام ورود کاربر عمل می‌کند، نه پیش از ورود. سرویس سراسری Windows نصب نشده است.

وظیفه مستقیماً `mysqld.exe` نصب‌شده را با `my.ini` موجود اجرا می‌کند؛ رمز داخل تنظیمات وظیفه نیست. محدودیت زمانی اجرا ندارد، با باتری هم متوقف نمی‌شود و برای خروج غیرمنتظره تا سه بار با فاصلهٔ یک دقیقه تلاش مجدد تعریف شده است. اجرای واقعی پس از reboot در این مرحله آزمایش نشده؛ ثبت وظیفه و تنظیمات آن و اتصال فعلی تأیید شده‌اند. برای جابه‌جایی نسخه یا مسیر نصب، action همین وظیفه نیز باید هماهنگ شود.

برای مشاهده یا غیرفعال‌کردن اجرای خودکار همین سیستم در Task Scheduler، وظیفهٔ `NayPolika MySQL` را پیدا کنید. غیرفعال‌کردن وظیفه به‌تنهایی سرور در حال اجرا را خاموش نمی‌کند؛ `db:stop` توقف عمدی آن را انجام می‌دهد. راه‌انداز `db:setup` این وظیفه را روی سیستم جدید خودکار ایجاد نمی‌کند. تست‌ها و بررسی‌های بعدی طبق ترجیح مالک، دیتابیس را روشن باقی می‌گذارند.

## فایل‌های محلی و رمزها

| مسیر                                               | محتوا                                  |
| -------------------------------------------------- | -------------------------------------- |
| `E:\codex\.env`                                    | آدرس اتصال و رمزهای واقعی؛ خارج از گیت |
| `%LOCALAPPDATA%\NayPolika\mysql\installation.json` | نسخه و مسیر نصب ثبت‌شده                |
| `%LOCALAPPDATA%\NayPolika\mysql\my.ini`            | تنظیمات سرور، پورت و UTC               |
| `%LOCALAPPDATA%\NayPolika\mysql\data`              | فایل‌های دیتابیس                       |
| `%LOCALAPPDATA%\NayPolika\mysql\mysql-error.log`   | گزارش خطاهای سرور                      |

در سیستم فعلی، فایل‌های سرور از MSI آفلاین موجود در Downloads استخراج شده‌اند. امضای دیجیتال Oracle برای بسته و `mysqld.exe` بررسی شد. راه‌انداز مسیر آن را از `installation.json` می‌خواند؛ فایل‌های نصب و داده‌ها در مخزن نیستند.

برای اجرای ابزارهای خط فرمان روی همین سیستم، مسیر باینری را بدون ثابت‌کردن نسخه پیدا کنید:

```powershell
$mysqlLocalRoot = Join-Path $env:LOCALAPPDATA 'NayPolika\mysql'
$mysqlInstall = Get-Content (Join-Path $mysqlLocalRoot 'installation.json') -Raw | ConvertFrom-Json
$mysqlBin = Join-Path (Join-Path $mysqlLocalRoot $mysqlInstall.directory) 'bin'
```

`installation.json` برای نصب محلی فعلی وجود دارد؛ مسیر پیش‌فرض نصب ZIP تازه `mysql-8.4.13.1-winx64\bin` زیر همان ریشه است.

## تنظیمات محیطی

قالب عمومی در [.env.example](../.env.example) است. مقادیر زیر نام متغیرها هستند؛ رمز واقعی نباید در مستندات نوشته شود.

| متغیر                                        | کاربرد                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`                               | اتصال Prisma CLI و برنامه؛ قالب `mysql://USER:PASSWORD@HOST:3306/DATABASE` |
| `MYSQL_USER`                                 | کاربر محدود برنامه در راه‌انداز و Docker                                   |
| `MYSQL_PASSWORD`                             | رمز آن کاربر؛ باید با رمز URL هماهنگ باشد                                  |
| `MYSQL_DATABASE`                             | نام دیتابیس؛ مقدار محلی فعلی `naypolika`                                   |
| `MYSQL_ROOT_PASSWORD`                        | رمز مدیر MySQL؛ در راه‌انداز برای توقف سرور هم استفاده می‌شود              |
| `APP_URL`                                    | آدرس رزروشدهٔ برنامه؛ پیش‌فرض نمونه `http://localhost:3000`                 |
| `SESSION_SECRET`                             | رزروشده؛ نشست فعلی opaque و دیتابیسی است و از این مقدار استفاده نمی‌کند    |
| `SMS_PROVIDER`، `SMS_API_KEY`                | رزروشده برای پیامک؛ provider فعلی `disabled` است                           |
| `ADMIN_MOBILE`                               | رزروشده؛ حساب مدیر سایت ایجاد نمی‌کند                                      |
| `PAYMENT_CARD_NUMBER`، `PAYMENT_CARD_HOLDER` | رزروشده برای فاز پرداخت؛ اکنون خالی‌اند                                    |

کاراکترهای خاص رمز در `DATABASE_URL` باید URL-encoded باشند. راه‌انداز محلی رمزهای hex تصادفی می‌سازد. فایل `.env` موجود را با `.env.example` جایگزین نکنید؛ این کار می‌تواند دسترسی به دیتابیس را از بین ببرد. تغییر رمز در فایل `.env` به‌تنهایی رمز حساب داخل MySQL را تغییر نمی‌دهد.

[prisma.config.ts](../prisma.config.ts) برای تولید و اعتبارسنجی بدون دیتابیس، URL پیش‌فرض بدون اعتبارنامه دارد؛ عملیات واقعی به تنظیم درست `.env` نیاز دارند. `getDb()` در [db.ts](../src/server/db.ts) بدون `DATABASE_URL` خطا می‌دهد. [mysql-config.ts](../src/server/mysql-config.ts) منطقهٔ زمانی اتصال را UTC و اندازهٔ پیش‌فرض pool را ۵ تعیین می‌کند. مهلت پیش‌فرض دریافت اتصال `acquireTimeout=5000` و مقداردهی اولیهٔ pool برابر `initializationTimeout=1000` میلی‌ثانیه است؛ مقادیر صریح این دو گزینه در URL حفظ می‌شوند. این مهلت‌ها محدودیت اجرای query یا تراکنش نیستند. خطاهای شناخته‌شدهٔ قطع اتصال در API با پیام امن و کد `SERVICE_UNAVAILABLE` و وضعیت 503 پاسخ داده می‌شوند.

دستور `npm.cmd run dev` با `predev` نصب مدیریت‌شدهٔ محلی این Windows را پیش از شروع Next.js روشن و آماده‌بودن آن را بررسی می‌کند. این مرحله نصب جدید انجام نمی‌دهد و به MySQL راه دور یا نصب مدیریت‌نشده دست نمی‌زند. خروج از Next.js دیتابیس را خاموش نمی‌کند.

## نصب جدید روی Windows

پس از نصب بسته‌های پروژه، یکی از روش‌های این بخش یا Docker را انتخاب کنید. دو سرور نمی‌توانند هم‌زمان پورت 3306 را اشغال کنند.

```powershell
npm.cmd run db:setup
```

راه‌انداز از نصب محلی ثبت‌شده استفاده می‌کند. در نصب تازه، ZIP رسمی نسخهٔ ثابت `8.4.13.1` را دریافت و MD5 آن را با مقدار ثبت‌شده مقایسه می‌کند؛ سرور را با دسترسی فقط از loopback تنظیم می‌کند، رمزهای جداگانه می‌سازد و migrationها را اجرا می‌کند. کاربر برنامه فقط به `naypolika.*` دسترسی دارد.

اگر دانلود خطای ۴۰۳ داد، ZIP همان نسخه را از [صفحهٔ رسمی MySQL](https://dev.mysql.com/downloads/mysql/8.4.html) دریافت و مسیر واقعی را وارد کنید:

```powershell
npm.cmd run db:setup -- --archive "C:\Users\YOUR_USER\Downloads\mysql-8.4.13.1-winx64.zip"
```

پارامتر `--archive` برای ZIP مشخص‌شده است؛ MSI، RAR و ZIP نسخهٔ دیگر را قبول نمی‌کند. نصب آفلاین 8.0.31 این سیستم قبلاً جداگانه استخراج و ثبت شده است. راه‌انداز فایل `.env` موجود را بازنویسی نمی‌کند و دیتابیس قبلی را reset نمی‌کند. در شکست نصب، فایل‌های موجود را برای شروع دوباره حذف نکنید؛ ابتدا وضعیت، تنظیمات و لاگ را بررسی کنید.

نسخهٔ نصب‌شدهٔ فعلی قدیمی است؛ ارتقا برای محیط دارای داده باید جداگانه، با پشتیبان و بررسی سازگاری انجام شود. تغییر مقدار نسخه در اسکریپت، عملیات ارتقای دیتابیس محسوب نمی‌شود.

## روش جایگزین: Docker

این مسیر برای سیستمی است که Docker Desktop با Linux containers دارد. روی سیستم فعلی، پیش از استفادهٔ هم‌زمان از پورت 3306، MySQL مستقل را با `db:stop` متوقف کنید.

اگر `.env` ندارید، آن را بسازید؛ شرط زیر از جایگزینی فایل موجود جلوگیری می‌کند:

```powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

قالب‌ها را با رمزهای واقعی و جداگانه جایگزین کنید. نام کاربر، رمز و دیتابیس باید با `DATABASE_URL` هماهنگ باشند.

```powershell
docker compose up -d
docker compose ps
npm.cmd run db:generate
npm.cmd run db:migrate
```

[compose.yaml](../compose.yaml) تصویر `mysql:8.4`، charset فارسی، UTC، healthcheck و volume به نام `mysql_data` تعریف می‌کند. حجم MySQL مستقل و volume Docker دو مجموعهٔ دادهٔ جدا هستند؛ تغییر روش اجرا، داده‌ها را منتقل نمی‌کند. `docker compose down` داده‌ها را نگه می‌دارد؛ حذف volume عملیاتی جداگانه است. متغیرهای آغازین تصویر، رمز دیتابیسِ از قبل ساخته‌شده در volume را با ویرایش `.env` عوض نمی‌کنند.

مسیر سفارش، جدول `IdempotencyRecord`، نسخهٔ پیشنهاد، مهلت رزرو ۲۴ساعته و `isTest` در migration چهارم `202612050001_checkout` اضافه شده‌اند. محصولات نمونه با انتخاب مالک وارد MySQL شده‌اند؛ واردکنندهٔ صریح قیمت و موجودی موجود را بازنویسی نمی‌کند. [عملیات checkout](checkout.md).

## مدل داده و migration

مرجع مدل‌ها [schema.prisma](../prisma/schema.prisma) است.

| حوزه             | مدل‌ها                                                                   |
| ---------------- | ------------------------------------------------------------------------ |
| کاربر و هویت     | User، Session، AdminLoginThrottle، OtpChallenge، Address                 |
| کاتالوگ و موجودی | Category، Product، ProductVariant، Inventory، InventoryReservation       |
| سبد و سفارش      | Cart، CartItem، Order، OrderItem                                         |
| پرداخت و ارسال   | Payment، Shipment                                                        |
| محتوا و پشتیبانی | DiscountCampaign، Review، SupportTicket، TicketMessage، Banner، AuditLog |

شناسه‌ها `CHAR(36)` و زمان‌ها `DATETIME(3)` با قرارداد UTC هستند. مبالغ `BigInt` و برحسب تومان‌اند؛ قطر و ضخامت `Decimal` هستند. تصاویر محصول آرایهٔ JSON از رشته‌ها و متن‌های بلند `TEXT` هستند. collation فعلی در یکتایی متن‌ها نسبت به بزرگی و کوچکی حروف حساس نیست. هنگام ساخت API آینده، BigInt باید با قرارداد صریح به رشته تبدیل شود.

| migration فعال                      | کار                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `202611250001_mysql_initial`        | جدول‌ها، enumها، رابطه‌ها و indexهای معمول                                           |
| `202611250002_constraints`          | یکتایی مدیر و آدرس پیش‌فرض، محدودیت‌های موجودی، مبلغ، رسید، نظر، تخفیف، OTP و تصاویر |
| `202611280001_admin_login_throttle` | شمارندهٔ پایدار تلاش ورود مدیر، انقضا و CHECK غیرمنفی                                 |
| `202612050001_checkout`             | رزرو، نسخهٔ حمل، برچسب آزمایشی و تکرارپذیری سفارش                                     |
| `202612120001_receipt_approval`     | اعلان خصوصی حساب و یکتایی پرداخت تأییدشدهٔ هر سفارش                                   |

برای بررسی و اعمال migrationهای موجود:

```powershell
npm.cmd run db:validate
npm.cmd run db:generate
node node_modules/prisma/build/index.js migrate status
npm.cmd run db:migrate
```

`db:migrate` migrationهای موجود را اعمال می‌کند؛ داده‌های PostgreSQL را تبدیل و کاتالوگ نمونه را وارد نمی‌کند. indexهای تابعی و CHECKها در SQL دستی‌اند و در schema کامل نمایش داده نمی‌شوند؛ `db push` جایگزین این migrationها نیست. migration اجراشده را ویرایش نکنید؛ تغییر بعدی باید migration جدید داشته باشد.

`db:dev` برای ساخت migration توسعه به shadow database نیاز دارد. حساب محلی فعلی فقط مجوز دیتابیس اصلی را دارد و shadow database در تنظیمات تعریف نشده است؛ پیش از استفاده، دیتابیس سایهٔ جدا و مجوز آن را تنظیم کنید. نام یا URL سایه نباید با دیتابیس اصلی یکی باشد. مرجع: [راهنمای shadow database در Prisma 7](https://www.prisma.io/docs/orm/v7/prisma-migrate/understanding-prisma-migrate/shadow-database).

migrationهای PostgreSQL در [بایگانی](../prisma/postgresql-migrations/README.md) هستند و اجرا نمی‌شوند. فایل SQL PostgreSQL مستقیماً روی MySQL قابل‌اجرا نیست. انتقال رکوردهای قدیمی، اگر وجود داشته باشند، به نگاشت انواع، بررسی یکتایی، حفظ شناسه‌ها و تطبیق تعداد رکوردها نیاز دارد.

## پشتیبان‌گیری و بازیابی

گیت پشتیبان داده‌ها نیست. نمونهٔ زیر برای ابزارهای نصب محلی فعلی است؛ ابتدا `$mysqlBin` را طبق بخش مسیرها تعیین کنید. فرمان رمز را تعاملی می‌پرسد؛ از رمز برنامه در `.env` استفاده کنید و آن را داخل دستور ننویسید.

```powershell
$backupDirectory = 'E:\nay-polika-backups'
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
$backupFile = Join-Path $backupDirectory ("naypolika-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.sql')
& "$mysqlBin\mysqldump.exe" --host=127.0.0.1 --port=3306 --user=naypolika --password --single-transaction --no-tablespaces --set-gtid-purged=OFF --result-file="$backupFile" naypolika
if ($LASTEXITCODE -ne 0) { throw 'Backup failed; inspect the error before using this file.' }
```

از `--result-file` استفاده شده تا خروجی SQL با redirect معمول Windows PowerShell به UTF-16 تبدیل نشود. هنگام dump ساختار جدول‌ها را تغییر ندهید. مرجع: [mysqldump در MySQL](https://dev.mysql.com/doc/refman/8.0/en/mysqldump.html).

برای آزمایش بازیابی، با ابزار MySQL و حساب دارای مجوز، **دیتابیس خالی دیگری** بسازید، dump را در همان دیتابیس وارد کنید و جدول‌ها، migrationها، محدودیت‌ها و تعداد رکوردها را بررسی کنید. تا تأیید بازیابی، دیتابیس اصلی را جایگزین نکنید. فقط وجود فایل SQL، موفقیت بازیابی را ثابت نمی‌کند. این راهنمای عملیاتی است؛ پشتیبان‌گیری و بازیابی در ویرایش مستندات اجرا نشده‌اند.

فایل `.env` را جداگانه و خصوصی نگه دارید؛ dump حساب‌های سرور MySQL و رمزهای آن‌ها را همراه خود ندارد. پوشهٔ `data` یک سرور روشن را به عنوان پشتیبان سازگار کپی نکنید.

## عیب‌یابی اتصال و نصب

| خطا یا نشانه                       | بررسی                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------- |
| `Can't connect` یا `ECONNREFUSED`  | اجرای `db:start`، وضعیت سرور و پورت 3306                               |
| `Access denied`                    | هماهنگی رمز URL و حساب MySQL؛ تغییر فایل، رمز حساب را تغییر نمی‌دهد    |
| URL با `postgresql://`             | پروژه اکنون `mysql://` نیاز دارد                                       |
| `The existing .env does not match` | راه‌انداز محلی فقط `127.0.0.1:3306/naypolika` را مدیریت می‌کند         |
| `An existing .env was found`       | راه‌انداز برای حفظ فایل موجود متوقف شده؛ فایل را حذف یا بازنویسی نکنید |
| `checksum does not match`          | نسخه، کامل‌بودن دانلود و ZIP مورد انتظار را بررسی کنید                 |
| `MySQL is not ready`               | `mysql-error.log`، مسیر باینری و اشغال پورت را بررسی کنید              |
| شکست `db:setup` در مرحلهٔ migration | `npm.cmd run db:migrate` را مستقیم اجرا و خطای Prisma را بررسی کنید    |
| خطای shadow database در `db:dev`   | مجوز و URL دیتابیس سایهٔ جدا تنظیم نشده‌اند                             |
| `mysqldump` در PATH نیست           | از مسیر کامل `$mysqlBin` استفاده کنید                                  |

در پایان کار با داده‌های واقعی، [تست‌های دیتابیس](development.md) و [گزارش بررسی‌ها](verification.md) را به‌روز نگه دارید.
