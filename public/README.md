# public/ — статические файлы

Всё из этой папки Vite раздаёт как есть по корневому пути
(например, `public/models/azat.glb` доступен как `/models/azat.glb`).

## models/ — 3D-модели аватаров и анимации

| Файл | Что это |
|---|---|
| `64f1a714fe61576b46f27ca2.glb` | **Аватар по умолчанию** — учительница Айгерім (ReadyPlayerMe) |
| `64f1a714fe61576b46f27ca3.glb`, `asyl-avatar.glb`, `tomitis-avatar.glb`, `male-avatar.glb`, `rahatbek.glb` | Другие аватары ReadyPlayerMe |
| `azat.glb`, `aspandiyar.glb`, `batyr.glb`, `mamyrbek.glb`, `galamaddin.glb` | Мужские аватары **Avaturn** (у них другой скелет — см. `isAvaturnModel` в Avatar.jsx) |
| `animations.glb` | **Базовая библиотека анимаций**: Idle, Talking_0, Talking_1 и др. Применяется к любому RPM-аватару |
| `avaturn-idle.glb` | Отдельная idle-анимация для Avaturn-аватаров |
| `new-animations/Talking_2..4.glb` | Дополнительные говорящие жесты (ReadyPlayerMe Animation Library) |
| `new-animations/F_Talking_Variations_*.fbx` | Те же жесты в исходном FBX (не используются напрямую) |
| `rpm.fbx` | Исходник модели (не используется приложением) |

Как это работает: GLB-модель аватара содержит только скелет и меши,
а анимации подгружаются из отдельных файлов и применяются к скелету
(см. `useAnimations` в `src/components/Avatar.jsx`).

## animations/ — исходные FBX-анимации (Mixamo)

`Talking_0..2.fbx`, `Standing Idle.fbx`, `Angry.fbx`, `Laughing.fbx` и др. —
исходники, из которых собран `models/animations.glb`. Приложение их напрямую
не загружает; хранятся, чтобы можно было пересобрать/добавить анимации
(конвертация FBX → GLB, например, через Blender).

## environments/ — 3D-окружения

| Файл | Что это |
|---|---|
| `minimalistic_modern_office.glb` | «Modern Office» — окружение по умолчанию |
| `small_office.glb` | «Small Office» — второй вариант (в нём камера и аватар развёрнуты на 180°) |

Параметры размещения каждого окружения (позиция, масштаб, поворот)
заданы в словаре `environmentModels` в `src/components/ClassroomExperience.jsx`.
Есть и запасной вариант «класс», собранный из простой геометрии прямо в коде —
он работает без GLB-файлов.

## Прочее

- `issai logo.png` — логотип ISSAI (подвал стартовой страницы)
- `favicon.ico` — иконка вкладки браузера
