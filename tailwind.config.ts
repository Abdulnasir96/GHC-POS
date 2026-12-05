import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#5FB5C1", dark: "#3E96A3", soft: "#E3F3F5", light: "#7CC8D2" },
        cocoa: { DEFAULT: "#7A4A25", dark: "#5A3519" },
        accent: { DEFAULT: "#F5A93A", dark: "#DC8F1E" },
        surface: "#F4F7F8",
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
      borderRadius: { card: "16px" },
    },
  },
  plugins: [],
};
export default config;
