import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Admin } from './routes/admin/Admin';
import { Present } from './routes/present/Present';
import { Judge } from './routes/judge/Judge';
import { Scores } from './routes/scores/Scores';

function Placeholder({ name }: { name: string }) {
  return (
    <div className="flex h-full items-center justify-center text-slate-500 text-xl">
      {name}
    </div>
  );
}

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
      </Routes>
    </BrowserRouter>
  );
}