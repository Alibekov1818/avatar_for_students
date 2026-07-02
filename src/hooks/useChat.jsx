// ============================================================================
// useChat.jsx — ГЛАВНЫЙ ХУК ПРИЛОЖЕНИЯ: ВЕСЬ ПАЙПЛАЙН ОБЩЕНИЯ С АВАТАРОМ
// ----------------------------------------------------------------------------
// Здесь реализована вся цепочка обработки одного вопроса пользователя:
//
//   текст вопроса → Oylan LLM API (генерация ответа в облаке)
//                 → очистка текста ответа от "мусора" (<think>, англ. рассуждения)
//                 → MangiSoz TTS (синтез речи из текста)
//                 → генерация данных липсинка (движение губ)
//                 → сообщение с аудио попадает в очередь `messages`,
//                   откуда его забирает компонент Avatar и проигрывает
//
// LLM-бэкенд в этом проекте ОДИН — облачный Oylan API. Никакого локального
// сервера поднимать не нужно: достаточно `npm run dev` и доступа в интернет.
//
// Файл экспортирует:
//   ChatProvider — React-контекст, оборачивающий всё приложение (см. App.jsx)
//   useChat()    — хук для доступа к состоянию чата из любого компонента
// ============================================================================
import { createContext, useContext, useEffect, useState } from "react";

// ----------------------------------------------------------------------------
// НАСТРОЙКИ ВНЕШНИХ API
// ----------------------------------------------------------------------------

// Ключи и ID берутся из файла .env (см. .env.example в корне проекта).
// Vite подставляет их при сборке: доступны только переменные с префиксом VITE_.
// ВАЖНО: .env не коммитится в git (закрыт в .gitignore) — ключи не должны
// попадать в репозиторий.

// --- Oylan LLM API (облачная языковая модель, oylan.nu.edu.kz) ---
// ID ассистента, созданного в личном кабинете Oylan. Языковое поведение
// и краткость ответов настраиваются в системном промпте самого ассистента
// на стороне Oylan (не в этом коде).
const OYLAN_ASSISTANT_ID = import.meta.env.VITE_OYLAN_ASSISTANT_ID;
// Путь относительный ("/api/...") — в режиме разработки Vite проксирует его
// на https://oylan.nu.edu.kz (см. vite.config.js). Это нужно для обхода CORS.
const OYLAN_API_URL = `/api/v1/assistant/${OYLAN_ASSISTANT_ID}/interactions/`;
const OYLAN_API_KEY = import.meta.env.VITE_OYLAN_API_KEY;

// --- MangiSoz TTS (синтез речи: текст → аудио, mangisoz.nu.edu.kz) ---
const MANGISOZ_TTS_API_URL = "https://mangisoz.nu.edu.kz/backend/api/v1/tts/audio";
const MANGISOZ_TTS_API_KEY = import.meta.env.VITE_MANGISOZ_TTS_API_KEY;

// Понятная ошибка в консоли, если .env не создан или заполнен не полностью
if (!OYLAN_ASSISTANT_ID || !OYLAN_API_KEY || !MANGISOZ_TTS_API_KEY) {
  console.error(
    '⚠️ Не заданы ключи API! Скопируйте .env.example в .env в корне проекта ' +
    'и впишите ключи (VITE_OYLAN_ASSISTANT_ID, VITE_OYLAN_API_KEY, ' +
    'VITE_MANGISOZ_TTS_API_KEY, VITE_MANGISOZ_STT_API_KEY), затем перезапустите npm run dev.'
  );
}

// Контекст React — "общая коробка" с состоянием чата для всех компонентов
const ChatContext = createContext();

// ----------------------------------------------------------------------------
// detectLanguage — определяет язык текста по символам.
// Нужно, чтобы озвучить ответ правильным голосом TTS:
//   - нет кириллицы → английский ('en')
//   - есть специфичные казахские буквы (ә, ғ, қ, ң, ө, ұ, ү, һ, і) → казахский ('kk')
//   - иначе → русский ('ru')
// ----------------------------------------------------------------------------
const detectLanguage = (text) => {
  const hasCyrillic = /[Ѐ-ӿ]/.test(text); // диапазон Unicode "Кириллица"

  if (!hasCyrillic) return 'en';

  // Буквы, которые есть только в казахском алфавите
  const hasKazakh = /[әғқңөұүһі]/i.test(text);

  return hasKazakh ? 'kk' : 'ru';
};

