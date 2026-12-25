import type { Config } from "tailwindcss";

// Semua warna memakai variabel CSS (lihat globals.css) agar mode gelap/terang
// berlaku di seluruh halaman tanpa mengubah tiap komponen.
const v = (n: string) => `var(--${n})`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: v("brand"), dark: v("brand-dark"), soft: v("brand-soft"), light: v("brand") },
        accent: { DEFAULT: v("brand"), dark: v("brand-dark") },
        surface: v("bg"),
        cocoa: { DEFAULT: v("heading") },
      },
      backgroundColor: {
        white: v("card"),
        cocoa: v("cocoa-bg"),
        slate: { 50: v("soft"), 100: v("soft2"), 200: v("soft3"), 300: v("soft3") },
        emerald: { 50: v("ok-bg"), 100: v("ok-bg2") },
        red: { 50: v("bad-bg"), 100: v("bad-bg2") },
        amber: { 50: v("warn-bg"), 100: v("warn-bg") },
        yellow: { 50: v("warn-bg") },
        sky: { 50: v("info-bg"), 100: v("info-bg2") },
      },
      textColor: {
        slate: { 400: v("t4"), 500: v("t5"), 600: v("t6"), 700: v("t7"), 800: v("t8") },
        emerald: { 600: v("ok-t"), 700: v("ok-t") },
        red: { 500: v("bad-t"), 600: v("bad-t"), 700: v("bad-t") },
        amber: { 600: v("warn-t"), 700: v("warn-t"), 800: v("warn-t") },
        sky: { 700: v("info-t"), 800: v("info-t") },
        brand: { dark: v("brand-text") },
      },
      borderColor: {
        DEFAULT: v("b2"),
        slate: { 100: v("b1"), 200: v("b2"), 300: v("b3") },
        emerald: { 300: v("ok-b") },
        red: { 300: v("bad-b") },
        yellow: { 300: v("warn-b") },
        amber: { 300: v("warn-b") },
        sky: { 300: v("info-b") },
      },
      boxShadow: { sm: v("shadow-sm"), md: v("shadow-sm"), lg: v("shadow-lg") },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
      borderRadius: { card: "24px", xl: "16px", "2xl": "20px", "3xl": "28px" },
    },
  },
  plugins: [],
};
export default config;
