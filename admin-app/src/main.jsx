import { Inventory } from './pages/Inventory';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { configured } from './supabase';
import { AuthProvider, Protected } from './auth';
import { Login } from './pages/Login';
import { Mechanic } from './pages/Mechanic';
import { AdminLayout, Dashboard, JobCards, AdminServices, AdminMechanics, AdminCalendar, AdminChat } from './pages/Admin';
import { DialogHost } from './dialog';
import './styles.css';

const root = createRoot(document.getElementById('root'));

if (!configured) {
  root.render(<div className="center-card card"><h2>Setup needed</h2>
    <p>Copy <code>admin-app/.env.example</code> to <code>admin-app/.env</code>, fill in your Supabase URL and anon key, then restart <code>npm run dev</code>.</p></div>);
} else {
  root.render(
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/jobs" element={<Protected roles={['mechanic']}><Mechanic /></Protected>} />
          <Route path="/" element={<Protected roles={['admin', 'staff']}><AdminLayout /></Protected>}>
            <Route index element={<Dashboard />} />
            <Route path="job-cards" element={<JobCards />} />
            <Route path="inventory" element={<Protected roles={['admin']}><Inventory /></Protected>} />
            <Route path="services" element={<Protected roles={['admin']}><AdminServices /></Protected>} />
            <Route path="mechanics" element={<Protected roles={['admin']}><AdminMechanics /></Protected>} />
            <Route path="calendar" element={<AdminCalendar />} />
            <Route path="chat" element={<AdminChat />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <DialogHost />
      </AuthProvider>
    </BrowserRouter>,
  );
}
