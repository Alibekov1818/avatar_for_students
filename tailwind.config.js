/**
 * Конфигурация Tailwind CSS.
 * content — где искать классы Tailwind (HTML и все файлы в src/):
 *           неиспользуемые классы не попадут в итоговый CSS.
 * theme.extend — шрифт по умолчанию Inter (подключён в src/index.css).
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
