// ============================================================================
// App.jsx — КОРНЕВОЙ КОМПОНЕНТ И МАРШРУТИЗАЦИЯ (роутинг)
// ----------------------------------------------------------------------------
// Определяет, какая страница показывается по какому адресу (URL):
//
//   "/"               → LandingPage      — стартовый экран с настройками
//                                          (язык, окружение, голос)
//   "/classroom"      → ClassroomPage    — главный экран: 3D-аватар + чат
//   "/animation-test" → AnimationTestPage — служебная страница для
//                                          тестирования анимаций аватара
//
// Всё приложение обёрнуто в <ChatProvider> — это React-контекст из
// hooks/useChat.jsx, который хранит общее состояние чата (сообщения,
// язык, метрики) и даёт доступ к нему ЛЮБОМУ компоненту без передачи
// пропсов вручную по цепочке.
// ============================================================================
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { LandingPage } from "./components/LandingPage";
import { ClassroomPage } from "./components/ClassroomPage";
import { AnimationTestPage } from "./components/AnimationTestPage";
import { ChatProvider } from "./hooks/useChat";

function App() {
  return (
    // ChatProvider должен быть СНАРУЖИ роутера, чтобы состояние чата
    // (язык, история) сохранялось при переходах между страницами
    <ChatProvider>
      <Router>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/classroom" element={<ClassroomPage />} />
          <Route path="/animation-test" element={<AnimationTestPage />} />
        </Routes>
      </Router>
    </ChatProvider>
  );
}

export default App;
