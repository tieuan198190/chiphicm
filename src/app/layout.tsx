import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CM Fashion Finance - Hệ thống quản lý chi phí",
  description: "Expense control system for CM Fashion",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
