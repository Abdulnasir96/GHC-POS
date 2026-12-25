"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ShoppingCart, Armchair, ChefHat, Package, Boxes, Wallet, BarChart3, Users, Settings, History } from "lucide-react";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, admin: true },
  { href: "/pos", label: "POS / Kasir", icon: ShoppingCart },
  { href: "/tables", label: "Tables", icon: Armchair },
  { href: "/kitchen", label: "Kitchen", icon: ChefHat },
  { href: "/history", label: "Riwayat", icon: History },
  { href: "/products", label: "Products", icon: Package, admin: true },
  { href: "/inventory", label: "Inventory", icon: Boxes, admin: true },
  { href: "/finance", label: "Finance", icon: Wallet, admin: true },
  { href: "/reports", label: "Reports", icon: BarChart3, admin: true },
  { href: "/staff", label: "Staff", icon: Users, admin: true },
  { href: "/settings", label: "Settings", icon: Settings, admin: true },
];

export default function Sidebar({ role = "staff" }: { role?: string }) {
  const path = usePathname();
  const items = NAV.filter((n) => role === "admin" || !n.admin);
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-white py-6 pl-3 md:flex">
      <div className="mb-8 flex items-center gap-3 pl-2 pr-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl p-1" style={{ background: "#fff" }}>
          <Image src="/logo.png" alt="GH Corner" width={48} height={48} priority className="h-full w-full object-contain" />
        </span>
        <div className="leading-tight">
          <p className="font-bold text-cocoa">GH Corner</p>
          <p className="text-xs text-slate-500">GHC POS</p>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {items.map(({ href, label, icon: Icon }) => {
          const active = path?.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={`flex min-h-[48px] items-center gap-3 pl-5 text-sm font-medium transition-colors ${
                active ? "rounded-l-full bg-surface pr-4 text-brand-dark" : "mr-3 rounded-full pr-4 text-slate-500 hover:bg-slate-100 hover:text-cocoa"
              }`}>
              <Icon size={20} /> {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
