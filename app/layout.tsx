import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./hub.css";
import "./theme.css";
import "./skills.css";
import "./games.css";
import "./community.css";
import "./night.css";
import { THEME_SCRIPT } from "@/lib/theme";

const inter = Inter({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "UFE Hub", template: "%s · UFE Hub" },
  description: "СЭЗИС-ийн оюутан, багш нарын нэгдсэн орон зай: мэдээ, чат, хуваарь, баримт бичиг, AI туслах.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2f2f8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets data-theme before React loads, so the server's <html> differs on purpose.
    <html lang="mn" className={inter.variable} data-theme="day" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
