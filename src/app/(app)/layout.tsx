import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import MobileNav from "@/components/MobileNav";
import SyncStatus from "@/components/SyncStatus";
import LogoutButton from "@/components/LogoutButton";
import ThemeToggle from "@/components/ThemeToggle";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profiles").select("full_name,role_key").eq("id", user?.id ?? "").single();
  const role = profile?.role_key ?? "staff";
  let low = 0;
  if (role === "admin") {
    const { data: ing } = await supabase.from("ingredients").select("stock,min_stock");
    low = ((ing ?? []) as { stock: number; min_stock: number }[]).filter((i) => Number(i.stock) <= Number(i.min_stock)).length;
  }

  return (
    <div className="flex min-h-screen bg-surface">
      <Sidebar role={role} />
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-0">
        <header className="flex items-center justify-between gap-3 px-4 py-4 md:px-6">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Selamat datang kembali</p>
            <p className="truncate text-lg font-semibold text-cocoa">
              {profile?.full_name || "Pengguna"} <span className="text-xs font-normal text-slate-500">· {role === "admin" ? "Admin" : "Staff / Kasir"}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SyncStatus />
            <ThemeToggle />
            <LogoutButton />
          </div>
        </header>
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
