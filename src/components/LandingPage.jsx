// ============================================================================
// LandingPage.jsx — СТАРТОВАЯ СТРАНИЦА (маршрут "/")
// ----------------------------------------------------------------------------
// Первый экран приложения. Пользователь выбирает:
//   1. Язык общения (казахский / русский / английский)
//   2. 3D-окружение (современный офис / маленький офис)
//   3. Голос аватара (женский / мужской)
//
// LLM-бэкенд здесь НЕ выбирается: в этой версии проекта используется
// только облачный Oylan API (блок "LLM Backend" показывает его как
// единственный, уже выбранный вариант). Локальный сервер не нужен.
//
// По кнопке "Start Conversation" все выборы передаются на страницу
// /classroom через state роутера (см. handleStartLearning).
// ============================================================================
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export const LandingPage = () => {
    const navigate = useNavigate();
    const [isVisible, setIsVisible] = useState(false); // для анимации появления контента
    const [selectedLanguage, setSelectedLanguage] = useState('kk'); // язык по умолчанию — казахский

    // Аватар по умолчанию (учительница Айгерім) — выбор аватара на этом
    // экране не показывается, но при желании можно добавить
    // (другие модели лежат в public/models: azat.glb, batyr.glb и т.д.)
    const selectedAvatar = '/models/64f1a714fe61576b46f27ca2.glb';

    const [selectedVoice, setSelectedVoice] = useState('female');
    const [selectedEnvironment, setSelectedEnvironment] = useState('minimalistic_modern_office');

    // Плавное появление контента после загрузки страницы
    useEffect(() => {
        setIsVisible(true);
    }, []);

    // Доступные языки общения
    const languages = [
        { code: 'kk', badge: 'KZ', name: 'Қазақша', flag: '🇰🇿' },
        { code: 'ru', badge: 'RU', name: 'Русский', flag: '🇷🇺' },
        { code: 'en', badge: 'GB', name: 'English', flag: '🇬🇧' }
    ];

    // Доступные 3D-окружения (GLB-модели из public/environments)
    const environments = [
        { id: 'minimalistic_modern_office', name: 'Modern Office', icon: '🖥️' },
        { id: 'small_office', name: 'Small Office', icon: '🧾' }
    ];

    // Единственный LLM-бэкенд — облачный Oylan API.
    // Массив оставлен, чтобы блок в UI выглядел так же, как раньше,
    // и чтобы при необходимости было легко добавить другие бэкенды.
    const llmBackends = [
        { id: 'oylan', name: 'Oylan API', icon: '☁️' }
    ];

    // Переход в "класс": собираем все выборы и передаём их через state роутера
    const handleStartLearning = () => {
        const selections = {
            language: selectedLanguage,
            avatar: selectedAvatar,
            voiceGender: selectedVoice,
            environment: selectedEnvironment,
            llmBackend: 'oylan' // всегда Oylan — другого бэкенда нет
        };
        navigate('/classroom', { state: selections });
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900 text-white overflow-hidden">
            {/* Фоновая анимация: три плавающих цветных пятна (см. index.css) */}
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob"></div>
                <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-2000"></div>
                <div className="absolute top-40 left-40 w-80 h-80 bg-indigo-500 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-4000"></div>
            </div>

            {/* Шапка: логотип + кнопка перехода на страницу теста анимаций */}
            <header className="relative z-10 p-6">
                <nav className="flex justify-between items-center max-w-7xl mx-auto">
                    <div className="flex items-center space-x-2">
                        <div className="w-10 h-10 bg-gradient-to-r from-blue-400 to-purple-500 rounded-lg flex items-center justify-center">
                            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M10.394 2.08a1 1 0 00-.788 0l-7 3a1 1 0 000 1.84L5.25 8.051a.999.999 0 01.356-.257l4-1.714a1 1 0 11.788 1.838L7.667 9.088l1.94.831a1 1 0 00.787 0l7-3a1 1 0 000-1.838l-7-3zM3.31 9.397L5 10.12v4.102a8.969 8.969 0 00-1.05-.174 1 1 0 01-.89-.89 11.115 11.115 0 01.25-3.762zM9.3 16.573A9.026 9.026 0 007 14.935v-3.957l1.818.78a3 3 0 002.364 0l5.508-2.361a11.026 11.026 0 01.25 3.762 1 1 0 01-.89.89 8.968 8.968 0 00-5.35 2.524 1 1 0 01-1.4 0zM6 18a1 1 0 001-1v-2.065a8.935 8.935 0 00-2-.712V17a1 1 0 001 1z" />
                            </svg>
                        </div>
                        <span className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                            ISSAI Avatar
                        </span>
                    </div>
                    <button
                        onClick={() => navigate('/animation-test')}
                        className="px-4 py-2 bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/40 rounded-lg transition-all text-sm font-medium"
                    >
                        🎭 Test Animations
                    </button>
                </nav>
            </header>

            {/* Основной контент */}
            <main className="relative z-10 max-w-5xl mx-auto px-6 pt-12 pb-16">
                <div className={`transform transition-all duration-1000 ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'}`}>

                    {/* Заголовок и описание */}
                    <div className="text-center mb-12">
                        <div className="mb-6">
                            <span className="inline-block px-4 py-2 bg-blue-500/20 rounded-full text-blue-300 text-sm font-medium">
                                🤖 AI Avatar Demo
                            </span>
                        </div>

                        <h1 className="text-5xl md:text-6xl font-bold mb-6 leading-tight">
                            <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                                LLM Avatar Demo
                            </span>
                        </h1>

                        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20 max-w-3xl mx-auto">
                            <p className="text-lg text-gray-200 leading-relaxed">
                                Demonstration of an AI-powered avatar connected to the <span className="font-semibold text-blue-300">Oylan</span> API,
                                developed by <span className="font-semibold text-purple-300">ISSAI</span> at Nazarbayev University.
                            </p>
                        </div>
                    </div>

                    {/* Блок настроек: 4 колонки — язык | окружение | LLM | голос */}
                    <div className="bg-white/5 backdrop-blur-lg rounded-3xl p-8 border border-white/10 max-w-5xl mx-auto">

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">

                            {/* Колонка 1: выбор языка */}
                            <div>
                                <h2 className="text-lg font-bold mb-4 flex items-center">
                                    <span className="mr-2">🌐</span> Language
                                </h2>
                                <div className="space-y-3">
                                    {languages.map((lang) => (
                                        <button
                                            key={lang.code}
                                            onClick={() => setSelectedLanguage(lang.code)}
                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all duration-300 ${
                                                selectedLanguage === lang.code
                                                    ? 'border-blue-400 bg-gradient-to-r from-blue-500/40 to-purple-500/40'
                                                    : 'border-white/15 bg-white/5 hover:border-white/40'
                                            }`}
                                        >
                                            <span className="px-2 py-1 rounded-md bg-white/10 text-xs font-bold tracking-wide">{lang.badge}</span>
                                            <span className="font-semibold">{lang.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Колонка 2: выбор 3D-окружения */}
                            <div>
                                <h2 className="text-lg font-bold mb-4 flex items-center">
                                    <span className="mr-2">🏢</span> Environment
                                </h2>
                                <div className="space-y-3">
                                    {environments.map((env) => (
                                        <button
                                            key={env.id}
                                            onClick={() => setSelectedEnvironment(env.id)}
                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all duration-300 ${
                                                selectedEnvironment === env.id
                                                    ? 'border-white/80 bg-white/10'
                                                    : 'border-white/15 bg-white/5 hover:border-white/40'
                                            }`}
                                        >
                                            <span className="text-xl">{env.icon}</span>
                                            <span className="font-semibold">{env.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Колонка 3: LLM-бэкенд — единственный вариант Oylan API,
                                показан выбранным и некликабельным */}
                            <div>
                                <h2 className="text-lg font-bold mb-4 flex items-center">
                                    <span className="mr-2">🧠</span> LLM Backend
                                </h2>
                                <div className="space-y-3">
                                    {llmBackends.map((llm) => (
                                        <div
                                            key={llm.id}
                                            className="w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left border-orange-400 bg-orange-500/15"
                                        >
                                            <span className="text-xl">{llm.icon}</span>
                                            <span className="font-semibold">{llm.name}</span>
                                            <span className="ml-auto text-orange-300 text-xs font-bold">✓</span>
                                        </div>
                                    ))}
                                    <p className="text-xs text-gray-400 px-1">
                                        Ответы генерирует облачный Oylan API — локальный сервер не требуется.
                                    </p>
                                </div>
                            </div>

                            {/* Колонка 4: голос аватара (женский/мужской) */}
                            <div>
                                <h2 className="text-lg font-bold mb-4 flex items-center">
                                    <span className="mr-2">🎙️</span> Voice Type
                                </h2>
                                <div className="space-y-3">
                                    <button
                                        onClick={() => setSelectedVoice('female')}
                                        className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all duration-300 ${
                                            selectedVoice === 'female'
                                                ? 'border-pink-400 bg-pink-500/15'
                                                : 'border-white/15 bg-white/5 hover:border-white/40'
                                        }`}
                                    >
                                        <span className="text-xl">♀</span>
                                        <span className="font-semibold">Female Voice</span>
                                    </button>
                                    <button
                                        onClick={() => setSelectedVoice('male')}
                                        className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all duration-300 ${
                                            selectedVoice === 'male'
                                                ? 'border-blue-400 bg-blue-500/15'
                                                : 'border-white/15 bg-white/5 hover:border-white/40'
                                        }`}
                                    >
                                        <span className="text-xl">♂</span>
                                        <span className="font-semibold">Male Voice</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Кнопка запуска разговора */}
                        <div className="text-center mt-10">
                            <button
                                onClick={handleStartLearning}
                                className="group relative px-12 py-4 bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl font-bold text-xl hover:from-blue-600 hover:to-purple-700 transition-all duration-300 transform hover:scale-105 hover:shadow-2xl"
                            >
                                <span className="relative z-10">Start Conversation</span>
                                <div className="absolute inset-0 bg-gradient-to-r from-blue-400 to-purple-500 rounded-xl blur opacity-0 group-hover:opacity-30 transition-opacity duration-300"></div>
                            </button>
                        </div>
                    </div>

                </div>
            </main>

            {/* Подвал с логотипом ISSAI */}
            <footer className="relative z-10 border-t border-white/10 mt-12">
                <div className="max-w-7xl mx-auto px-6 py-8">
                    <div className="text-center">
                        <div className="flex items-center justify-center mb-4">
                            <img
                                src="/issai logo.png"
                                alt="ISSAI Logo"
                                className="h-12 w-auto mr-4"
                                onError={(e) => {
                                    // Если логотип не найден — просто прячем картинку
                                    e.target.style.display = 'none';
                                }}
                            />
                            <div className="text-left">
                                <h3 className="text-sm font-bold text-white">
                                    Institute of Smart Systems and Artificial Intelligence
                                </h3>
                                <p className="text-xs text-blue-300">Nazarbayev University</p>
                            </div>
                        </div>
                        <p className="text-gray-400 text-sm">
                            &copy; 2025 ISSAI Avatar Demo. Developed at ISSAI, Nazarbayev University.
                        </p>
                    </div>
                </div>
            </footer>
        </div>
    );
};
