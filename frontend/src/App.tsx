import { Route, Routes } from "react-router-dom";
import FfmpegBanner from "./components/FfmpegBanner";
import { ToastProvider } from "./components/ui";
import EditorView from "./pages/EditorView";
import LibraryView from "./pages/LibraryView";

export default function App() {
  return (
    <ToastProvider>
      <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
        <FfmpegBanner />
        <div style={{ flex: 1, minHeight: 0 }}>
          <Routes>
            <Route path="/" element={<LibraryView />} />
            <Route path="/videos/:id" element={<EditorView />} />
          </Routes>
        </div>
      </div>
    </ToastProvider>
  );
}
