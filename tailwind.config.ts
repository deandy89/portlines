import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/**
 * Design tokens sampled from the Portline Figma prototype
 * (fileKey 9Tq7ZMjOxz6l1NQ6aQ6Txs, node 0-1).
 */
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1.5rem", screens: { "2xl": "1280px" } },
    extend: {
      colors: {
        border: "#E5EAF0",
        input: "#DCE3EB",
        ring: "#315ECA",
        background: "#F6F8FA",
        foreground: "#16202B",
        primary: { DEFAULT: "#315ECA", foreground: "#FFFFFF", hover: "#284EAD", soft: "#EAF0FC", chip: "#E4EBFA" },
        secondary: { DEFAULT: "#F0F4F7", foreground: "#16202B" },
        muted: { DEFAULT: "#F0F4F7", foreground: "#6B7A8C" },
        accent: { DEFAULT: "#EAF0FC", foreground: "#315ECA" },
        destructive: { DEFAULT: "#C2410C", foreground: "#FFFFFF" },
        card: { DEFAULT: "#FFFFFF", foreground: "#16202B" },
        popover: { DEFAULT: "#FFFFFF", foreground: "#16202B" },
        ink: { DEFAULT: "#16202B", soft: "#3B4A5A", muted: "#6B7A8C", faint: "#9AA6B4" },
        surface: { DEFAULT: "#FFFFFF", subtle: "#F4F7FC", tint: "#F0F4F7", hero: "#F3F6FA" },
        status: {
          transit: "#315ECA",
          "transit-bg": "#E4EBFA",
          customs: "#A56A10",
          "customs-bg": "#FBF1DE",
          delivered: "#1F7A4A",
          "delivered-bg": "#E3F3EA",
          danger: "#B4381F",
          "danger-bg": "#FBE9E4",
          neutral: "#5A6878",
          "neutral-bg": "#EDF1F5",
        },
      },
      borderRadius: { lg: "12px", md: "8px", sm: "6px", xl: "16px" },
      fontFamily: { sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
      boxShadow: {
        card: "0 1px 2px rgba(22,32,43,0.04)",
        pop: "0 12px 32px -12px rgba(22,32,43,0.18)",
      },
      letterSpacing: { eyebrow: "0.14em" },
    },
  },
  plugins: [animate],
};

export default config;
