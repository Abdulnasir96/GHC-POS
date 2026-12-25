"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal, ShoppingCart, X } from "lucide-react";
import { NAV } from "./Sidebar";

type Item = (typeof NAV)[number];

export default function MobileNav({ role = "staff" }: { role?: string }) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  const admin = role === "admin";
  const find = (href: string) => NAV.find((n) => n.href === href) as Item;
  const left = admin ? [find("/dashboard"), find("/tables")] : [find("/tables"), find("/kitchen")];
  const right = admin ? [find("/kitchen")] : [find("/history")];
  const shown = new Set([...left, ...right, find("/pos")].map((n) => n.href));
  const rest = NAV.filter((n) => (admin || !n.admin) && !shown.has(n.href));

  const slot = ({ href, label, icon: Icon }: Item) => {
    const active = path?.startsWith(href);
    return (
      <Link key={href} href={href} aria-current={active ? "page" : undefined}
        className={`flex flex-1 flex-col items-center gap-1 py-1.5 text-[11px] font-medium ${active ? "text-brand-dark" : "text-slate-500"}`}>
        <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}><Icon size={20} /></span>
        {label.split(" ")[0]}
      </Link>
    );
  };

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-20 flex items-end rounded-t-[28px] bg-white px-2 pb-1.5 pt-1.5 shadow-[0_-6px_24px_rgba(16,70,40,0.10)] md:hidden">
        {left.map(slot)}
        <Link href="/pos" aria-label="Kasir"
          className="mx-1 -mt-8 flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-lg ring-4 ring-surface">
          <ShoppingCart size={26} />
        </Link>
        {right.map(slot)}
        {admin && rest.length > 0 && (
          <button onClick={() => setMore(true)} className="flex flex-1 flex-col items-center gap-1 py-1.5 text-[11px] font-medium text-slate-500">
            <span className="flex h-8 w-12 items-center justify-center rounded-full"><MoreHorizontal size={20} /></span>
            Lainnya
          </button>
        )}
      </nav>
      {more && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/50 md:hidden" onClick={() => setMore(false)}>
          <div className="w-full rounded-t-[28px] bg-white p-5 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-cocoa">Menu lainnya</h3>
              <button onClick={() => setMore(false)} aria-label="Tutup"><X /></button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {rest.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} onClick={() => setMore(false)}
                  className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 p-4 text-center text-xs font-medium text-slate-700">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand-dark"><Icon size={22} /></span>
                  {label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
