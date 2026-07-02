// ============================================================================
// ClassroomExperience.jsx — 3D-СЦЕНА: ОКРУЖЕНИЕ, КАМЕРА, СВЕТ, АВАТАР
// ----------------------------------------------------------------------------
// Рендерится внутри <Canvas> (см. ClassroomPage). Отвечает за:
//   - выбор и загрузку 3D-окружения (GLB-модель офиса или встроенный класс)
//   - освещение сцены
//   - позицию камеры и её плавные перелёты при зуме
//   - размещение аватара в сцене (позиция/поворот зависят от окружения)
//   - индикатор "..." над аватаром, пока LLM думает
//
// Доступные окружения перечислены в словаре environmentModels ниже.
// ============================================================================
import {
    CameraControls,
    ContactShadows,
    Text,
    Plane,
    Box,
    Circle,
    Cylinder,
    useGLTF,
} from "@react-three/drei";
import { Suspense, useEffect, useRef, useState } from "react";
import { useChat } from "../hooks/useChat";
import { Avatar } from "./Avatar";

// Заливка фона сцены цветом (свой оттенок для каждого окружения)
const SceneBackground = ({ color = "#f3f6fb" }) => (
    <color attach="background" args={[color]} />
);

// ----------------------------------------------------------------------------
// Dots — анимированный индикатор "..." над головой аватара,
// пока идёт запрос к Oylan (loading === true)
// ----------------------------------------------------------------------------
const Dots = (props) => {
    const { loading } = useChat();
    const [loadingText, setLoadingText] = useState("");
    useEffect(() => {
        if (loading) {
            // Каждые 800 мс добавляем точку: "." → ".." → "..." → "."
            const interval = setInterval(() => {
                setLoadingText((loadingText) => {
                    if (loadingText.length > 2) {
                        return ".";
                    }
                    return loadingText + ".";
                });
            }, 800);
            return () => clearInterval(interval);
        } else {
            setLoadingText("");
        }
    }, [loading]);
    if (!loading) return null;
    return (
        <group {...props}>
            <Text fontSize={0.14} anchorX={"left"} anchorY={"bottom"}>
                {loadingText}
                <meshBasicMaterial attach="material" color="white" />
            </Text>
        </group>
    );
};

// ============================================================================
// ВСТРОЕННЫЙ КЛАСС (запасное окружение)
// Собран из простых геометрических фигур (Plane/Box) — работает даже
// без GLB-файлов. Используется как fallback, если окружение не задано.
// ============================================================================

// Школьная доска с надписью
const Whiteboard = () => {
    return (
        <group position={[0, 1.6, -2.4]}>
            {/* Рама */}
            <Box args={[3.8, 2.4, 0.08]} position={[0, 0, -0.05]}>
                <meshStandardMaterial color="#5b4636" />
            </Box>
            {/* Сама доска */}
            <Plane args={[3.5, 2.1]} position={[0, 0, 0]}>
                <meshStandardMaterial color="#1f5132" />
            </Plane>
            <Text
                position={[0, 0.35, 0.02]}
                fontSize={0.24}
                color="#fef3c7"
                anchorX="center"
                anchorY="middle"
            >
                ISSAI Avatar
            </Text>
        </group>
    );
};

