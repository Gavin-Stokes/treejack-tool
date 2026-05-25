import { BrowserRouter, Routes, Route } from 'react-router-dom';
import AdminPage       from './pages/AdminPage';
import StudyEditorPage from './pages/StudyEditorPage';
import ParticipantPage from './pages/ParticipantPage';
import ResultsPage     from './pages/ResultsPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"                      element={<AdminPage />} />
        <Route path="/studies/new"           element={<StudyEditorPage />} />
        <Route path="/studies/:id/edit"      element={<StudyEditorPage />} />
        <Route path="/studies/:id/results"   element={<ResultsPage />} />
        <Route path="/participate/:token"    element={<ParticipantPage />} />
      </Routes>
    </BrowserRouter>
  );
}
