// ============================================================================
// Avatar.jsx — 3D-МОДЕЛЬ АВАТАРА: АНИМАЦИИ, ЛИПСИНК, МИМИКА, ОЗВУЧКА
// ----------------------------------------------------------------------------
// Самый "технический" компонент проекта. Что он делает:
//
//   1. Загружает GLB-модель аватара (ReadyPlayerMe или Avaturn)
//   2. Загружает библиотеки анимаций (animations.glb + доп. Talking_*.glb)
//   3. Слушает очередь сообщений из useChat: когда приходит новое сообщение —
//      • выбирает СЛУЧАЙНУЮ говорящую анимацию из пула (жесты рук)
//      • проигрывает аудио, синтезированное MangiSoz TTS
//      • двигает губы по данным липсинка (морф-таргеты visème_*)
//      • ставит выражение лица (улыбка)
//      • по окончании аудио сообщает useChat, что можно брать следующее
//   4. Постоянно моргает со случайным интервалом
//
// Каркас компонента изначально сгенерирован утилитой gltfjsx:
//   npx gltfjsx@6.2.3 public/models/64f1a714fe61576b46f27ca2.glb
// ============================================================================

import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { button, useControls } from "leva";
import React, { useEffect, useRef, useState, useMemo } from "react";

import * as THREE from "three";
import { useChat } from "../hooks/useChat";

// ----------------------------------------------------------------------------
// ВЫРАЖЕНИЯ ЛИЦА
// Каждое выражение — набор значений морф-таргетов (blendshapes) модели:
// ключ = название морф-таргета в GLB (стандарт ARKit/ReadyPlayerMe),
// значение = сила от 0 до 1. Подобраны вручную через панель Leva.
// ----------------------------------------------------------------------------
const facialExpressions = {
  default: {},
  smile: {
    browInnerUp: 0.17,
    eyeSquintLeft: 0.4,
    eyeSquintRight: 0.44,
    noseSneerLeft: 0.1700000727403593,
    noseSneerRight: 0.14000002836874015,
    mouthPressLeft: 0.61,
    mouthPressRight: 0.41000000000000003,
  },
  funnyFace: {
    jawLeft: 0.63,
    mouthPucker: 0.53,
    noseSneerLeft: 1,
    noseSneerRight: 0.39,
    mouthLeft: 1,
    eyeLookUpLeft: 1,
    eyeLookUpRight: 1,
    cheekPuff: 0.9999924982764238,
    mouthDimpleLeft: 0.414743888682652,
    mouthRollLower: 0.32,
    mouthSmileLeft: 0.35499733688813034,
    mouthSmileRight: 0.35499733688813034,
  },
  sad: {
    mouthFrownLeft: 1,
    mouthFrownRight: 1,
    mouthShrugLower: 0.78341,
    browInnerUp: 0.452,
    eyeSquintLeft: 0.72,
    eyeSquintRight: 0.75,
    eyeLookDownLeft: 0.5,
    eyeLookDownRight: 0.5,
    jawForward: 1,
  },
  surprised: {
    eyeWideLeft: 0.5,
    eyeWideRight: 0.5,
    jawOpen: 0.351,
    mouthFunnel: 1,
    browInnerUp: 1,
  },
  angry: {
    browDownLeft: 1,
    browDownRight: 1,
    eyeSquintLeft: 1,
    eyeSquintRight: 1,
    jawForward: 1,
    jawLeft: 1,
    mouthShrugLower: 1,
    noseSneerLeft: 1,
    noseSneerRight: 0.42,
    eyeLookDownLeft: 0.16,
    eyeLookDownRight: 0.16,
    cheekSquintLeft: 1,
    cheekSquintRight: 1,
    mouthClose: 0.23,
    mouthFunnel: 0.63,
    mouthDimpleRight: 1,
  },
  crazy: {
    browInnerUp: 0.9,
    jawForward: 1,
    noseSneerLeft: 0.5700000000000001,
    noseSneerRight: 0.51,
    eyeLookDownLeft: 0.39435766259644545,
    eyeLookUpRight: 0.4039761421719682,
    eyeLookInLeft: 0.9618479575523053,
    eyeLookInRight: 0.9618479575523053,
    jawOpen: 0.9618479575523053,
    mouthDimpleLeft: 0.9618479575523053,
    mouthDimpleRight: 0.9618479575523053,
    mouthStretchLeft: 0.27893590769016857,
    mouthStretchRight: 0.2885543872656917,
    mouthSmileLeft: 0.5578718153803371,
    mouthSmileRight: 0.38473918302092225,
    tongueOut: 0.9618479575523053,
  },
};