// Шесть парт со стульями (сетка 3×2)
const ClassroomDesks = () => {
    const deskPositions = [
        [-2.2, 0, 1.2], [0, 0, 1.2], [2.2, 0, 1.2],
        [-2.2, 0, 2.8], [0, 0, 2.8], [2.2, 0, 2.8],
    ];

    return (
        <group>
            {deskPositions.map((position, index) => (
                <group key={index} position={position}>
                    {/* Столешница */}
                    <Box args={[1, 0.1, 0.6]} position={[0, 0.75, 0]}>
                        <meshStandardMaterial color="#c47a2c" />
                    </Box>
                    {/* Четыре ножки */}
                    <Box args={[0.05, 0.7, 0.05]} position={[-0.4, 0.35, -0.25]}>
                        <meshStandardMaterial color="#5b3b1a" />
                    </Box>
                    <Box args={[0.05, 0.7, 0.05]} position={[0.4, 0.35, -0.25]}>
                        <meshStandardMaterial color="#5b3b1a" />
                    </Box>
                    <Box args={[0.05, 0.7, 0.05]} position={[-0.4, 0.35, 0.25]}>
                        <meshStandardMaterial color="#5b3b1a" />
                    </Box>
                    <Box args={[0.05, 0.7, 0.05]} position={[0.4, 0.35, 0.25]}>
                        <meshStandardMaterial color="#5b3b1a" />
                    </Box>
                    {/* Стул: сиденье + спинка */}
                    <Box args={[0.8, 0.1, 0.5]} position={[0, 0.4, 0.5]}>
                        <meshStandardMaterial color="#334155" />
                    </Box>
                    <Box args={[0.8, 0.8, 0.1]} position={[0, 0.8, 0.75]}>
                        <meshStandardMaterial color="#475569" />
                    </Box>
                </group>
            ))}
        </group>
    );
};

