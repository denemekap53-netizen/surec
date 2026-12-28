/** @type {import("tailwindcss").Config} */
export default {
  content: ["./index.html", "./src/**/*.{html,js}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] }
    }
  }
};
