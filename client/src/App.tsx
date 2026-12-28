import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { Landing } from './pages/Landing.tsx';
import { Login } from './pages/Login.tsx';
import { NurseDashboard } from './pages/NurseDashboard.tsx';
import { PatientAccess, PatientPortal } from './pages/PatientPortal.tsx';
import { PublicDisplay } from './pages/PublicDisplay.tsx';
import { SuperAdmin } from './pages/SuperAdmin.tsx';
import { common } from './translations/common.ts';
import { useI18n } from './translations/i18n.tsx';

function NotFound() {
  const { tr } = useI18n();
  return (
    <main className="grid min-h-dvh place-content-center gap-4 text-center">
      <h1 className="text-2xl font-bold">{tr(common.notFound)}</h1>
      <Link to="/" className="font-semibold text-teal-deep underline">{tr(common.home)}</Link>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/nurse" element={<NurseDashboard />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/super-admin" element={<SuperAdmin />} />
        <Route path="/display" element={<PublicDisplay />} />
        <Route path="/display/:code" element={<PublicDisplay />} />
        <Route path="/patient" element={<PatientPortal />} />
        <Route path="/patient/:token" element={<PatientAccess />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