// Пол класса
const ClassroomFloor = () => {
    return (
        <Plane args={[22, 22]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <meshStandardMaterial color="#d8c8b4" />
        </Plane>
    );
};

// Три стены класса
const ClassroomWalls = () => {
    return (
        <group>
            {/* Задняя стена */}
            <Plane args={[20, 8]} position={[0, 4, -6]} rotation={[0, 0, 0]}>
                <meshStandardMaterial color="#f3ebdf" />
            </Plane>
            {/* Левая стена */}
            <Plane args={[12, 8]} position={[-11, 4, 0]} rotation={[0, Math.PI / 2, 0]}>
                <meshStandardMaterial color="#eaddcf" />
            </Plane>
            {/* Правая стена */}
            <Plane args={[12, 8]} position={[11, 4, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <meshStandardMaterial color="#eaddcf" />
            </Plane>
        </group>
    );
};

// Декор класса: окна, светильники, часы, книжный шкаф, учительский стол, растения
const ClassroomDecor = () => {
    const windowY = 3;
    const windowZ = -5.99;
    return (
        <group>
            {/* Окна на задней стене */}
            {[-5, 5].map((x, i) => (
                <group key={i} position={[x, windowY, windowZ]}>
                    <Plane args={[3.2, 2]} position={[0, 0, 0]}>
                        <meshStandardMaterial color="#cde4ff" transparent opacity={0.55} />
                    </Plane>
                    <Box args={[3.3, 2.1, 0.06]} position={[0, 0, -0.03]}>
                        <meshStandardMaterial color="#c9c2b8" />
                    </Box>
                </group>
            ))}

            {/* Декоративная полоса на стене */}
            <Plane args={[20, 1.4]} position={[0, 1.8, -5.01]} rotation={[0, 0, 0]}>
                <meshStandardMaterial color="#d1c7b8" />
            </Plane>

            {/* Потолочные светильники (светящиеся панели) */}
            {[-3.5, 3.5].map((x, idx) => (
                <Box key={idx} args={[3, 0.1, 1.2]} position={[x, 7.4, -1]}>
                    <meshStandardMaterial color="#e5e7eb" emissive="#fefce8" emissiveIntensity={0.8} />
                </Box>
            ))}

            {/* Доска объявлений */}
            <group position={[0, 2.2, 5.8]}>
                <Box args={[3, 1.8, 0.08]} position={[0, 0, -0.04]}>
                    <meshStandardMaterial color="#5b4636" />
                </Box>
                <Plane args={[2.7, 1.5]} position={[0, 0, 0]}>
                    <meshStandardMaterial color="#f5e6c5" />
                </Plane>
            </group>

            {/* Часы над доской */}
            <group position={[0, 6.5, -5.05]}>
                <Circle args={[0.4, 32]} rotation={[0, 0, 0]}>
                    <meshStandardMaterial color="#f5f5f4" />
                </Circle>
                <Box args={[0.02, 0.35, 0.02]} position={[0, 0.15, 0.02]}>
                    <meshStandardMaterial color="#1f2937" />
                </Box>
                <Box args={[0.25, 0.02, 0.02]} position={[0.1, 0, 0.02]}>
                    <meshStandardMaterial color="#1f2937" />
                </Box>
            </group>

            {/* Книжный шкаф с цветными книгами */}
            <group position={[-7.5, 1.5, -3]}>
                <Box args={[2, 3, 0.6]} position={[0, 1.5, 0]}>
                    <meshStandardMaterial color="#6b553f" />
                </Box>
                {[0.5, 1.5, 2.5].map((y, idx) => (
                    <Plane key={idx} args={[1.8, 0.05]} position={[0, y, 0.31]} rotation={[0, 0, 0]}>
                        <meshStandardMaterial color="#8c7158" />
                    </Plane>
                ))}
                {/* Книги на полках */}
                {[[-0.6, 0.8], [-0.2, 0.8], [0.2, 0.8], [0.6, 0.8]].map((pos, idx) => (
                    <Box key={`b1-${idx}`} args={[0.15, 0.8, 0.3]} position={[pos[0], pos[1], 0.2]}>
                        <meshStandardMaterial color={idx % 2 === 0 ? "#3b82f6" : "#f97316"} />
                    </Box>
                ))}
                {[[-0.5, 1.8], [0, 1.8], [0.5, 1.8]].map((pos, idx) => (
                    <Box key={`b2-${idx}`} args={[0.18, 0.9, 0.3]} position={[pos[0], pos[1], 0.2]}>
                        <meshStandardMaterial color={idx % 2 === 0 ? "#10b981" : "#f59e0b"} />
                    </Box>
                ))}
            </group>

            {/* Учительский стол за аватаром */}
            <group position={[0, 0, 4.5]}>
                <Box args={[4, 0.2, 1.5]} position={[0, 1, 0]}>
                    <meshStandardMaterial color="#d2c3b3" />
                </Box>
                <Box args={[0.2, 1.0, 1.5]} position={[-1.9, 0.5, 0]}>
                    <meshStandardMaterial color="#b8a28d" />
                </Box>
                <Box args={[0.2, 1.0, 1.5]} position={[1.9, 0.5, 0]}>
                    <meshStandardMaterial color="#b8a28d" />
                </Box>
                {/* Стул учителя */}
                <group position={[0.8, 0, -0.6]}>
                    <Box args={[0.6, 0.05, 0.6]} position={[0, 0.4, 0]}>
                        <meshStandardMaterial color="#4b5563" />
                    </Box>
                    <Box args={[0.6, 0.8, 0.1]} position={[0, 0.8, -0.25]}>
                        <meshStandardMaterial color="#6b7280" />
                    </Box>
                </group>
                {/* Предметы на столе: ноутбук, книга, кубик */}
                <Box args={[0.8, 0.05, 0.5]} position={[-0.6, 1.25, 0]}>
                    <meshStandardMaterial color="#1f2937" />
                </Box>
                <Box args={[0.5, 0.12, 0.35]} position={[0.5, 1.15, 0.2]}>
                    <meshStandardMaterial color="#fcd34d" />
                </Box>
                <Box args={[0.15, 0.15, 0.15]} position={[0.1, 1.2, -0.2]}>
                    <meshStandardMaterial color="#ef4444" />
                </Box>
                {/* Настольная лампа */}
                <group position={[1.2, 1.1, 0]}>
                    <Box args={[0.1, 0.5, 0.1]} position={[0, 0.25, 0]}>
                        <meshStandardMaterial color="#94a3b8" />
                    </Box>
                    <Box args={[0.25, 0.15, 0.25]} position={[0, 0.55, 0]}>
                        <meshStandardMaterial color="#e0f2fe" emissive="#e0f2fe" emissiveIntensity={0.5} />
                    </Box>
                </group>
            </group>

            {/* Растения по бокам от доски */}
            {[[-4.5, 0, -1.5], [4.5, 0, -1.5]].map((pos, idx) => (
                <group key={idx} position={pos}>
                    <Cylinder args={[0.4, 0.4, 0.4, 12]} position={[0, 0.2, 0]}>
                        <meshStandardMaterial color="#4b5563" />
                    </Cylinder>
                    <Box args={[0.15, 1.2, 0.15]} position={[0, 1, 0]}>
                        <meshStandardMaterial color="#8f6e4d" />
                    </Box>
                    <Box args={[1.2, 0.5, 1.2]} position={[0, 1.6, 0]}>
                        <meshStandardMaterial color="#3f8c55" />
                    </Box>
                </group>
            ))}
        </group>
    );
};

// ----------------------------------------------------------------------------
// Освещение сцены: рассеянный свет + направленный (с тенями) +
// точечный + прожектор на аватара
// ----------------------------------------------------------------------------
const ClassroomLighting = () => {
    return (
        <>
            <ambientLight intensity={0.55} color="#f4efe6" />
            <directionalLight
                position={[6, 10, 6]}
                intensity={1.05}
                castShadow
                shadow-mapSize-width={2048}
                shadow-mapSize-height={2048}
            />
            <pointLight position={[-4, 6, 4]} intensity={0.5} />
            {/* Дополнительная подсветка аватара */}
            <spotLight
                position={[0, 5, 3]}
                angle={0.3}
                penumbra={0.35}
                intensity={1.1}
                castShadow
                target-position={[0, 1.5, 0]}
            />
        </>
    );
};

// ============================================================================
// СЛОВАРЬ ОКРУЖЕНИЙ
// id окружения (приходит со стартовой страницы) → его конфигурация:
//   type: 'glb' — загрузить GLB-файл из public/environments
//         'builtin-classroom' — встроенный класс из геометрии (fallback)
//   position/scale/rotation — как разместить GLB в сцене (подобраны вручную)
//   backgroundColor — цвет фона сцены
// ============================================================================
const environmentModels = {
    // Встроенный класс — работает без GLB-файлов (запасной вариант)
    'classroom': { type: 'builtin-classroom', backgroundColor: '#f7efe3' },
    'classroom-warm': { type: 'builtin-classroom', backgroundColor: '#f7efe3' },
    // Современный офис (выбор по умолчанию на стартовой странице)
    'minimalistic_modern_office': {
        type: 'glb',
        path: '/environments/minimalistic_modern_office.glb',
        position: [2.1, 1.3, 0],
        scale: 0.9,
        rotation: [0, Math.PI, 0],
        backgroundColor: '#dfe4eb'
    },
    // Маленький офис (в нём камера и аватар развёрнуты на 180°, см. ниже)
    'small_office': {
        type: 'glb',
        path: '/environments/small_office.glb',
        position: [0, 1.3, 0],
        scale: 1.1,
        rotation: [0, Math.PI, 0],
        backgroundColor: '#e8ecf5'
    }
};

// Загрузчик GLB-окружения: грузит файл и ставит его в сцену
// с параметрами из конфигурации
const GLBEnvironment = ({ config }) => {
    const gltf = useGLTF(config.path);
    return (
        <group position={config.position} scale={config.scale} rotation={config.rotation}>
            <primitive object={gltf.scene} />
        </group>
    );
};

// ============================================================================
// ГЛАВНЫЙ КОМПОНЕНТ СЦЕНЫ
// ============================================================================
export const ClassroomExperience = ({ userAvatar, selectedEnvironment = 'classroom' }) => {
    const cameraControls = useRef();
    const { cameraZoomed } = useChat();
    // Если окружение неизвестно — используем встроенный класс
    const envConfig = environmentModels[selectedEnvironment] || environmentModels['classroom'];
    // Особенность small_office: аватар смотрит в другую сторону,
    // поэтому камеру ставим с противоположной стороны (z отрицательный)
    const isSmallOffice = selectedEnvironment === 'small_office';

    // Начальная позиция камеры: смотрим на аватара с высоты ~2м
    useEffect(() => {
        // setLookAt(x,y,z камеры, x,y,z точки взгляда)
        if (isSmallOffice) {
            cameraControls.current.setLookAt(0, 2, -5, 0, 1.5, 0);
        } else {
            cameraControls.current.setLookAt(0, 2, 5, 0, 1.5, 0);
        }
    }, []);

    // Реакция на кнопку зума (Zoom In / Zoom Out в настройках):
    // последний аргумент true = плавный перелёт камеры
    useEffect(() => {
        if (cameraZoomed) {
            // Приближение — крупный план лица
            if (isSmallOffice) {
                cameraControls.current.setLookAt(0, 1.5, -1.5, 0, 1.5, 0, true);
            } else {
                cameraControls.current.setLookAt(0, 1.5, 1.5, 0, 1.5, 0, true);
            }
        } else {
            // Общий план
            if (isSmallOffice) {
                cameraControls.current.setLookAt(0, 2.2, -5, 0, 1.0, 0, true);
            } else {
                cameraControls.current.setLookAt(0, 2.2, 5, 0, 1.0, 0, true);
            }
        }
    }, [cameraZoomed]);

    return (
        <>
            {/* Цвет фона из конфигурации окружения */}
            <SceneBackground color={envConfig?.backgroundColor || '#f3f6fb'} />
            {/* Управление камерой мышью (вращение/зум) + программные перелёты */}
            <CameraControls ref={cameraControls} />
            {/* Мягкая тень под аватаром */}
            <ContactShadows opacity={0.4} scale={5} blur={2.4} />

            <ClassroomLighting />

            {/* --- Окружение: GLB-модель или встроенный класс --- */}
            {envConfig?.type === 'glb' && (
                // Suspense показывает текст, пока GLB-файл загружается
                <Suspense fallback={
                    <group>
                        <Text position={[0, 1, 0]} fontSize={0.3} color="white">
                            Loading Environment...
                        </Text>
                    </group>
                }>
                    <GLBEnvironment config={envConfig} />
                </Suspense>
            )}

            {envConfig?.type === 'builtin-classroom' && (
                <>
                    <ClassroomWalls />
                    <ClassroomFloor />
                    <ClassroomDecor />
                    <Whiteboard />
                    <ClassroomDesks />
                </>
            )}

            {/* --- Аватар (пока модель грузится — синий "манекен") --- */}
            <Suspense fallback={
                <mesh position={[0, 0.85, 0]}>
                    <boxGeometry args={[0.4, 1.7, 0.3]} />
                    <meshLambertMaterial color="#4A90E2" />
                </mesh>
            }>
                <Avatar
                    modelPath={userAvatar}
                    position={[0, 0, 0]}
                    scale={1}
                    rotation={isSmallOffice ? [0, Math.PI, 0] :
                        // Аватарам Avaturn нужна коррекция поворота (~30° вправо)
                        (userAvatar?.includes('azat') ||
                         userAvatar?.includes('aspandiyar') || userAvatar?.includes('batyr') ||
                         userAvatar?.includes('mamyrbek') || userAvatar?.includes('galamaddin'))
                            ? [0, 0.5, 0]
                            : [0, 0, 0]}
                />
            </Suspense>

            {/* Индикатор "думаю..." рядом с головой аватара */}
            <Dots position={[0.4, 1.8, 0]} />
        </>
    );
};
