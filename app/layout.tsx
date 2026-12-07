import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";
import "./hub.css";

const inter = Inter({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-inter", display: "swap" });
const lora = Lora({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-lora", display: "swap" });

export const metadata: Metadata = {
  title: { default: "UFE Hub", template: "%s · UFE Hub" },
  description: "СЭЗИС-ийн оюутан, багш нарын нэгдсэн орон зай: мэдээ, чат, хуваарь, баримт бичиг, AI туслах.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f6f2" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={`${inter.variable} ${lora.variable}`}>
      <body>{children}</body>
    </html>
  );
}
