import Sidebar from "@/components/Sidebar";
import MobileNav from "@/components/MobileNav";
import SyncStatus from "@/components/SyncStatus";
import LogoutButton from "@/components/LogoutButton";
import Link from "next/link";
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
    <div className="flex min-h-screen">
      <Sidebar role={role} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-cocoa">{profile?.full_name || "Pengguna"}</p>
            <p className="text-xs capitalize text-slate-500">{role === "admin" ? "Admin" : "Staff / Kasir"}</p>
          </div>
          <div className="flex items-center gap-2">
            <SyncStatus />
            <LogoutButton />
          </div>
        </header>
        {low > 0 && (
          <Link href="/inventory" className="block bg-amber-100 px-4 py-2 text-sm font-medium text-amber-800">
            ⚠ {low} bahan baku menipis atau habis. Lihat stok
          </Link>
        )}
        <main className="flex-1 p-4 md:p-5">{children}</main>
      </div>
      <MobileNav role={role} />
    </div>
  );
}
