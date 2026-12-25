/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["Space Grotesk", "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", "Geist", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        midnight: {
          deep: "#06080F",
          DEFAULT: "#0C101B",
          elevated: "#141A29",
          border: "#222B40",
        },
        cobalt: {
          DEFAULT: "#2563EB",
          bright: "#60A5FA",
        },
        "acid-lime": {
          DEFAULT: "#A3E635",
          bright: "#BEF264",
          ink: "#080C04",
        },
        ink: {
          primary: "#F1F5FF",
          secondary: "#A6B3CC",
          muted: "#7A88A6",
        },
        cream: {
          canvas: "#FBF8F3",
          surface: "#FFFFFF",
          low: "#F4EFE6",
          elevated: "#EAE2D6",
        },
        cocoa: {
          deep: "#2B1B14",
          DEFAULT: "#4A3328",
          muted: "#634C41",
          subtle: "#755E53",
          border: "#DFD5C7",
        },
      },
    },
  },
  plugins: [],
};
