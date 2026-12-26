# راهنمای توسعه و نگهداری

نقطهٔ شروع: [README](../README.md). دستورها را در ریشهٔ پروژه اجرا کنید؛ مسیر سیستم فعلی `E:\codex` است.

## نصب و اجرا

پیش‌نیازها: Node.js نسخهٔ `22.12.0` یا بالاتر، npm و Git. MySQL برای عملیات واقعی دیتابیس و Chrome برای تنظیمات فعلی آزمون مرورگر لازم‌اند.

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run dev
```

پس از دریافت تغییرات lockfile، نصب را با `npm.cmd ci` هماهنگ کنید. برای افزودن بسته، `npm.cmd install PACKAGE_NAME` بزنید و فایل‌های `package.json` و `package-lock.json` را با هم کامیت کنید.

آدرس معمول [localhost:3000](http://localhost:3000) است؛ آدرس دقیق را ترمینال مشخص می‌کند. تغییر کد معمولاً با Fast Refresh اعمال می‌شود. توقف با `Ctrl+C` است.

مرحلهٔ `predev` پیش از `dev` اجرا می‌شود: فقط نصب مدیریت‌شدهٔ MySQL محلی همین Windows در `127.0.0.1:3306/naypolika` را روشن و اتصال آن را بررسی می‌کند. نصب جدید، دیتابیس راه دور و سیستم‌عامل دیگر تغییری نمی‌کنند. MySQL بعد از بستن سایت روشن می‌ماند. `start` این مرحله را ندارد؛ برای production محلی ابتدا `npm.cmd run db:start` را اجرا کنید.

برای خروجی production محلی:

```powershell
npm.cmd run build
npm.cmd run start
```

پس از تغییر کد، برای مشاهده با `start` به build جدید نیاز است. این دستورها انتشار روی سرویس میزبانی انجام نمی‌دهند.

## تمام اسکریپت‌های پروژه

مرجع اصلی، بخش `scripts` در [package.json](../package.json) است. قالب اجرا `npm.cmd run SCRIPT` است؛ `npm.cmd test` نیز معتبر است.

| اسکریپت               | عملکرد و پیش‌نیاز                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `dev`                 | سرور توسعهٔ Next.js                                                                            |
| `build`               | تولید Prisma Client و build سایت                                                              |
| `start`               | سرور production؛ نیازمند build                                                                |
| `lint`                | ESLint؛ هشدار هم باعث شکست بررسی می‌شود                                                       |
| `typecheck`           | تولید Client و نوع مسیرها، سپس TypeScript                                                     |
| `check:architecture`  | کنترل مرز ماژول‌ها، لایه‌ها، وابستگی غیرمستقیم client/server و چرخه‌های runtime               |
| `format`              | فرمت فایل‌ها با Prettier؛ فایل‌ها را تغییر می‌دهد                                             |
| `format:check`        | بررسی فرمت بدون تغییر فایل                                                                    |
| `test`                | ۳۸ آزمون مستقل برای قواعد، ورودی‌ها، معماری و هویت                                            |
| `test:db`             | ۱۴ آزمون MySQL؛ نیازمند `.env` و migrationهای فعلی                                            |
| `test:e2e`            | ۱۳ آزمون مرورگر؛ Chrome، build و پورت آزاد 3100؛ ورود واقعی نیازمند حساب خصوصی محلی است       |
| `catalog:import-demo` | واردکردن صریح کاتالوگ آزمایشی بدون بازنویسی رکورد موجود                                       |
| `receipts:cleanup`    | پاک‌سازی فایل یتیم قدیمی فقط با سایت خاموش و `--offline`؛ [راهنما](receipts.md)               |
| `orders:expire`       | آزادسازی اتمیک رزروهای منقضی؛ برای زمان‌بندی محلی یا محیط مقصد                                |
| `measure:performance` | اندازه‌گیری نسخهٔ production محلی با Chrome و شبکه/CPU شبیه‌سازی‌شده؛ [راهنما](performance.md) |
| `db:setup`            | راه‌اندازی MySQL محلی و اعمال migrationها                                                     |
| `db:start`            | شروع MySQL راه‌انداز Windows                                                                  |
| `db:stop`             | توقف همان MySQL با حساب root محلی و حفظ داده‌ها                                               |
| `db:status`           | نسخه، پورت و منطقهٔ زمانی MySQL محلی                                                           |
| `db:generate`         | تولید Client از schema؛ بدون اتصال واقعی                                                      |
| `db:validate`         | اعتبارسنجی schema؛ بدون تغییر دیتابیس                                                         |
| `db:migrate`          | اعمال migrationهای موجود روی دیتابیس `.env`                                                   |
| `db:dev`              | ساخت migration توسعه؛ نیازمند shadow database با مجوز مناسب                                   |
| `admin:create`        | ساخت مدیر اولیه در ترمینال با رمز مخفی؛ [راهنما](admin-auth.md)                               |
| `admin:password`      | تغییر رمز مدیر و ابطال همهٔ نشست‌های او                                                        |
| `db:studio`           | مشاهده و ویرایش دیتابیس `.env` با Prisma Studio                                               |

راهنمای [ساختار ماژولار](project-structure.md) ورودی‌های عمومی و مسئولیت پوشه‌ها را مشخص می‌کند. بعد از جابه‌جایی فایل، importها را به ورودی عمومی feature اصلاح کنید؛ `check:architecture` عبور از مرز ماژول، چرخه و نشت سرور به کلاینت را بررسی می‌کند.

## بررسی تغییرات

برای تغییرات TypeScript و منطق برنامه:

```powershell
npm.cmd run check:architecture
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

