"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

export default function LogoutButton() {
  const router = useRouter();
  return (
    <button onClick={async () => { await supabase.auth.signOut(); router.replace("/login"); router.refresh(); }}
      className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100" aria-label="Keluar">
      <LogOut size={16} /> <span className="hidden sm:inline">Keluar</span>
    </button>
  );
}
