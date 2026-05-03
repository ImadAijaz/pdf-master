/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brand: navy palette inspired by Wellness & Care Group of Texas
        brand: {
          50:  "#f0f5fa",
          100: "#d8e6f3",
          200: "#b3cde7",
          300: "#7faed4",
          500: "#2563a4",
          600: "#134e89",
          700: "#0c4a6e",
          800: "#0a3d5b",
          900: "#082f47",
        },
        // Accent: medical red
        accent: {
          500: "#dc2626",
          600: "#b91c1c",
          700: "#991b1b",
        },
      },
    },
  },
  plugins: [],
};