// ----------------------------------------------------------------------------
// generateLipsync — генерирует ПРИБЛИЗИТЕЛЬНЫЕ данные движения губ.
//
// Настоящий липсинк требует фонемного анализа аудио (например, Rhubarb).
// Здесь используется простое приближение: текст делится на слова, каждому
// слову назначается интервал времени и одна из визем (форм рта) A–F по кругу.
// Компонент Avatar читает эти интервалы и двигает губы модели синхронно
// со временем проигрывания аудио.
// ----------------------------------------------------------------------------
const generateLipsync = (text, duration) => {
  const words = text.split(/\s+/);
  const visemes = ['A', 'B', 'C', 'D', 'E', 'F']; // условные формы рта
  const mouthCues = [];

  const timePerWord = duration / words.length;

  words.forEach((word, index) => {
    const start = index * timePerWord;
    const end = start + timePerWord;
    const viseme = visemes[index % visemes.length];

    mouthCues.push({
      start: parseFloat(start.toFixed(2)),
      end: parseFloat(end.toFixed(2)),
      value: viseme
    });
  });

  return { mouthCues };
};

// ============================================================================
// ChatProvider — компонент-обёртка, хранящий всё состояние чата
// ============================================================================
export const ChatProvider = ({ children }) => {
  // --- Состояние приложения ---
  const [error, setError] = useState(null);            // текст последней ошибки
  const [language, setLanguage] = useState('kk');      // язык интерфейса/общения (по умолчанию казахский)
  const [voiceGender, setVoiceGender] = useState('female'); // голос TTS: 'female' или 'male'
  const [messages, setMessages] = useState([]);        // ОЧЕРЕДЬ сообщений на озвучку аватаром
  const [message, setMessage] = useState();            // текущее проигрываемое сообщение (первое из очереди)
  const [loading, setLoading] = useState(false);       // true, пока ждём ответ от Oylan + TTS
  const [cameraZoomed, setCameraZoomed] = useState(false);  // приближена ли камера к аватару
  const [performanceMetrics, setPerformanceMetrics] = useState(null); // замеры времени (STT/LLM/TTS)
  const [sttTime, setSttTime] = useState(0);           // время распознавания речи (приходит из useMangiSozSTT)
  const [chatHistory, setChatHistory] = useState([]);  // вся история диалога для панели ChatHistory

  // ==========================================================================
  // chat() — ГЛАВНАЯ ФУНКЦИЯ: обрабатывает один вопрос пользователя
  //
  // Аргументы:
  //   message      — текст вопроса (набранный или распознанный из речи)
  //   userLanguage — выбранный язык ('kk' | 'ru' | 'en')
  //   voiceSttTime — время STT в секундах, если вопрос пришёл с микрофона
  //                  (нужно только для панели метрик)
  // ==========================================================================
  const chat = async (message, userLanguage = language, voiceSttTime = null) => {
    setLoading(true);
    setError(null);

    // Записываем вопрос пользователя в историю диалога (левая панель)
    const userMessage = {
      role: 'user',
      text: message,
      timestamp: new Date().toISOString()
    };
    setChatHistory(prev => [...prev, userMessage]);

    // Готовим объект метрик — время каждого шага пайплайна
    const startTime = performance.now();
    const currentSttTime = voiceSttTime !== null ? voiceSttTime : sttTime;

    const metrics = {
      totalTime: 0,      // общее время от отправки до готового аудио
      oylanTime: 0,      // время ответа Oylan LLM
      mangiSozTime: 0,   // время синтеза речи MangiSoz TTS
      sttTime: parseFloat(currentSttTime) || 0, // время распознавания речи
      audioDuration: 0   // примерная длительность озвучки
    };

    try {
      // ======================================================================
      // ШАГ 1. Запрос к Oylan LLM API — получаем текстовый ответ
      // ======================================================================
      const oylanStartTime = performance.now();

      // API интеракций Oylan принимает JSON с полем `content` (текст вопроса).
      // Язык ответа и краткость заданы в системных инструкциях ассистента
      // НА СТОРОНЕ Oylan, поэтому per-request `context` не отправляем —
      // на этом эндпоинте он вызывает ошибку 500.
      const hintedContent = `${message}`.trim();
      const oylanBody = JSON.stringify({ content: hintedContent });

      // Сервер Oylan периодически отвечает 500 независимо от формата запроса,
      // поэтому делаем до 5 попыток с нарастающей паузой (0.5с, 1с, 1.5с...)
      let response;
      const maxAttempts = 5;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        response = await fetch(OYLAN_API_URL, {
          method: "POST",
          headers: {
            "Authorization": `Api-Key ${OYLAN_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: oylanBody
        });

        if (response.ok) break; // успех — выходим из цикла попыток

        console.warn(`Oylan API: попытка ${attempt}/${maxAttempts} завершилась со статусом ${response.status}`);
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        }
      }

      const oylanEndTime = performance.now();
      metrics.oylanTime = ((oylanEndTime - oylanStartTime) / 1000).toFixed(2);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Ошибка Oylan API! статус: ${response.status}, детали: ${errorText}`);
      }

      const data = await response.json();

      // Текст ответа лежит в data.response.content
      let responseText = data.response?.content || "No response";
      const rawResponseText = responseText;

      // ======================================================================
      // ШАГ 2. ОЧИСТКА ОТВЕТА
      // Модель может вернуть служебные рассуждения в тегах <think>...</think>
      // и англоязычный "поток мыслей". Всё это нужно вырезать, оставив только
      // финальный ответ для пользователя.
      // ======================================================================

      // 2.1. Если есть закрывающий </think> — берём только то, что ПОСЛЕ него
      //      (это и есть финальный ответ модели)
      if (responseText.includes('</think>')) {
        const parts = responseText.split('</think>');
        responseText = parts[parts.length - 1].trim();
      } else if (responseText.includes('<think>')) {
        // Тег открыт, но не закрыт: выбрасываем тег, оставляем текст после него
        responseText = responseText.split('<think>').pop().trim();
      }

      // 2.2. Удаляем оставшиеся одиночные теги
      responseText = responseText.replace(/<\/?think[^>]*>/gi, '');
      responseText = responseText.replace(/\[?\/?думаю\]?/gi, '');

      // 2.3. Удаляем типичные англоязычные обороты "размышления вслух"
      //      ("Okay, let me think...", "The user wrote..." и т.п.)
      responseText = responseText.replace(/^(Okay|Alright|Let me|I need to|First|So|Well|The user wrote|It translates to|I should),?\s+[\s\S]*?(\n\n[А-ЯӘҒҚҢӨҰҮҺІа-яәғқңөұүһі]|\n\n[A-Z][a-z]|$)/gi, '$2');
      responseText = responseText.replace(/^.*?(Let me think|I should|I need to|The user|It translates).*?\n/gim, '');
      responseText = responseText.replace(/^.*?which is in (Kazakh|Russian|English).*?\n/gim, '');

      // 2.4. Удаляем строки-маркеры рассуждений
      responseText = responseText.replace(/^(Thinking:|Analysis:|Plan:|Step \d+:).*$/gim, '');

      // 2.5. Удаляем служебные префиксы ("Answer:", "Response:"...)
      responseText = responseText.replace(/^(continuation|answer|response|reply|result)\.?\s*/i, '');
      responseText = responseText.replace(/^(Continuation|Answer|Response|Reply|Result):\s*/gim, '');

      // 2.6. Удаляем маркеры языка в начале ("қазақша", "русский"...)
      responseText = responseText.replace(/^(қазақша|english|русский|kazakh|russian)\s*\n*/gi, '');

      // 2.7. Схлопываем лишние переносы строк и пробелы
      responseText = responseText.replace(/\n\s*\n\s*\n+/g, '\n\n');
      responseText = responseText.trim();

      // 2.8. Срезаем "мусорные" символы в начале (случайные латинские/китайские
      //      символы до начала осмысленного текста)
      responseText = responseText.replace(/^[^A-Za-zА-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІі]+/u, '');

      // ======================================================================
      // ШАГ 3. ФИЛЬТРАЦИЯ ПРЕДЛОЖЕНИЙ ПО ЯЗЫКУ
      // Для казахского/русского оставляем только предложения, где кириллицы
      // больше, чем латиницы — так отсекаем "протёкшие" английские рассуждения.
      // ======================================================================
      const sentences = responseText.split(/(?<=[.!?])\s+/).filter(Boolean);

      if (userLanguage === 'kk' || userLanguage === 'ru') {
        const cyrillicSentences = sentences.filter(s => {
          const cyrillicLetters = (s.match(/[А-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІі]/g) || []).length;
          const latinLetters = (s.match(/[A-Za-z]/g) || []).length;
          const endsWithPunctuation = /[.!?]$/.test(s.trim());
          // Берём только "преимущественно кириллические" И завершённые предложения
          return cyrillicLetters > latinLetters && endsWithPunctuation;
        });

        if (cyrillicSentences.length > 0) {
          // Есть нормальные кириллические предложения — берём максимум 3
          const maxSentences = 3;
          const completeSentences = cyrillicSentences.slice(0, maxSentences);
          responseText = completeSentences.join(' ').trim();
          if (cyrillicSentences.length > maxSentences) {
            responseText += '...';
          }
        } else if (sentences.length > 0) {
          // Кириллических предложений нет, но текст есть —
          // берём самое длинное предложение (лучше, чем ничего)
          const longest = sentences.reduce((a, b) => (b.length > a.length ? b : a), sentences[0]);
          responseText = longest.trim();
        } else {
          // Вообще нет предложений — вежливая заглушка
          responseText = userLanguage === 'kk'
            ? 'Кешіріңіз, мен сұрағыңызды түсінбедім. Басқаша қойып көріңіз.'
            : userLanguage === 'ru'
            ? 'Извините, я не понял ваш вопрос. Попробуйте переформулировать.'
            : 'Sorry, I did not understand your question. Please try rephrasing.';
        }
      }

      // Определяем фактический язык очищенного ответа — им и будем озвучивать
      let detectedLang = detectLanguage(responseText) || userLanguage;

      // ======================================================================
      // ШАГ 4. ПРОВЕРКА КАЧЕСТВА: не остался ли ответ "потоком мыслей",
      // не пустой ли он, не обрезан ли — если да, подставляем заглушку
      // ======================================================================
      const thinkingIndicators = /\b(then|first|next|after|but wait|maybe|should i|perhaps|also|finally|wait|oh)\b.*\b(the|a|an|to|for|with|from)\b/i;
      // Не считаем "мыслями", если уже есть хотя бы одно предложение
      const isStillThinking = detectedLang === 'en' && userLanguage !== 'en' && thinkingIndicators.test(responseText) && (!sentences || sentences.length === 0);

      const hasOrphanThink = rawResponseText.includes('<think>') && !rawResponseText.includes('</think>');
      const hasCyrillicAfterClean = /[А-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(responseText);
      const looksTruncated = !hasCyrillicAfterClean && (responseText.trim().startsWith('*') || responseText.trim().length < 15);

      if (!responseText || responseText.length < 5 || isStillThinking || looksTruncated) {
        // Два варианта заглушки: дружелюбное приветствие (если модель "не
        // договорила" из-за незакрытого <think>) или сообщение об ошибке
        const friendlyFallback = userLanguage === 'kk'
          ? 'Сәлем! Сізге қалай көмектесе аламын?'
          : userLanguage === 'ru'
          ? 'Привет! Чем могу помочь?'
          : 'Hi! How can I help you?';
        const errorFallback = userLanguage === 'kk'
          ? 'Кешіріңіз, жауап беру мүмкін болмады. Сұрағыңызды қайталап көріңіз.'
          : userLanguage === 'ru'
          ? 'Извините, не смог ответить. Попробуйте переформулировать вопрос.'
          : 'Sorry, could not respond. Please try rephrasing your question.';

        // Спец-случай: если вопрос был про квадратный корень, а модель
        // "задумалась" — считаем корень сами, чтобы не терять ответ
        const mentionsRoot = /(түбір|root|sqrt)/i.test(message || '');
        const numMatch = (message || '').match(/-?\d+(\.\d+)?/);
        let mathFallback = null;
        if (isStillThinking && mentionsRoot && numMatch) {
          const num = parseFloat(numMatch[0]);
          const root = Math.sqrt(Math.abs(num));
          mathFallback = userLanguage === 'kk'
            ? `${num} санының түбірі ${root}.`
            : userLanguage === 'ru'
            ? `Квадратный корень из ${num} равен ${root}.`
            : `The square root of ${num} is ${root}.`;
        }

        responseText = mathFallback || (hasOrphanThink ? friendlyFallback : errorFallback);
        // Заглушка написана на языке пользователя — озвучиваем тем же языком
        detectedLang = userLanguage;
      }

      // ======================================================================
      // ШАГ 5. ОГРАНИЧЕНИЕ ДЛИНЫ (~150 слов), чтобы озвучка не была слишком
      // долгой. Стараемся резать по границе предложения.
      // ======================================================================
      const maxWords = 150;
      const words = responseText.split(/\s+/).filter(word => word.length > 0);

      if (words.length > maxWords) {
        const truncatedWords = words.slice(0, maxWords);
        let truncatedText = truncatedWords.join(' ');

        // Ищем последнюю точку/восклицательный/вопросительный знак
        const lastPeriod = truncatedText.lastIndexOf('.');
        const lastExclamation = truncatedText.lastIndexOf('!');
        const lastQuestion = truncatedText.lastIndexOf('?');
        const lastSentenceEnd = Math.max(lastPeriod, lastExclamation, lastQuestion);

        // Режем по предложению, только если оно не в первой половине текста
        // (иначе потеряли бы слишком много)
        if (lastSentenceEnd > 0 && lastSentenceEnd > truncatedText.length * 0.5) {
          responseText = truncatedText.substring(0, lastSentenceEnd + 1);
        } else {
          responseText = truncatedText;
          if (!responseText.match(/[.!?]$/)) {
            responseText += '...';
          }
        }
      }

      // ======================================================================
      // ШАГ 6. СИНТЕЗ РЕЧИ — MangiSoz TTS (текст → аудиофайл)
      // ======================================================================
      const ttsStartTime = performance.now();

      // TTS принимает form-urlencoded: текст, язык и голос (женский/мужской)
      const ttsParams = new URLSearchParams();
      ttsParams.append('text', responseText);
      ttsParams.append('lang', detectedLang);   // 'kk', 'ru' или 'en'
      ttsParams.append('speaker', voiceGender); // 'female' или 'male'

      const ttsResponse = await fetch(MANGISOZ_TTS_API_URL, {
        method: "POST",
        headers: {
          "X-API-Key": MANGISOZ_TTS_API_KEY,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: ttsParams.toString()
      });

      const ttsEndTime = performance.now();
      metrics.mangiSozTime = ((ttsEndTime - ttsStartTime) / 1000).toFixed(2);

      if (!ttsResponse.ok) {
        const errorText = await ttsResponse.text();
        throw new Error(`Ошибка MangiSoz TTS: ${ttsResponse.status} - ${errorText}`);
      }

      // Ответ TTS — бинарные аудиоданные. Оборачиваем их в blob-URL,
      // который можно напрямую скормить <audio> (эффективнее, чем base64)
      const audioBlob = await ttsResponse.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      // ======================================================================
      // ШАГ 7. ЛИПСИНК И ПУБЛИКАЦИЯ СООБЩЕНИЯ
      // ======================================================================

      // Оцениваем длительность речи: ~150 слов в минуту
      const wordCount = responseText.split(/\s+/).length;
      const estimatedDuration = (wordCount / 150) * 60;
      metrics.audioDuration = estimatedDuration.toFixed(2);

      // Данные движения губ для аватара
      const lipsync = generateLipsync(responseText, estimatedDuration);

      // Ответ ассистента — в историю диалога
      const aiMessage = {
        role: 'assistant',
        text: responseText,
        timestamp: new Date().toISOString()
      };
      setChatHistory(prev => [...prev, aiMessage]);

      // Финальные метрики
      const endTime = performance.now();
      metrics.totalTime = ((endTime - startTime) / 1000).toFixed(2);
      setPerformanceMetrics(metrics);

      // Сообщение для аватара: он проиграет аудио, подвигает губами
      // и покажет текст на экране
      const messageWithAudio = {
        id: Date.now() + Math.random(), // уникальный ID — заставляет Avatar выбрать новую случайную анимацию
        text: responseText,
        audioUrl: audioUrl,
        useTTS: true,
        animation: "Talking_1",       // анимация по умолчанию (Avatar заменит её случайной из пула)
        facialExpression: "smile",    // выражение лица
        lipsync: lipsync,
        estimatedDuration: estimatedDuration
      };

      setMessages((messages) => [...messages, messageWithAudio]);
      setLoading(false);

    } catch (err) {
      // Любая ошибка пайплайна: показываем её текст через аватара (без аудио)
      console.error('Ошибка чата:', err);
      setError(err.message);

      const fallbackResponse = {
        id: Date.now() + Math.random(),
        text: userLanguage === 'kk'
          ? `Кешіріңіз, қате орын алды: ${err.message}`
          : userLanguage === 'ru'
          ? `Извините, произошла ошибка: ${err.message}`
          : `Sorry, an error occurred: ${err.message}`,
        audio: null,
        useTTS: false,
        animation: "Idle",
        facialExpression: "sad",
        lipsync: null
      };

      setMessages((messages) => [...messages, fallbackResponse]);
    } finally {
      setLoading(false);
    }
  };

  // Вызывается аватаром, когда аудио сообщения доиграло:
  // убираем сообщение из очереди, чтобы началось следующее (если есть)
  const onMessagePlayed = () => {
    setMessages((messages) => messages.slice(1));
  };

  // Экстренная остановка: очищаем всю очередь — аватар замолкает
  const stopSpeaking = () => {
    setMessages([]);
  };

  // --------------------------------------------------------------------------
  // showGreeting — озвучить произвольную фразу-приветствие БЕЗ запроса к LLM.
  // Используется, например, для приветствия при простое.
  // Путь короче: текст → TTS → сообщение в очередь.
  // --------------------------------------------------------------------------
  const showGreeting = async (greetingText, greetingLanguage = language) => {
    // Не перебиваем аватара, если он уже говорит или думает
    if (loading || message) {
      return;
    }

    try {
      const ttsParams = new URLSearchParams();
      ttsParams.append('text', greetingText);
      ttsParams.append('lang', greetingLanguage);
      ttsParams.append('speaker', voiceGender);

      const ttsResponse = await fetch(MANGISOZ_TTS_API_URL, {
        method: "POST",
        headers: {
          "X-API-Key": MANGISOZ_TTS_API_KEY,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: ttsParams.toString()
      });

      if (!ttsResponse.ok) {
        throw new Error('TTS не смог озвучить приветствие');
      }

      const audioBlob = await ttsResponse.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      const wordCount = greetingText.split(/\s+/).length;
      const estimatedDuration = (wordCount / 150) * 60;
      const lipsync = generateLipsync(greetingText, estimatedDuration);

      const greetingMessage = {
        id: Date.now() + Math.random(),
        text: greetingText,
        audioUrl: audioUrl,
        lipsync: lipsync,
        animation: "Talking_1",
        facialExpression: "smile",
        estimatedDuration: estimatedDuration
      };

      setMessages((messages) => [...messages, greetingMessage]);

    } catch (err) {
      console.error('Не удалось показать приветствие:', err);
    }
  };

  // Следим за очередью: текущее сообщение — всегда первое в списке
  useEffect(() => {
    if (messages.length > 0) {
      setMessage(messages[0]);
    } else {
      setMessage(null);
    }
  }, [messages]);

  // Раздаём состояние и функции всем компонентам через контекст
  return (
    <ChatContext.Provider
      value={{
        chat,               // отправить вопрос
        message,            // текущее проигрываемое сообщение
        onMessagePlayed,    // колбэк "аудио доиграло"
        stopSpeaking,       // остановить речь
        showGreeting,       // озвучить приветствие
        loading,            // идёт ли обработка
        cameraZoomed,       // состояние зума камеры
        setCameraZoomed,
        language,           // текущий язык
        setLanguage,
        voiceGender,        // пол голоса TTS
        setVoiceGender,
        performanceMetrics, // метрики последнего запроса
        setSttTime,         // сеттер времени STT (вызывает голосовой ввод)
        chatHistory,        // вся история диалога
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

// Хук доступа к контексту чата. Бросает понятную ошибку, если компонент
// используется вне <ChatProvider>
export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error("useChat должен использоваться внутри ChatProvider");
  }
  return context;
};
