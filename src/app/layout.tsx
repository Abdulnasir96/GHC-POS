import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "GHC POS", description: "GH Corner Restaurant Point of Sale" };
export const viewport: Viewport = { themeColor: "#5FB5C1", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
