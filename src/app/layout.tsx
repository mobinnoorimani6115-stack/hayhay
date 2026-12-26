import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const arabic = localFont({
  src: "../../node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-vazirmatn-arabic",
  preload: false,
  adjustFontFallback: false,
});
const latin = localFont({
  src: "../../node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-vazirmatn-latin",
  preload: false,
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: {
    default: "نی پولیکا | تأمین تخصصی لوله و اتصالات",
    template: "%s | نی پولیکا",
  },
  description:
    "فروشگاه تخصصی لوله و اتصالات پولیکا؛ انتخاب محصول برای پروژه‌های ساختمانی.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="fa"
      dir="rtl"
      data-scroll-behavior="smooth"
      className={`${arabic.variable} ${latin.variable}`}
    >
      <body>
        <a className="skip-link" href="#main">
          رفتن به محتوای اصلی
        </a>
        {children}
      </body>
    </html>
  );
}
