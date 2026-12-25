"use client";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0D1612" : "#F2F7F3"));
}

export default function ThemeToggle() {
  const [dark, setDark] = useState(true);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    applyTheme(next);
    try { localStorage.setItem("ghc_theme", next ? "dark" : "light"); } catch { /* abaikan */ }
  }

  return (
    <button onClick={toggle} aria-label={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"} title={dark ? "Mode terang" : "Mode gelap"}
      className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm transition hover:text-brand">
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
