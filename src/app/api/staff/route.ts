import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function requireAdmin(): Promise<string | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: p } = await supabase.from("profiles").select("role_key,is_active").eq("id", user.id).single();
  return p && p.role_key === "admin" && p.is_active ? user.id : null;
}

function adminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY belum diisi di Vercel.");
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(req: Request) {
  const me = await requireAdmin();
  if (!me) return err("Tidak diizinkan.", 403);
  try {
    const b = (await req.json()) as { username?: string; full_name?: string; password?: string; role_key?: string };
    const username = (b.username ?? "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,20}$/.test(username)) return err("Username 3-20 karakter: huruf kecil, angka, titik, strip.");
    if (!b.password || b.password.length < 8) return err("Password minimal 8 karakter.");
    const sb = adminClient();
    const { data, error } = await sb.auth.admin.createUser({
      email: `${username}@ghcpos.local`,
      password: b.password,
      email_confirm: true,
      user_metadata: { full_name: b.full_name ?? "", username },
    });
    if (error || !data.user) {
      const m = error?.message ?? "Gagal membuat akun.";
      return err(m.toLowerCase().includes("already") ? "Username sudah dipakai." : m);
    }
    const role = b.role_key === "admin" ? "admin" : "staff";
    const { error: pe } = await sb
      .from("profiles")
      .update({ full_name: (b.full_name ?? "").trim(), username, role_key: role })
      .eq("id", data.user.id);
    if (pe) return err(pe.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Terjadi kesalahan.", 500);
  }
}

export async function PATCH(req: Request) {
  const me = await requireAdmin();
  if (!me) return err("Tidak diizinkan.", 403);
  try {
    const b = (await req.json()) as { id?: string; is_active?: boolean; role_key?: string; full_name?: string; password?: string };
    if (!b.id) return err("ID staff wajib diisi.");
    if (b.id === me && (b.is_active === false || (b.role_key && b.role_key !== "admin"))) {
      return err("Anda tidak bisa menonaktifkan atau menurunkan akun sendiri.");
    }
    const sb = adminClient();
    const patch: Record<string, unknown> = {};
    if (typeof b.is_active === "boolean") patch.is_active = b.is_active;
    if (b.role_key === "admin" || b.role_key === "staff") patch.role_key = b.role_key;
    if (typeof b.full_name === "string") patch.full_name = b.full_name.trim();
    if (Object.keys(patch).length > 0) {
      const { error } = await sb.from("profiles").update(patch).eq("id", b.id);
      if (error) return err(error.message);
    }
    if (b.password) {
      if (b.password.length < 8) return err("Password minimal 8 karakter.");
      const { error } = await sb.auth.admin.updateUserById(b.id, { password: b.password });
      if (error) return err(error.message);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Terjadi kesalahan.", 500);
  }
}
