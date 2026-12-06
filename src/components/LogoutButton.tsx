"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { countOutbox, syncNow } from "@/lib/offline";

export default function LogoutButton() {
  const router = useRouter();
  async function logout() {
    if (navigator.onLine) await syncNow();
    const n = await countOutbox();
    if (n > 0 && !window.confirm(`Ada ${n} data transaksi yang belum tersinkron. Data tetap tersimpan di perangkat dan baru terkirim setelah Anda login lagi dengan akun yang sama saat online. Tetap keluar?`)) return;
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }
  return (
    <button onClick={logout} className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100" aria-label="Keluar">
      <LogOut size={16} /> <span className="hidden sm:inline">Keluar</span>
    </button>
  );
}
