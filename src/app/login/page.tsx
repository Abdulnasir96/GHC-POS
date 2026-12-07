"use client";
import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";

// Supabase Auth memakai email; username dipetakan ke email internal.
const toEmail = (u: string) => (u.includes("@") ? u.trim().toLowerCase() : `${u.trim().toLowerCase()}@ghcpos.local`);

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { data, error } = await supabase.auth.signInWithPassword({ email: toEmail(username), password });
    if (error || !data.user) {
      setError(navigator.onLine ? "Username atau password salah." : "Tidak ada koneksi internet.");
      setLoading(false);
      return;
    }
    await supabase.from("login_history").insert({ profile_id: data.user.id, device: navigator.userAgent.slice(0, 120) });
    router.replace("/");
    router.refresh();
  }

  const inactive = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("error") === "nonaktif";

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-surface p-4">
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <form onSubmit={submit} className="w-full max-w-sm rounded-card bg-white p-6 shadow-lg">
        <div className="mb-6 flex flex-col items-center">
          <Image src="/logo.png" alt="GH Corner" width={96} height={96} priority className="rounded-3xl p-2 shadow" style={{ background: "#fff" }} />
          <h1 className="mt-2 text-xl font-bold text-cocoa">GHC POS</h1>
          <p className="text-sm text-slate-500">Masuk untuk melanjutkan</p>
        </div>
        <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="u">Username atau email</label>
        <input id="u" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="username"
          required className="mb-4 h-12 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand" />
        <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="p">Password</label>
        <input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password"
          required className="mb-4 h-12 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand" />
        {(error || inactive) && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error || "Akun Anda dinonaktifkan. Hubungi admin."}
          </p>
        )}
        <button disabled={loading}
          className="h-12 w-full rounded-xl bg-accent font-semibold text-white transition-colors hover:bg-accent-dark disabled:opacity-60">
          {loading ? "Memproses..." : "Masuk"}
        </button>
      </form>
    </main>
  );
}
