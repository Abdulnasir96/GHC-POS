"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ShoppingCart, Armchair, ChefHat, Package, Boxes, Wallet, BarChart3, Users, Settings } from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, admin: true },
  { href: "/pos", label: "POS / Kasir", icon: ShoppingCart },
  { href: "/tables", label: "Tables", icon: Armchair },
  { href: "/kitchen", label: "Kitchen", icon: ChefHat },
  { href: "/products", label: "Products", icon: Package, admin: true },
  { href: "/inventory", label: "Inventory", icon: Boxes, admin: true },
  { href: "/finance", label: "Finance", icon: Wallet, admin: true },
  { href: "/reports", label: "Reports", icon: BarChart3, admin: true },
  { href: "/staff", label: "Staff", icon: Users, admin: true },
  { href: "/settings", label: "Settings", icon: Settings, admin: true },
];

export default function Sidebar({ role = "admin" }: { role?: "admin" | "staff" }) {
  const path = usePathname();
  const items = NAV.filter((n) => role === "admin" || !n.admin);
  return (
    <aside className="hidden w-60 shrink-0 flex-col bg-brand p-4 text-white md:flex">
      <div className="mb-6 flex items-center gap-3 rounded-card bg-white p-3">
        <Image src="/logo.png" alt="GH Corner" width={44} height={44} priority />
        <div className="leading-tight">
          <p className="font-bold text-cocoa">GH Corner</p>
          <p className="text-xs text-cocoa/70">GHC POS</p>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = path?.startsWith(href);
          return (
            <Link key={href} href={href}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "bg-white text-brand-dark" : "hover:bg-white/15"}`}>
              <Icon size={18} /> {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
