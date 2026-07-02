// ============================================================================
// VoiceRecognition.jsx — КНОПКА МИКРОФОНА И ИНДИКАЦИЯ ГОЛОСОВОГО ВВОДА
// ----------------------------------------------------------------------------
// Визуальная обёртка над хуком useMangiSozSTT (вся логика записи и
// распознавания — там). Этот компонент отвечает за:
//   - кнопку микрофона (пульсирует в такт громкости голоса)
//   - индикаторы состояния: "Слушаю...", "Обработка...", "Пауза", "Нет доступа"
//   - предпросмотр распознанного текста
//   - кнопку мгновенной отправки (зелёная стрелка)
//   - прогресс-бар авто-отправки (2 секунды тишины)
//
// forwardRef: родитель (ClassroomUI) получает управление микрофоном через
// ref — pauseListening/forceStop, чтобы глушить запись, пока аватар говорит.
// ============================================================================
import { useEffect, useState } from 'react';
import { useMangiSozSTT } from '../hooks/useMangiSozSTT';

import { forwardRef, useImperativeHandle } from 'react';

export const VoiceRecognition = forwardRef(({ onTranscript, onAutoSend, isActive, onToggle, language = 'kk' }, ref) => {
    // Вся логика записи/распознавания — в хуке useMangiSozSTT
    const {
        isListening,
        transcript,
        interimTranscript,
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
    } = useMangiSozSTT(language);

    // Открываем родителю (ClassroomUI) методы управления через ref
    useImperativeHandle(ref, () => ({
        pauseListening,
        resumeListening,
        forceStop,
        isListening,
        isPaused,
    }), [pauseListening, resumeListening, forceStop, isListening, isPaused]);

    // Регистрируем колбэк авто-отправки в хуке
    useEffect(() => {
        if (onAutoSend) {
            setAutoSendCallback(onAutoSend);
        }
    }, [onAutoSend, setAutoSendCallback]);

    // Ручной режим (авто-отправка выключена): распознанный текст
    // отдаём родителю, он положит его в поле ввода
    useEffect(() => {
        if (transcript.trim() && onTranscript && !autoSendEnabled) {
            onTranscript(transcript.trim());
            clearTranscript();
        }
    }, [transcript, onTranscript, clearTranscript, autoSendEnabled]);

    // Клик по кнопке микрофона: старт/стоп записи
    const handleToggle = async () => {
        if (isListening) {
            stopListening();
            onToggle?.(false);
        } else {
            await startListening();
            onToggle?.(true);
        }
    };

    // Интенсивность анимации кнопки зависит от громкости голоса
    const volumeIntensity = Math.min(volume / 50, 1);
    const pulseScale = 1 + volumeIntensity * 0.3;

    // Обратный отсчёт до авто-отправки (2 секунды тишины)
    const [silenceCountdown, setSilenceCountdown] = useState(0);

    useEffect(() => {
        if (isListening && lastSpeechTime && autoSendEnabled) {
            const interval = setInterval(() => {
                const timeSinceLastSpeech = Date.now() - lastSpeechTime;
                const remainingTime = Math.max(0, 2000 - timeSinceLastSpeech);
                setSilenceCountdown(remainingTime);

                if (remainingTime === 0) {
                    clearInterval(interval);
                }
            }, 100);

            return () => clearInterval(interval);
        } else {
            setSilenceCountdown(0);
        }
    }, [isListening, lastSpeechTime, autoSendEnabled]);

    // Браузер не умеет записывать звук — показываем заглушку вместо кнопки
    if (!isSupported) {
        return (
            <div className="flex items-center space-x-2 text-gray-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L18.364 5.636M5.636 18.364L18.364 5.636" />
                </svg>
                <span className="text-sm">Voice not supported</span>
            </div>
        );
    }

    return (
        <div className="flex items-center space-x-2">
            {/* ===== Кнопка микрофона ===== */}
            <div className="relative">
                <button
                    onClick={handleToggle}
                    // Цвет: красный = запись идёт, синий = готов, серый = нет доступа
                    className={`relative p-3 rounded-full transition-all duration-300 ${isListening
                        ? 'bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/50'
                        : hasPermission
                            ? 'bg-blue-500 hover:bg-blue-600'
                            : 'bg-gray-500 hover:bg-gray-600'
                        }`}
                    style={{
                        // Кнопка "дышит" в такт громкости голоса
                        transform: isListening ? `scale(${pulseScale})` : 'scale(1)',
                    }}
                    title={isListening ? 'Stop Voice Recognition' : 'Start Voice Recognition'}
                >
                    {/* Иконка микрофона */}
                    <svg
                        className="w-5 h-5 text-white"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                        />
                    </svg>

                    {/* Красная точка — индикатор записи */}
                    {isListening && (
                        <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-400 rounded-full animate-pulse"></div>
                    )}
                </button>

                {/* Расходящиеся круги вокруг кнопки, когда пользователь говорит */}
                {isListening && volumeIntensity > 0.1 && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div
                            className="absolute w-16 h-16 border-2 border-red-300 rounded-full opacity-60 animate-ping"
                            style={{
                                animationDuration: `${Math.max(0.8 - volumeIntensity * 0.3, 0.3)}s`,
                            }}
                        ></div>
                        <div
                            className="absolute w-20 h-20 border border-red-200 rounded-full opacity-40 animate-ping"
                            style={{
                                animationDuration: `${Math.max(1.2 - volumeIntensity * 0.4, 0.5)}s`,
                                animationDelay: '0.2s',
                            }}
                        ></div>
                    </div>
                )}
            </div>

            {/* ===== Кнопка мгновенной отправки (не ждать тишины) ===== */}
            {isListening && (transcript.trim() || interimTranscript.trim()) && (
                <button
                    onClick={sendNow}
                    className="p-3 bg-green-500 hover:bg-green-600 rounded-full transition-all duration-300 shadow-lg shadow-green-500/30"
                    title={language === 'kk' ? 'Қазір жіберу' : 'Send now'}
                >
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                </button>
            )}

            {/* ===== Индикаторы состояния ===== */}
            <div className="flex flex-col">
                <div className="flex items-center space-x-2">
                    {/* Идёт запрос к STT API */}
                    {isProcessing && (
                        <>
                            <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
                            <span className="text-xs text-blue-400 font-medium">
                                {language === 'kk' ? 'Өңдеуде...' : language === 'ru' ? 'Обработка...' : 'Processing...'}
                            </span>
                        </>
                    )}
                    {/* Запись идёт: эквалайзер, реагирующий на громкость */}
                    {!isProcessing && isListening && (
                        <>
                            <div className="flex space-x-1">
                                <div
                                    className="w-1 bg-red-400 rounded-full transition-all duration-150"
                                    style={{ height: `${8 + volumeIntensity * 12}px` }}
                                ></div>
                                <div
                                    className="w-1 bg-red-400 rounded-full transition-all duration-150"
                                    style={{ height: `${6 + volumeIntensity * 16}px` }}
                                ></div>
                                <div
                                    className="w-1 bg-red-400 rounded-full transition-all duration-150"
                                    style={{ height: `${10 + volumeIntensity * 8}px` }}
                                ></div>
                                <div
                                    className="w-1 bg-red-400 rounded-full transition-all duration-150"
                                    style={{ height: `${4 + volumeIntensity * 14}px` }}
                                ></div>
                            </div>
                            <span className="text-xs text-red-400 font-medium">
                                {language === 'kk' ? 'Тыңдап жатыр...' : language === 'ru' ? 'Слушаю...' : 'Listening...'}
                            </span>
                        </>
                    )}
                    {/* Готов к записи */}
                    {!isListening && hasPermission && !isPaused && (
                        <span className="text-xs text-gray-400">
                            {language === 'kk' ? 'Дауыс дайын' : language === 'ru' ? 'Голос готов' : 'Voice ready'}
                        </span>
                    )}
                    {/* Пауза (аватар отвечает) */}
                    {isPaused && (
                        <div className="flex items-center space-x-1">
                            <div className="w-2 h-2 bg-orange-400 rounded-full"></div>
                            <span className="text-xs text-orange-400">
                                {language === 'kk' ? 'Үзілген (AI жауап беруде)' : language === 'ru' ? 'Пауза (AI отвечает)' : 'Paused (AI responding)'}
                            </span>
                        </div>
                    )}
                    {/* Нет доступа к микрофону */}
                    {!hasPermission && (
                        <span className="text-base font-medium text-yellow-400">
                            {language === 'kk' ? 'Микрофон рұқсаты қажет' : language === 'ru' ? 'Нужно разрешение микрофона' : 'Mic permission needed'}
                        </span>
                    )}
                </div>

                {/* Предпросмотр распознанного текста */}
                {(interimTranscript || transcript) && (
                    <div className="mt-1 max-w-48">
                        <div className="text-xs text-gray-300 bg-gray-800/80 rounded px-2 py-1 backdrop-blur-sm">
                            <span className="text-gray-400">
                                {transcript}
                            </span>
                            <span className="text-blue-300 italic">
                                {interimTranscript}
                            </span>
                            {isListening && <span className="text-blue-400 animate-pulse">|</span>}

                            {/* Прогресс-бар авто-отправки: заполняется за 2 секунды тишины */}
                            {autoSendEnabled && silenceCountdown > 0 && transcript.trim() && (
                                <div className="mt-1 flex items-center space-x-1">
                                    <div className="w-full bg-gray-600 rounded-full h-1">
                                        <div
                                            className="bg-green-400 h-1 rounded-full transition-all duration-100"
                                            style={{ width: `${((2000 - silenceCountdown) / 2000) * 100}%` }}
                                        ></div>
                                    </div>
                                    <span className="text-green-400 text-xs font-mono">
                                        {Math.ceil(silenceCountdown / 1000)}s
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Статус режима авто-отправки */}
                {autoSendEnabled && isListening && (
                    <div className="mt-1 flex items-center space-x-1">
                        <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                        <span className="text-xs text-green-400">
                            {language === 'kk' ? 'Автоматты жіберу: 2с үн жоқ' : 'Auto-send: 2s silence'}
                        </span>
                    </div>
                )}

                {/* Кнопка возобновления записи после паузы */}
                {isPaused && (
                    <div className="mt-1">
                        <button
                            onClick={resumeListening}
                            className="px-2 py-1 text-xs bg-orange-500 hover:bg-orange-600 text-white rounded transition-colors"
                        >
                            {language === 'kk' ? 'Жалғастыру' : 'Resume'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
});

VoiceRecognition.displayName = 'VoiceRecognition';
