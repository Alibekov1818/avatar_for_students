# src/ — исходный код приложения

## Файлы в этой папке

| Файл | За что отвечает |
|---|---|
| `main.jsx` | Точка входа: монтирует React-приложение в `<div id="root">` из index.html |
| `App.jsx` | Роутинг: связывает URL со страницами (`/` → LandingPage, `/classroom` → ClassroomPage, `/animation-test` → AnimationTestPage). Оборачивает всё в `ChatProvider` — общий контекст чата |
| `index.css` | Глобальные стили: Tailwind, шрифт Inter, анимация фоновых пятен, скроллбары |

## Подпапки

| Папка | Содержимое |
|---|---|
| `components/` | React-компоненты: страницы и элементы интерфейса (см. README внутри) |
| `hooks/` | Хуки с логикой: `useChat` (весь пайплайн LLM+TTS), `useMangiSozSTT` (распознавание речи) |
| `utils/` | `audioConverter.js` — конвертация записи микрофона в WAV для STT API |

## Как данные ходят между частями

```
LandingPage ──(выбор языка/окружения/голоса через navigate state)──→ ClassroomPage
                                                                          │
                                          ┌───────────────────────────────┤
                                          ▼                               ▼
                                     ClassroomUI (2D)            ClassroomExperience (3D)
                                     │  │  │                              │
                            ┌────────┘  │  └──────────┐                   ▼
                            ▼           ▼             ▼                Avatar
                     VoiceRecognition ChatHistory PerformanceMetrics      │
                            │                                             │
                            ▼                                             │
                     useMangiSozSTT ──(распознанный текст)──→ useChat ◄───┘
                                                       (общий контекст: сообщения,
                                                        язык, метрики, очередь озвучки)
```

Центральное звено — контекст `useChat`: интерфейс кладёт туда вопрос,
хук прогоняет его через Oylan → TTS и кладёт готовое сообщение с аудио
в очередь, откуда его забирает и проигрывает `Avatar`.
