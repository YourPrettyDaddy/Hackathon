import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./hub.css";
import "./theme.css";
import "./skills.css";
import "./games.css";
import "./community.css";
import Toaster from "@/components/Toaster";

const inter = Inter({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "UFE Hub", template: "%s · UFE Hub" },
  description: "СЭЗИС-ийн оюутан, багш нарын нэгдсэн орон зай: мэдээ, чат, хуваарь, баримт бичиг, AI туслах.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2f2f8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={inter.variable}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
