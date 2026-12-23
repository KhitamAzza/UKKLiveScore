import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Admin } from './routes/admin/Admin';
import { Present } from './routes/present/Present';
import { Judge } from './routes/judge/Judge';
import { Scores } from './routes/scores/Scores';
import { UploadPortal } from './routes/upload/UploadPortal';

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <Admin />
            </ProtectedRoute>
          }
        />
        <Route
  path="/present"
  element={
    <ProtectedRoute>
      <Present/>
    </ProtectedRoute>
  }
/>
        <Route path="/judge" element={<Judge />} />
        <Route path="/scores" element={<Scores />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
        <Route path="/upload" element={<UploadPortal />} />
      </Routes>
    </BrowserRouter>
  );
}