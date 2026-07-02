// ============================================================================
// useMangiSozSTT.jsx — ХУК РАСПОЗНАВАНИЯ РЕЧИ (Speech-To-Text)
// ----------------------------------------------------------------------------
// Отвечает за голосовой ввод. Полный цикл:
//
//   1. Запрашиваем доступ к микрофону (getUserMedia)
//   2. Записываем звук через MediaRecorder
//   3. Параллельно анализируем громкость (Web Audio API) — для визуализации
//      и автоматической остановки записи после 2 секунд тишины
//   4. Конвертируем запись в WAV (см. utils/audioConverter.js)
//   5. Отправляем WAV на MangiSoz STT API — получаем текст
//   6. Если включён режим авто-отправки — текст сразу уходит в чат
//
// Хук используется компонентом VoiceRecognition.jsx (кнопка микрофона).
// ============================================================================
import { useState, useEffect, useRef, useCallback } from 'react';
import { convertToWav } from '../utils/audioConverter';

// Настройки MangiSoz STT API (облачное распознавание речи, mangisoz.nu.edu.kz).
// Ключ берётся из .env (см. .env.example в корне проекта) — в git не попадает.
const MANGISOZ_STT_API_URL = "https://mangisoz.nu.edu.kz/backend/api/v1/stt/transcribe";
const MANGISOZ_STT_API_KEY = import.meta.env.VITE_MANGISOZ_STT_API_KEY;

if (!MANGISOZ_STT_API_KEY) {
    console.error('⚠️ Не задан VITE_MANGISOZ_STT_API_KEY — скопируйте .env.example в .env и впишите ключи.');
}

