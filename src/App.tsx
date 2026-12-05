import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Home } from "./pages/Home.tsx";
import { WeekPage } from "./pages/Week.tsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/week/:weekId" element={<WeekPage />} />
      </Routes>
    </BrowserRouter>
  );
}