برای تغییر مدل یا اتصال، پس از شروع MySQL و اعمال migrationها، `npm.cmd run test:db` را هم اجرا کنید. برای تغییر رفتار رابط، `npm.cmd run test:e2e` مناسب است. ویرایش صرف مستندات به بررسی فرمت و لینک‌ها نیاز دارد.

تست‌های دیتابیس رکوردهای موقت را در تراکنش rollback می‌کنند؛ شمارندهٔ auto-increment ممکن است با وجود rollback جلو برود. تست نام `naypolika`، UTC و برابری نام migrationهای اعمال‌شده با پوشه‌های committed را بررسی می‌کند. تست‌ها را روی محیط توسعه اجرا کنید.

Playwright طبق [تنظیمات پروژه](../playwright.config.ts) سرور production جدا روی `127.0.0.1:3100` می‌سازد و از سرور موجود استفاده نمی‌کند. تست‌ها RTL، فونت، کاتالوگ، سبد، فرم ورود، محافظت پنل، موبایل و ۴۰۴ را پوشش می‌دهند. گزارش‌ها و trace در مسیرهای نادیده‌گرفته‌شدهٔ گیت قرار می‌گیرند؛ تصاویر `docs/preview-*.png` ممکن است به‌روز شوند.

سناریوی دهم مرورگر، ورود واقعی و خروج مدیر را با فایل خصوصی محلی آزمایش می‌کند؛ بدون آن skip می‌شود. trace، ویدئو و screenshot خودکار این سناریو برای حفظ اعتبارنامه خاموش‌اند. جزئیات در [ورود مدیریت](admin-auth.md) است. رمز حساب در fixture یا مخزن قرار نمی‌گیرد.

## کامیت و push

مخزن: [hayhay](https://github.com/mobinnoorimani6115-stack/hayhay)، شاخهٔ اصلی `main` و remote برابر `origin` است.

```powershell
git status
git diff
git add README.md docs
git diff --cached
git commit -m "Update project documentation"
git push
```

برای تغییر کد، در `git add` مسیر فایل‌های مربوط به همان تغییر را بنویسید. staged diff مشخص می‌کند چه چیزی ارسال خواهد شد. پیام کامیت باید تغییر واقعی را توضیح دهد.

`nothing to commit` یعنی تغییر قابل‌ثبت جدیدی وجود ندارد. اگر push به دلیل تغییر مخزن مقصد رد شد، ابتدا تغییرات خود را کامیت کنید؛ سپس با `git fetch origin` و `git log --oneline --graph --all -12` تاریخچه را بررسی و تعارض‌ها را حل کنید. force-push راه‌حل پیش‌فرض نیست.

فایل `.env`، وابستگی‌ها، خروجی Next.js، کلاینت تولیدی Prisma و گزارش‌های تست طبق `.gitignore` در مخزن نیستند. MySQL و داده‌هایش نیز بیرون پروژه‌اند. انتقال دیتابیس در [راهنمای MySQL](database.md) توضیح داده شده است.

## عیب‌یابی

| مشکل                              | اقدام                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| خطای `npm.ps1` در PowerShell      | از `npm.cmd` استفاده کنید                                                             |
| شناسایی‌نشدن Node.js یا npm       | نصب و PATH را بررسی و ترمینال را دوباره باز کنید                                      |
| نبود Prisma Client                | `npm.cmd run db:generate`                                                             |
| خطای اتصال دیتابیس                | `db:start`، سپس `db:status`؛ بررسی تنظیمات `.env`                                     |
| اشغال‌بودن پورت 3000              | آدرس چاپ‌شده را بخوانید؛ پورت مشخص: `npm.cmd run dev -- --port 3001`                  |
| اشغال‌بودن پورت 3100              | برنامهٔ استفاده‌کننده را شناسایی و پیش از e2e پورت را آزاد کنید                        |
| نبود Chrome                       | Chrome را نصب کنید؛ تنظیم فعلی `channel: "chrome"` است                                |
| نبود build در `start`             | ابتدا `npm.cmd run build`                                                             |
| دیتابیس خالی با وجود نمایش محصول  | کاتالوگ از `src/features/catalog/fixtures/products.ts` خوانده می‌شود؛ seed تعریف نشده |
| تغییر Studio در سایت دیده نمی‌شود | API واقعی موجود است؛ صفحات نمونه هنوز fixture می‌خوانند                               |
| فایل `1` در ادیتور                | فایل خالی اولیه است؛ فایل اصلی برنامه نیست                                            |

برای خطاهای نصب و migration، [راهنمای دیتابیس](database.md) را ببینید. رمز یا محتوای کامل `.env` را در issue یا لاگ عمومی قرار ندهید.

## راهنمای نسخهٔ نصب‌شدهٔ Next.js

طبق [AGENTS.md](../AGENTS.md)، پیش از تغییر کد Next.js راهنمای مرتبط در `node_modules/next/dist/docs/` خوانده می‌شود. راهنمای همراه بسته بر فرضیات نسخه‌های قدیمی‌تر اولویت دارد.
