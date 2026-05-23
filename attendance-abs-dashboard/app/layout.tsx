import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Absenteeism Control Dashboard",
  description: "Weekly and monthly absenteeism visibility by company, process and leadership hierarchy."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
