/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#800000",
          dark: "#5c0009",
          light: "#f7e6e8",
          50: "#fdf5f6",
        },
      },
    },
  },
  plugins: [],
};