// Соответствие: буква виземы из generateLipsync (useChat.jsx)
// → название морф-таргета формы рта в модели
const corresponding = {
  A: "viseme_PP",
  B: "viseme_kk",
  C: "viseme_I",
  D: "viseme_AA",
  E: "viseme_O",
  F: "viseme_U",
  G: "viseme_FF",
  H: "viseme_TH",
  X: "viseme_PP",
};

// Режим ручной настройки мимики через панель Leva (для разработки)
let setupMode = false;

export function Avatar({ modelPath = "/models/64f1a714fe61576b46f27ca2.glb", ...props }) {
  // Загружаем GLB-модель аватара: геометрия, материалы, скелет и её встроенные анимации
  const { nodes, materials, scene, animations: modelAnimations } = useGLTF(modelPath);
  const debugGestures = typeof window !== "undefined" && window.location.search.includes("debugGestures");

  const { message, onMessagePlayed, chat, language } = useChat();

  const [lipsync, setLipsync] = useState(); // данные движения губ текущего сообщения

  // --- Загружаем внешние библиотеки анимаций ---
  // animations.glb — базовый набор (Idle, Talking_0, Talking_1...)
  // new-animations/Talking_*.glb — дополнительные говорящие жесты из ReadyPlayerMe
  const { animations } = useGLTF("/models/animations.glb");
  const { animations: newAnim2 } = useGLTF("/models/new-animations/Talking_2.glb");
  const { animations: newAnim3 } = useGLTF("/models/new-animations/Talking_3.glb");
  const { animations: newAnim4 } = useGLTF("/models/new-animations/Talking_4.glb");
  const { animations: avaturnIdleAnim } = useGLTF("/models/avaturn-idle.glb");

  // Аватары бывают двух типов с разными скелетами:
  //   - ReadyPlayerMe (учительница Айгерім) — работает с базовым набором анимаций
  //   - Avaturn (мужские аватары) — нужна отдельная idle-анимация
  // Тип определяем по имени файла модели
  const avaturnModels = ['azat', 'rahatbek', 'aspandiyar', 'batyr', 'mamyrbek', 'galamaddin'];
  const isAvaturnModel = avaturnModels.some(name => modelPath?.includes(name));

  // Логируем встроенные анимации модели (для отладки)
  useEffect(() => {
    if (modelAnimations && modelAnimations.length > 0) {
      console.log('🎬 Встроенные анимации модели:', modelAnimations.map(a => a.name));
    }
  }, [modelAnimations]);

  // Переименовываем idle-анимацию Avaturn в понятное имя "AvaturnIdle"
  const avaturnIdleRenamed = useMemo(() => {
    if (avaturnIdleAnim && avaturnIdleAnim.length > 0) {
      const idle = avaturnIdleAnim[0].clone();
      idle.name = "AvaturnIdle";
      return [idle];
    }
    return [];
  }, [avaturnIdleAnim]);

  // Объединяем все анимации в один список.
  // Для Avaturn приоритет — собственные анимации модели + своя idle
  const allAnimations = useMemo(() => {
    if (isAvaturnModel) {
      return [...modelAnimations, ...avaturnIdleRenamed, ...newAnim2, ...newAnim3, ...newAnim4];
    }
    return [...animations, ...newAnim2, ...newAnim3, ...newAnim4];
  }, [animations, modelAnimations, avaturnIdleRenamed, newAnim2, newAnim3, newAnim4, isAvaturnModel]);

  // ----------------------------------------------------------------------------
  // ПУЛ ЖЕСТОВ: белый список "говорящих" анимаций, из которых для каждого
  // нового сообщения выбирается одна случайная — чтобы аватар не повторял
  // один и тот же жест. Если ни одна из списка не нашлась в модели,
  // берём все анимации, кроме idle.
  // ----------------------------------------------------------------------------
  const gesturePool = useMemo(() => {
    const whitelist = new Set([
      "Talking_0",
      "Talking_1",
      "F_Talking_Variations_001",
      "F_Talking_Variations_004",
      "F_Talking_Variations_005"
    ]);
    const names = allAnimations.map((a) => a.name);
    const filtered = names.filter((name) => whitelist.has(name));
    return filtered.length > 0 ? filtered : names.filter((name) => !/idle/i.test(name));
  }, [allAnimations]);

  // Название idle-анимации (покоя) зависит от типа аватара
  const defaultIdleAnimation = useMemo(() => {
    if (isAvaturnModel) {
      return "AvaturnIdle";
    }
    return "Idle";
  }, [isAvaturnModel]);

  // ============================================================================
  // ГЛАВНЫЙ ЭФФЕКТ: реакция на новое сообщение из useChat
  // ============================================================================
  useEffect(() => {
    if (!message) {
      // Сообщений нет — возвращаемся в позу покоя
      setAnimation(defaultIdleAnimation);
      return;
    }

    // Выбираем случайный жест из пула для этого сообщения
    const randomIndex = Math.floor(Math.random() * gesturePool.length);
    const randomGesture =
      gesturePool.length > 0
        ? gesturePool[randomIndex]
        : message.animation;
    setAnimation(randomGesture || defaultIdleAnimation);

    // Приятное выражение лица по умолчанию
    setFacialExpression("smile");
    setLipsync(message.lipsync);

    // --- Проигрывание аудио от MangiSoz TTS ---
    if (message.audioUrl) {
      try {
        const audio = new Audio(message.audioUrl);
        let hasEnded = false;

        // handleEnd вызывается ровно один раз, каким бы путём ни закончилось аудио
        const handleEnd = () => {
          if (hasEnded) return;
          hasEnded = true;
          onMessagePlayed(); // сообщаем useChat: сообщение проиграно, убрать из очереди
        };

        // Ошибка проигрывания → не зависаем, переходим дальше
        audio.onerror = (e) => {
          console.error('Ошибка проигрывания аудио:', e, audio.error);
          handleEnd();
        };

        // Страховочный таймер: если onended вдруг не сработает,
        // завершаем через (длительность + 1с)
        audio.onloadeddata = () => {
          if (audio.duration && !isNaN(audio.duration)) {
            setTimeout(handleEnd, (audio.duration + 1) * 1000);
          } else {
            // Длительность неизвестна — берём оценку из сообщения
            setTimeout(handleEnd, (message.estimatedDuration || 5) * 1000);
          }
        };

        audio.play().catch(err => {
          console.error('audio.play() не сработал:', err);
          handleEnd();
        });

        setAudio(audio); // сохраняем: нужен для липсинка (audio.currentTime)
        audio.onended = handleEnd;

      } catch (error) {
        console.error('Не удалось создать аудио:', error);
        onMessagePlayed(); // пропускаем сообщение
        return;
      }
    } else {
      // Сообщение без аудио (например, текст ошибки):
      // показываем его столько, сколько нужно на чтение (мин. 3 секунды)
      const wordsPerMinute = 150;
      const words = message.text.split(' ').length;
      const readingTimeMs = (words / wordsPerMinute) * 60 * 1000;
      const minDisplayTime = 3000;
      const displayTime = Math.max(readingTimeMs, minDisplayTime);

      setTimeout(() => {
        onMessagePlayed();
      }, displayTime);
    }
  }, [message, onMessagePlayed, gesturePool]);

  // --- Система анимаций three.js ---
  const group = useRef();
  const { actions, mixer } = useAnimations(allAnimations, group);
  const [animation, setAnimation] = useState(() => {
    // Начальная анимация — поза покоя, в зависимости от типа аватара
    if (isAvaturnModel) {
      return "AvaturnIdle";
    }
    return allAnimations.find((a) => a.name === "Idle") ? "Idle" : allAnimations[0]?.name;
  });

  // При смене анимации: плавно включаем новую (fadeIn) и по завершении
  // эффекта плавно гасим старую (fadeOut) — переходы без рывков
  useEffect(() => {
    if (!actions[animation]) return;

    actions[animation]
      .reset()
      .fadeIn(mixer.stats.actions.inUse === 0 ? 0 : 0.5)
      .play();

    return () => {
      if (actions[animation]) {
        actions[animation].fadeOut(0.5);
      }
    };
  }, [animation, actions]);

  // ----------------------------------------------------------------------------
  // lerpMorphTarget — плавно изменяет морф-таргет (мимику) до нужного значения.
  // Обходит все меши модели с морф-таргетами и интерполирует (lerp) значение —
  // так лицо меняется мягко, а не скачком.
  // ----------------------------------------------------------------------------
  const lerpMorphTarget = (target, value, speed = 0.1) => {
    scene.traverse((child) => {
      if (child.isSkinnedMesh && child.morphTargetDictionary) {
        const index = child.morphTargetDictionary[target];
        if (
          index === undefined ||
          child.morphTargetInfluences[index] === undefined
        ) {
          return; // у этого меша нет такого морф-таргета
        }
        child.morphTargetInfluences[index] = THREE.MathUtils.lerp(
          child.morphTargetInfluences[index],
          value,
          speed
        );

        // Синхронизируем ползунки в панели Leva (только вне режима настройки)
        if (!setupMode) {
          try {
            set({
              [target]: value,
            });
          } catch (e) { }
        }
      }
    });
  };

  const [blink, setBlink] = useState(false);          // моргание (оба глаза)
  const [winkLeft, setWinkLeft] = useState(false);    // подмигивание левым
  const [winkRight, setWinkRight] = useState(false);  // подмигивание правым
  const [facialExpression, setFacialExpression] = useState(""); // текущее выражение лица
  const [audio, setAudio] = useState();               // проигрываемое аудио

  // Если сообщение убрали (кнопка "Стоп") — немедленно глушим звук
  useEffect(() => {
    if (!message && audio) {
      audio.pause();
      audio.currentTime = 0;
      setAudio(null);
    }
  }, [message, audio]);

  // ============================================================================
  // useFrame — выполняется КАЖДЫЙ КАДР рендера (~60 раз в секунду).
  // Здесь живут мимика, моргание и липсинк.
  // ============================================================================
  useFrame(() => {
    // --- Мимика: подтягиваем каждый морф-таргет к значению текущего выражения ---
    // (перечень морф-таргетов берём из меша EyeLeft — он есть у RPM-моделей)
    if (!setupMode && nodes.EyeLeft && nodes.EyeLeft.morphTargetDictionary) {
      Object.keys(nodes.EyeLeft.morphTargetDictionary).forEach((key) => {
        const mapping = facialExpressions[facialExpression];
        if (key === "eyeBlinkLeft" || key === "eyeBlinkRight") {
          return; // моргание обрабатывается отдельно ниже
        }
        if (mapping && mapping[key]) {
          lerpMorphTarget(key, mapping[key], 0.1); // включаем нужный таргет
        } else {
          lerpMorphTarget(key, 0, 0.1);            // остальные гасим
        }
      });

      // Моргание/подмигивание — быстрое закрытие век (скорость 0.5)
      lerpMorphTarget("eyeBlinkLeft", blink || winkLeft ? 1 : 0, 0.5);
      lerpMorphTarget("eyeBlinkRight", blink || winkRight ? 1 : 0, 0.5);
    }

    // В режиме ручной настройки мимики липсинк отключён
    if (setupMode) {
      return;
    }

    // --- ЛИПСИНК: движение губ синхронно с аудио ---
    // Смотрим текущее время проигрывания и находим, какая визема (форма рта)
    // должна быть активна прямо сейчас
    const appliedMorphTargets = [];
    if (message && lipsync && audio) {
      const currentAudioTime = audio.currentTime;
      for (let i = 0; i < lipsync.mouthCues.length; i++) {
        const mouthCue = lipsync.mouthCues[i];
        if (
          currentAudioTime >= mouthCue.start &&
          currentAudioTime <= mouthCue.end
        ) {
          appliedMorphTargets.push(corresponding[mouthCue.value]);
          lerpMorphTarget(corresponding[mouthCue.value], 1, 0.2); // открываем нужную форму рта
          break;
        }
      }
    }

    // Все неактивные формы рта плавно закрываем
    Object.values(corresponding).forEach((value) => {
      if (appliedMorphTargets.includes(value)) {
        return;
      }
      lerpMorphTarget(value, 0, 0.1);
    });
  });

  // ----------------------------------------------------------------------------
  // Панель Leva "FacialExpressions" — инструменты отладки (видна только
  // с ?debugGestures в URL): ручной выбор анимации, выражения лица,
  // подмигивание, режим настройки морф-таргетов
  // ----------------------------------------------------------------------------
  useControls("FacialExpressions", {
    chat: button(() => chat("Test from development controls", language)),
    winkLeft: button(() => {
      setWinkLeft(true);
      setTimeout(() => setWinkLeft(false), 300);
    }),
    winkRight: button(() => {
      setWinkRight(true);
      setTimeout(() => setWinkRight(false), 300);
    }),
    animation: {
      value: animation,
      options: allAnimations.map((a) => a.name),
      onChange: (value) => setAnimation(value),
    },
    facialExpression: {
      options: Object.keys(facialExpressions),
      onChange: (value) => setFacialExpression(value),
    },
    enableSetupMode: button(() => {
      setupMode = true;
    }),
    disableSetupMode: button(() => {
      setupMode = false;
    }),
    // Печатает в консоль текущие значения морф-таргетов —
    // так были подобраны выражения лица в facialExpressions выше
    logMorphTargetValues: button(() => {
      const emotionValues = {};
      if (nodes.EyeLeft && nodes.EyeLeft.morphTargetDictionary) {
        Object.keys(nodes.EyeLeft.morphTargetDictionary).forEach((key) => {
          if (key === "eyeBlinkLeft" || key === "eyeBlinkRight") {
            return;
          }
          const value =
            nodes.EyeLeft.morphTargetInfluences[
            nodes.EyeLeft.morphTargetDictionary[key]
            ];
          if (value > 0.01) {
            emotionValues[key] = value;
          }
        });
      }
      console.log(JSON.stringify(emotionValues, null, 2));
    }),
  });

  // Панель Leva "MorphTarget" — ползунок для каждого морф-таргета модели
  // (работает в setupMode, для ручного подбора выражений)
  const [, set] = useControls("MorphTarget", () =>
    nodes.EyeLeft && nodes.EyeLeft.morphTargetDictionary
      ? Object.assign(
        {},
        ...Object.keys(nodes.EyeLeft.morphTargetDictionary).map((key) => {
          return {
            [key]: {
              label: key,
              value: 0,
              min: nodes.EyeLeft.morphTargetInfluences[
                nodes.EyeLeft.morphTargetDictionary[key]
              ],
              max: 1,
              onChange: (val) => {
                if (setupMode) {
                  lerpMorphTarget(key, val, 1);
                }
              },
            },
          };
        })
      )
      : {}
  );

  // ----------------------------------------------------------------------------
  // Автоматическое моргание: каждые 1–5 секунд (случайно) глаза закрываются
  // на 200 мс — аватар выглядит живым
  // ----------------------------------------------------------------------------
  useEffect(() => {
    let blinkTimeout;
    const nextBlink = () => {
      blinkTimeout = setTimeout(() => {
        setBlink(true);
        setTimeout(() => {
          setBlink(false);
          nextBlink();
        }, 200);
      }, THREE.MathUtils.randInt(1000, 5000));
    };
    nextBlink();
    return () => clearTimeout(blinkTimeout);
  }, []);

  // ReadyPlayerMe-модели имеют стандартные узлы (Hips, Wolf3D_Body, EyeLeft...) —
  // их рендерим помешово, чтобы работали морф-таргеты.
  // Прочие модели рендерим целиком как единую сцену.
  const hasSpecificNodes = nodes.Hips && nodes.Wolf3D_Body && nodes.EyeLeft;

  return (
    <group {...props} dispose={null} ref={group}>
      {hasSpecificNodes ? (
        <>
          {/* Аватар в стиле ReadyPlayerMe: скелет + отдельные меши
              (тело, одежда, волосы, глаза, голова, зубы) */}
          <primitive object={nodes.Hips} />
          {nodes.Wolf3D_Body && (
            <skinnedMesh
              name="Wolf3D_Body"
              geometry={nodes.Wolf3D_Body.geometry}
              material={materials.Wolf3D_Body}
              skeleton={nodes.Wolf3D_Body.skeleton}
            />
          )}
          {nodes.Wolf3D_Outfit_Bottom && (
            <skinnedMesh
              name="Wolf3D_Outfit_Bottom"
              geometry={nodes.Wolf3D_Outfit_Bottom.geometry}
              material={materials.Wolf3D_Outfit_Bottom}
              skeleton={nodes.Wolf3D_Outfit_Bottom.skeleton}
            />
          )}
          {nodes.Wolf3D_Outfit_Footwear && (
            <skinnedMesh
              name="Wolf3D_Outfit_Footwear"
              geometry={nodes.Wolf3D_Outfit_Footwear.geometry}
              material={materials.Wolf3D_Outfit_Footwear}
              skeleton={nodes.Wolf3D_Outfit_Footwear.skeleton}
            />
          )}
          {nodes.Wolf3D_Outfit_Top && (
            <skinnedMesh
              name="Wolf3D_Outfit_Top"
              geometry={nodes.Wolf3D_Outfit_Top.geometry}
              material={materials.Wolf3D_Outfit_Top}
              skeleton={nodes.Wolf3D_Outfit_Top.skeleton}
            />
          )}
          {nodes.Wolf3D_Hair && (
            <skinnedMesh
              name="Wolf3D_Hair"
              geometry={nodes.Wolf3D_Hair.geometry}
              material={materials.Wolf3D_Hair}
              skeleton={nodes.Wolf3D_Hair.skeleton}
            />
          )}
          {/* У глаз, головы и зубов есть морф-таргеты —
              их обязательно передаём, иначе мимика и липсинк не работают */}
          {nodes.EyeLeft && (
            <skinnedMesh
              name="EyeLeft"
              geometry={nodes.EyeLeft.geometry}
              material={materials.Wolf3D_Eye}
              skeleton={nodes.EyeLeft.skeleton}
              morphTargetDictionary={nodes.EyeLeft.morphTargetDictionary}
              morphTargetInfluences={nodes.EyeLeft.morphTargetInfluences}
            />
          )}
          {nodes.EyeRight && (
            <skinnedMesh
              name="EyeRight"
              geometry={nodes.EyeRight.geometry}
              material={materials.Wolf3D_Eye}
              skeleton={nodes.EyeRight.skeleton}
              morphTargetDictionary={nodes.EyeRight.morphTargetDictionary}
              morphTargetInfluences={nodes.EyeRight.morphTargetInfluences}
            />
          )}
          {nodes.Wolf3D_Head && (
            <skinnedMesh
              name="Wolf3D_Head"
              geometry={nodes.Wolf3D_Head.geometry}
              material={materials.Wolf3D_Skin}
              skeleton={nodes.Wolf3D_Head.skeleton}
              morphTargetDictionary={nodes.Wolf3D_Head.morphTargetDictionary}
              morphTargetInfluences={nodes.Wolf3D_Head.morphTargetInfluences}
            />
          )}
          {nodes.Wolf3D_Teeth && (
            <skinnedMesh
              name="Wolf3D_Teeth"
              geometry={nodes.Wolf3D_Teeth.geometry}
              material={materials.Wolf3D_Teeth}
              skeleton={nodes.Wolf3D_Teeth.skeleton}
              morphTargetDictionary={nodes.Wolf3D_Teeth.morphTargetDictionary}
              morphTargetInfluences={nodes.Wolf3D_Teeth.morphTargetInfluences}
            />
          )}
        </>
      ) : (
        // Не-RPM модель (например, Avaturn) — рендерим сцену целиком
        <primitive object={scene} />
      )}
    </group>
  );
}

// Предзагрузка моделей и анимаций: файлы качаются заранее,
// чтобы при выборе аватара не было паузы
useGLTF.preload("/models/64f1a714fe61576b46f27ca2.glb");
useGLTF.preload("/models/azat.glb");
useGLTF.preload("/models/aspandiyar.glb");
useGLTF.preload("/models/batyr.glb");
useGLTF.preload("/models/mamyrbek.glb");
useGLTF.preload("/models/galamaddin.glb");
useGLTF.preload("/models/avaturn-idle.glb");
useGLTF.preload("/models/animations.glb");
useGLTF.preload("/models/new-animations/Talking_2.glb");
useGLTF.preload("/models/new-animations/Talking_3.glb");
useGLTF.preload("/models/new-animations/Talking_4.glb");
