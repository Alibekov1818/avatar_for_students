import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Конфигурация Vite (сборщик и dev-сервер фронтенда).
 *
 * ВАЖНО: секция `proxy` — это НЕ "локальный LLM-сервер".
 * Это обычный прокси dev-сервера Vite, который нужен только для обхода CORS:
 * браузер не может напрямую обращаться к https://oylan.nu.edu.kz с localhost,
 * поэтому запросы фронтенда на `/api/...` Vite прозрачно пересылает на сервер Oylan.
 *
 * Вся генерация ответов (LLM) происходит в облаке Oylan — локально ничего не поднимается.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Все запросы вида /api/v1/assistant/... уходят на Oylan API
      '/api': {
        target: 'https://oylan.nu.edu.kz',
        changeOrigin: true, // подменяем заголовок Host, чтобы сервер принял запрос
        secure: false,      // не проверяем строгость SSL-сертификата (для dev достаточно)
      },
      // Прокси для MangiSoz (синтез и распознавание речи), если понадобится
      // обращаться к нему через относительный путь /mangisoz-api
      '/mangisoz-api': {
        target: 'https://mangisoz.nu.edu.kz',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/mangisoz-api/, '/external-api')
      }
    }
  }
})
