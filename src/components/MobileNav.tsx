"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./Sidebar";

export default function MobileNav({ role = "staff" }: { role?: string }) {
  const path = usePathname();
  const items = NAV.filter((n) => role === "admin" || !n.admin);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto rounded-t-3xl border-t border-slate-200 bg-white px-1 shadow-lg md:hidden">
      {items.map(({ href, label, icon: Icon }) => {
        const active = path?.startsWith(href);
        return (
          <Link key={href} href={href}
            className={`flex min-w-[72px] flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${active ? "text-brand" : "text-slate-500"}`}>
            <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}><Icon size={20} /></span>
            {label.split(" ")[0]}
          </Link>
        );
      })}
    </nav>
  );
}
