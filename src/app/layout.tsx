import "./globals.css";
import type { Metadata, Viewport } from "next";
import OfflineProvider from "@/components/OfflineProvider";

export const metadata: Metadata = {
  title: "GHC POS",
  description: "GH Corner Restaurant Point of Sale",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "GHC POS", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#5FB5C1", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">
        <OfflineProvider />
        {children}
      </body>
    </html>
  );
}