export const useMangiSozSTT = (language = 'kk') => {
    // --- Состояние, которое видит UI ---
    const [isListening, setIsListening] = useState(false);   // идёт ли запись
    const [transcript, setTranscript] = useState('');        // распознанный текст
    const [isSupported, setIsSupported] = useState(true);    // поддерживает ли браузер запись
    const [hasPermission, setHasPermission] = useState(false); // дан ли доступ к микрофону
    const [volume, setVolume] = useState(0);                 // текущая громкость (для анимации)
    const [lastSpeechTime, setLastSpeechTime] = useState(null); // время последней речи (для таймера тишины)
    const [autoSendEnabled, setAutoSendEnabled] = useState(true); // авто-отправка после распознавания
    const [isPaused, setIsPaused] = useState(false);          // пауза (пока аватар отвечает)
    const [isProcessing, setIsProcessing] = useState(false);  // идёт ли запрос к STT API

    // --- Внутренние ссылки (не вызывают перерисовку) ---
    const mediaRecorderRef = useRef(null);      // объект записи
    const mediaStreamRef = useRef(null);        // поток с микрофона
    const audioChunksRef = useRef([]);          // накопленные куски аудио
    const audioContextRef = useRef(null);       // Web Audio контекст (анализ громкости)
    const analyserRef = useRef(null);           // анализатор частот
    const animationFrameRef = useRef(null);     // цикл обновления громкости
    const silenceTimeoutRef = useRef(null);     // таймер тишины
    const onAutoSendRef = useRef(null);         // колбэк авто-отправки (задаёт VoiceRecognition)
    const recordingStartTimeRef = useRef(null); // время начала записи

    // Проверяем, что браузер умеет записывать звук
    const checkSupport = useCallback(() => {
        const hasMediaDevices = !!navigator.mediaDevices?.getUserMedia;
        const hasMediaRecorder = !!window.MediaRecorder;
        setIsSupported(hasMediaDevices && hasMediaRecorder);
        return hasMediaDevices && hasMediaRecorder;
    }, []);

    // --------------------------------------------------------------------------
    // transcribeAudio — отправляет WAV-файл на MangiSoz STT, возвращает
    // { text: распознанный_текст, sttTime: время_в_секундах }
    // --------------------------------------------------------------------------
    const transcribeAudio = async (audioBlob) => {
        try {
            setIsProcessing(true);

            // API принимает multipart/form-data: файл в поле 'audio' + язык
            const formData = new FormData();
            formData.append('audio', audioBlob, 'audio.wav');
            formData.append('language', 'auto'); // язык определяется автоматически

            const sttStartTime = performance.now();
            const response = await fetch(
                MANGISOZ_STT_API_URL,
                {
                    method: "POST",
                    headers: {
                        "X-API-Key": MANGISOZ_STT_API_KEY
                        // Content-Type НЕ ставим вручную: браузер сам добавит
                        // multipart-заголовок с правильным boundary
                    },
                    body: formData
                }
            );
            const sttEndTime = performance.now();
            const sttTimeSeconds = ((sttEndTime - sttStartTime) / 1000).toFixed(2);

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Ошибка MangiSoz STT: ${response.status} - ${errorText}`);
            }

            const data = await response.json();

            // Название поля с текстом в ответе может отличаться —
            // перебираем известные варианты
            const transcribedText = data.transcription_text || data.text || data.transcript || data.transcription || data.result || '';

            if (!transcribedText) {
                console.error('Не найден текст в ответе STT. Полный ответ:', JSON.stringify(data, null, 2));
            }

            return { text: transcribedText.trim(), sttTime: sttTimeSeconds };

        } catch (error) {
            console.error('Ошибка распознавания:', error);
            throw error;
        } finally {
            setIsProcessing(false);
        }
    };

    // --------------------------------------------------------------------------
    // initializeAudioAnalysis — запрашивает микрофон и настраивает анализ
    // громкости (нужен для анимации кнопки и детекции тишины)
    // --------------------------------------------------------------------------
    const initializeAudioAnalysis = useCallback(async () => {
        try {
            if (!checkSupport()) {
                console.error('MediaRecorder или getUserMedia не поддерживаются браузером');
                return false;
            }

            // Запрашиваем доступ к микрофону с настройками под распознавание речи
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,  // подавление эха
                    noiseSuppression: true,  // шумоподавление
                    autoGainControl: true,   // автоусиление
                    sampleRate: 16000,       // 16 кГц — стандарт для распознавания речи
                    channelCount: 1          // моно
                }
            });

            mediaStreamRef.current = stream;
            setHasPermission(true);

            // Web Audio API: подключаем микрофон к анализатору частот,
            // чтобы в реальном времени считать среднюю громкость
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const analyser = audioContext.createAnalyser();
            const microphone = audioContext.createMediaStreamSource(stream);

            analyser.fftSize = 256;
            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);

            microphone.connect(analyser);

            audioContextRef.current = audioContext;
            analyserRef.current = analyser;

            // Бесконечный цикл (через requestAnimationFrame):
            // читаем громкость → обновляем state → детектируем речь
            const updateVolume = () => {
                if (analyserRef.current && isListening) {
                    analyserRef.current.getByteFrequencyData(dataArray);
                    const average = dataArray.reduce((a, b) => a + b) / bufferLength;
                    setVolume(average);

                    // Громкость выше порога = человек говорит
                    if (average > 20) {
                        setLastSpeechTime(Date.now());
                    }
                }
                animationFrameRef.current = requestAnimationFrame(updateVolume);
            };

            updateVolume();
            return true;

        } catch (error) {
            console.error('Доступ к микрофону не получен:', error);
            setHasPermission(false);
            return false;
        }
    }, [isListening, checkSupport]);

    // --------------------------------------------------------------------------
    // startListening — НАЧАТЬ ЗАПИСЬ (вызывается кнопкой микрофона)
    // --------------------------------------------------------------------------
    const startListening = useCallback(async () => {
        if (!isSupported) {
            alert('Запись звука не поддерживается в этом браузере.');
            return;
        }

        // Если предыдущая запись ещё активна — останавливаем её
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Первый запуск: запрашиваем микрофон
        if (!hasPermission || !mediaStreamRef.current) {
            const success = await initializeAudioAnalysis();
            if (!success) return;
        }

        try {
            audioChunksRef.current = [];

            // Низкий битрейт — меньше размер файла, быстрее загрузка на сервер
            const options = {
                audioBitsPerSecond: 16000
            };

            // Выбираем первый поддерживаемый браузером формат записи.
            // WAV предпочтительнее, но большинство браузеров дадут webm/opus —
            // тогда конвертируем в WAV сами (audioConverter.js)
            const mimeTypes = [
                'audio/wav',
                'audio/wave',
                'audio/webm;codecs=opus',
                'audio/webm',
                'audio/ogg;codecs=opus',
                'audio/ogg'
            ];

            for (const mimeType of mimeTypes) {
                if (MediaRecorder.isTypeSupported(mimeType)) {
                    options.mimeType = mimeType;
                    break;
                }
            }

            const mediaRecorder = new MediaRecorder(mediaStreamRef.current, options);
            mediaRecorderRef.current = mediaRecorder;

            // Копим куски аудио по мере записи
            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            // Запись остановлена (вручную или по тишине) → конвертация → STT
            mediaRecorder.onstop = async () => {
                if (audioChunksRef.current.length === 0) {
                    setTranscript('');
                    return;
                }

                const recordingDuration = Date.now() - recordingStartTimeRef.current;

                // Слишком короткие записи (<0.5с) — скорее всего случайный клик
                if (recordingDuration < 500) {
                    setTranscript('');
                    return;
                }

                // Склеиваем куски в один аудиофайл
                const audioBlob = new Blob(audioChunksRef.current, { type: options.mimeType || 'audio/webm' });

                try {
                    // Конвертируем в WAV — формат, который принимает STT API
                    const wavBlob = await convertToWav(audioBlob);

                    // Распознаём речь
                    const result = await transcribeAudio(wavBlob);
                    const transcribedText = result.text;
                    const sttTimeValue = result.sttTime;

                    if (transcribedText) {
                        setTranscript(transcribedText);
                        setLastSpeechTime(Date.now());

                        // Режим авто-отправки: распознанный текст сразу уходит в чат
                        if (autoSendEnabled && onAutoSendRef.current) {
                            onAutoSendRef.current(transcribedText.trim(), sttTimeValue);
                            setTranscript('');
                        }
                    }
                } catch (error) {
                    console.error('Не удалось распознать аудио:', error);
                    setTranscript('');
                }

                audioChunksRef.current = [];
            };

            recordingStartTimeRef.current = Date.now();
            setLastSpeechTime(Date.now());
            mediaRecorder.start();
            setIsListening(true);

            // ------------------------------------------------------------------
            // Детекция тишины: проверяем громкость каждые 100 мс.
            // 2 секунды тишины подряд → автоматически останавливаем запись.
            // ------------------------------------------------------------------
            let lastCheck = Date.now();
            const checkSilence = () => {
                if (mediaRecorderRef.current?.state !== 'recording' || !analyserRef.current) {
                    return;
                }

                const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
                analyserRef.current.getByteFrequencyData(dataArray);
                const average = dataArray.reduce((a, b) => a + b) / dataArray.length;

                // Порог 30 — выше, чем для детекции речи, чтобы игнорировать фоновый шум
                if (average > 30) {
                    // Речь продолжается — сбрасываем таймер тишины
                    lastCheck = Date.now();
                } else if (Date.now() - lastCheck > 2000) {
                    // 2 секунды тишины. Проверяем, достаточно ли длинная запись
                    const recordingDuration = Date.now() - recordingStartTimeRef.current;

                    if (recordingDuration < 2000) {
                        // Запись короче 2с — считаем ложным срабатыванием, выбрасываем
                        if (mediaRecorderRef.current?.state === 'recording') {
                            mediaRecorderRef.current.stop();
                            audioChunksRef.current = []; // чистим, чтобы не отправлять в STT
                        }
                        setIsListening(false);
                        return;
                    }

                    // Нормальная запись — останавливаем, дальше сработает onstop
                    if (mediaRecorderRef.current?.state === 'recording') {
                        mediaRecorderRef.current.stop();
                    }
                    return;
                }

                // Следующая проверка через 100 мс
                setTimeout(checkSilence, 100);
            };

            // Первую проверку откладываем на 1с — даём время начать говорить
            setTimeout(checkSilence, 1000);

        } catch (error) {
            console.error('Не удалось начать запись:', error);
            setIsListening(false);
        }
    }, [isSupported, hasPermission, autoSendEnabled, initializeAudioAnalysis]);

    // Остановить запись вручную
    const stopListening = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }

        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
        }

        setIsListening(false);
        setVolume(0);
    }, []);

    // Очистить распознанный текст
    const clearTranscript = useCallback(() => {
        setTranscript('');
        if (silenceTimeoutRef.current) {
            clearTimeout(silenceTimeoutRef.current);
            silenceTimeoutRef.current = null;
        }
    }, []);

    // Зарегистрировать колбэк авто-отправки (вызывает VoiceRecognition)
    const setAutoSendCallback = useCallback((callback) => {
        onAutoSendRef.current = callback;
    }, []);

    // Включить/выключить авто-отправку
    const toggleAutoSend = useCallback(() => {
        setAutoSendEnabled(prev => !prev);
        if (!autoSendEnabled && silenceTimeoutRef.current) {
            clearTimeout(silenceTimeoutRef.current);
            silenceTimeoutRef.current = null;
        }
    }, [autoSendEnabled]);

    // Пауза: используется, пока аватар отвечает, чтобы микрофон
    // не записывал голос самого аватара
    const pauseListening = useCallback(() => {
        if (mediaRecorderRef.current && isListening) {
            stopListening();
            setIsPaused(true);
        }
    }, [isListening, stopListening]);

    // Возобновить запись после паузы
    const resumeListening = useCallback(() => {
        if (isPaused && !isListening) {
            setIsPaused(false);
            startListening();
        }
    }, [isPaused, isListening, startListening]);

    // Полная остановка со сбросом состояния (кнопка "Стоп")
    const forceStop = useCallback(() => {
        stopListening();
        setIsPaused(false);
        setTranscript('');
        if (silenceTimeoutRef.current) {
            clearTimeout(silenceTimeoutRef.current);
            silenceTimeoutRef.current = null;
        }
    }, [stopListening]);

    // Отправить распознанный текст немедленно, не дожидаясь тишины
    const sendNow = useCallback(() => {
        const currentTranscript = transcript.trim();
        if (currentTranscript && onAutoSendRef.current) {
            if (silenceTimeoutRef.current) {
                clearTimeout(silenceTimeoutRef.current);
                silenceTimeoutRef.current = null;
            }
            onAutoSendRef.current(currentTranscript);
            setTranscript('');
            stopListening();
        }
    }, [transcript, stopListening]);

    // Очистка ресурсов при размонтировании компонента:
    // останавливаем запись, освобождаем микрофон, закрываем аудиоконтекст
    useEffect(() => {
        return () => {
            if (mediaRecorderRef.current) {
                mediaRecorderRef.current.stop();
            }
            if (mediaStreamRef.current) {
                mediaStreamRef.current.getTracks().forEach(track => track.stop());
            }
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
            if (silenceTimeoutRef.current) {
                clearTimeout(silenceTimeoutRef.current);
            }
            if (audioContextRef.current) {
                audioContextRef.current.close();
            }
        };
    }, []);

    return {
        isListening,
        transcript,
        interimTranscript: '', // MangiSoz STT не отдаёт промежуточные результаты
        isSupported,
        hasPermission,
        volume,
        lastSpeechTime,
        autoSendEnabled,
        isPaused,
        isProcessing,
        startListening,
        stopListening,
        clearTranscript,
        setAutoSendCallback,
        toggleAutoSend,
        pauseListening,
        resumeListening,
        forceStop,
        sendNow,
    };
};
