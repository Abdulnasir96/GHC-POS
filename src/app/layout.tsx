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
export const viewport: Viewport = { themeColor: "#0D1612", width: "device-width", initialScale: 1 };

// Menerapkan tema tersimpan sebelum halaman tampil (mencegah kedipan). Bawaan: gelap.
const themeScript = `(function(){try{var t=localStorage.getItem("ghc_theme");var d=t!=="light";var c=document.documentElement;c.classList.toggle("dark",d);c.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#0D1612":"#F2F7F3");}catch(e){document.documentElement.classList.add("dark");}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        <OfflineProvider />
        {children}
      </body>
    </html>
  );
}
