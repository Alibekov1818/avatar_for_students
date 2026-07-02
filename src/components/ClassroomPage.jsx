// ============================================================================
// ClassroomPage.jsx — ГЛАВНАЯ СТРАНИЦА РАЗГОВОРА (маршрут "/classroom")
// ----------------------------------------------------------------------------
// Собирает вместе два слоя:
//   1. ClassroomUI          — весь 2D-интерфейс (шапка, чат, поле ввода,
//                             микрофон, панель метрик)
//   2. Canvas + ClassroomExperience — 3D-сцена (окружение + аватар),
//                             отрисовывается внутри UI как "окно" с аватаром
//
// Настройки (язык, аватар, голос, окружение) приходят со стартовой страницы
// через location.state. Если пользователь открыл /classroom напрямую без
// настроек — его перенаправляет обратно на "/".
// ============================================================================
import { Loader } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Leva } from "leva";
import { ClassroomExperience } from "./ClassroomExperience";
import { ClassroomUI } from "./ClassroomUI";
import { useLocation, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { useChat } from "../hooks/useChat";

export const ClassroomPage = () => {
    // Отладочный режим жестов: откройте /classroom?debugGestures — появится
    // панель Leva с ручным управлением анимациями и выражениями лица
    const showGesturesDebug = typeof window !== 'undefined' && window.location.search.includes('debugGestures');
    const location = useLocation();

    // В режиме отладки страница работает и без перехода со стартовой —
    // подставляем настройки по умолчанию
    const fallbackSelections = showGesturesDebug ? {
        language: 'kk',
        avatar: '/models/64f1a714fe61576b46f27ca2.glb',
        voiceGender: 'female',
        environment: 'classroom'
    } : null;
    const selections = location.state || fallbackSelections;
    const { setLanguage, setVoiceGender } = useChat();

    // Нет настроек (открыли напрямую) → назад на стартовую страницу
    if (!selections) {
        return <Navigate to="/" replace />;
    }

    // Переносим выборы пользователя в общий контекст чата
    useEffect(() => {
        if (selections.language) {
            setLanguage(selections.language);
        }
        if (selections.voiceGender) {
            setVoiceGender(selections.voiceGender);
        }
    }, [selections, setLanguage, setVoiceGender]);

    return (
        <>
            {/* Loader — стандартный экран загрузки drei, пока грузятся 3D-модели */}
            <Loader />
            {/* Leva — отладочная панель; скрыта, если нет ?debugGestures */}
            <Leva hidden={!showGesturesDebug} />
            {/* UI оборачивает 3D-сцену: Canvas рендерится в центральной области */}
            <ClassroomUI userInfo={selections}>
                <Canvas shadows camera={{ position: [0, 2, 5], fov: 45 }}>
                    <ClassroomExperience
                        userAvatar={selections.avatar}
                        selectedEnvironment={selections.environment}
                    />
                </Canvas>
            </ClassroomUI>
        </>
    );
};
