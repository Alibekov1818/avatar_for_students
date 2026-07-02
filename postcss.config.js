/**
 * Конфигурация PostCSS — обработка CSS при сборке:
 * tailwindcss — превращает директивы @tailwind в реальные стили,
 * autoprefixer — добавляет вендорные префиксы (-webkit- и т.п.).
 */
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
