import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import MobileNav from "@/components/MobileNav";
import SyncStatus from "@/components/SyncStatus";
import LogoutButton from "@/components/LogoutButton";
import ThemeToggle from "@/components/ThemeToggle";
import Greeting from "@/components/Greeting";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profiles").select("full_name,role_key").eq("id", user?.id ?? "").single();
  const role = profile?.role_key ?? "staff";
  const name = profile?.full_name || "Pengguna";
  let low = 0;
  if (role === "admin") {
    const { data: ing } = await supabase.from("ingredients").select("stock,min_stock");
    low = ((ing ?? []) as { stock: number; min_stock: number }[]).filter((i) => Number(i.stock) <= Number(i.min_stock)).length;
  }

  return (
    <div className="flex min-h-screen bg-surface">
      <Sidebar role={role} />
      <div className="flex min-w-0 flex-1 flex-col pb-28 md:pb-0">
        <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-bold text-white">
              {name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <Greeting />
              <p className="truncate text-lg font-bold leading-tight text-cocoa">
                {name} <span className="text-xs font-normal text-slate-500">· {role === "admin" ? "Admin" : "Staff"}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden md:block"><SyncStatus /></span>
            <ThemeToggle />
            <LogoutButton />
          </div>
        </header>
        <div className="px-4 pb-3 md:hidden"><SyncStatus /></div>
        {low > 0 && (
          <Link href="/inventory" className="mx-4 mb-3 block rounded-2xl bg-amber-100 px-4 py-2 text-sm font-medium text-amber-800 md:mx-6">
            ⚠ {low} bahan baku menipis atau habis. Lihat stok
          </Link>
        )}
        <main className="flex-1 px-4 pb-4 md:px-6">{children}</main>
      </div>
      <MobileNav role={role} />
    </div>
  );
}
