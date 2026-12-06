import type { CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const ADMIN_ONLY = ["/dashboard", "/products", "/inventory", "/finance", "/reports", "/staff", "/settings"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list: { name: string; value: string; options: CookieOptions }[]) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const path = request.nextUrl.pathname;
  const go = (to: string) => NextResponse.redirect(new URL(to, request.url));
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return path === "/login" ? response : go("/login");

  const { data: profile } = await supabase
    .from("profiles").select("role_key,is_active").eq("id", user.id).single();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return go("/login?error=nonaktif");
  }

  const home = profile.role_key === "admin" ? "/dashboard" : "/pos";
  if (path === "/login" || path === "/") return go(home);
  if (profile.role_key !== "admin" && ADMIN_ONLY.some((p) => path.startsWith(p))) return go("/pos");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|offline.html|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
