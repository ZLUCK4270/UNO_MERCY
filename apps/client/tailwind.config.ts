import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["Rubik", "Bahnschrift", "Arial Black", "sans-serif"],
        sans: ["Plus Jakarta Sans", "Segoe UI", "system-ui", "sans-serif"],
      },
      colors: {
        table: {
          dark: "#0e1318",
          felt: "#161f27",
          surface: "#1b242d",
        },
        arcade: {
          feltDeep: "#0e1318",
          feltMid: "#161f27",
          feltLit: "#1e2a34",
          panel: "#141b22",
          panelRaised: "#1b242d",
          panelInset: "#0c1116",
          bevel: "#2b3744",
          bevelStrong: "#3b4a5a",
          ink: "#f4f1ea",
          inkMuted: "#a9b5c2",
        },
        uno: {
          red: "#d92638",
          redShade: "#8f1120",
          blue: "#1868b7",
          blueShade: "#0d3e73",
          green: "#229a54",
          greenShade: "#125e32",
          yellow: "#f2b705",
          yellowShade: "#b37d00",
          wild: "#15161d",
          wildShade: "#090a0f",
          wildMetal: "#c7cdd8",
          wildCrimson: "#e62e45",
          stock: "#f6f4ec",
          stockEdge: "#d5d0c3",
        },
      },
      boxShadow: {
        card: "0 4px 0 rgba(7, 9, 13, 0.6), 0 8px 14px -4px rgba(0, 0, 0, 0.55)",
        "card-rest": "0 4px 0 rgba(7, 9, 13, 0.6), 0 8px 14px -4px rgba(0, 0, 0, 0.55)",
        "card-lift": "0 10px 0 rgba(7, 9, 13, 0.45), 0 18px 24px -6px rgba(0, 0, 0, 0.68)",
        "arcade-panel": "0 4px 0 #090d11, inset 0 1px 0 rgba(255, 255, 255, 0.06)",
      },
    },
  },
  plugins: [],
} satisfies Config;
