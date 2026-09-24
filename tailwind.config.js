/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // 浅色主题
        lm: {
          bg: "#F8FAFC",
          card: "#FFFFFF",
          primary: "#3B82F6",
          "primary-hover": "#2563EB",
          success: "#22C55E",
          warning: "#F59E0B",
          danger: "#EF4444",
          text: "#1E293B",
          "text-secondary": "#64748B",
          border: "#E2E8F0",
          hover: "#F1F5F9",
        },
        // 深色主题
        "lm-dark": {
          bg: "#0F172A",
          card: "#1E293B",
          primary: "#60A5FA",
          "primary-hover": "#3B82F6",
          success: "#4ADE80",
          warning: "#FBBF24",
          danger: "#F87171",
          text: "#F1F5F9",
          "text-secondary": "#94A3B8",
          border: "#334155",
          hover: "#334155",
        },
      },
      animation: {
        "fade-in": "fadeIn 0.2s ease-in-out",
        "slide-up": "slideUp 0.3s ease-out",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(10px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};
