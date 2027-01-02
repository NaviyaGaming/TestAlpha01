import { Inventory } from './pages/Inventory';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { configured } from './supabase';
import { AuthProvider, Protected } from './auth';
import { Login } from './pages/Login';
import { Mechanic } from './pages/Mechanic';
import { AdminLayout, Dashboard, JobCards, AdminServices, AdminTeam, AdminCalendar, AdminChat } from './pages/Admin';
import { Customers } from './pages/Customers';
import { HR } from './pages/HR';
import { PR } from './pages/PR';
import { Empty, Overlays } from '../../ui/ui.jsx';
import './styles.css';

const root = createRoot(document.getElementById('root'));

if (!configured) {
  root.render(<main className="page narrow"><Empty title="Setup needed">
    <p>Copy <code>admin-app/.env.example</code> to <code>admin-app/.env</code>, fill in your Supabase URL and anon key, then restart <code>npm run dev</code>.</p></Empty></main>);
} else {
  root.render(
    <BrowserRouter useTransitions={false}>{/* page changes animate through glide() instead */}
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/jobs" element={<Protected roles={['mechanic']}><Mechanic /></Protected>} />
          <Route path="/" element={<Protected roles={['admin', 'staff']}><AdminLayout /></Protected>}>
            <Route index element={<JobCards />} />
            <Route path="overview" element={<Dashboard />} />
            <Route path="job-cards" element={<Navigate to="/" replace />} />
            <Route path="inventory" element={<Protected roles={['admin']}><Inventory /></Protected>} />
            <Route path="services" element={<Protected roles={['admin']}><AdminServices /></Protected>} />
            <Route path="staff" element={<Protected roles={['admin']}><AdminTeam /></Protected>} />
            <Route path="customers" element={<Customers />} />
            <Route path="hr" element={<Protected roles={['admin']}><HR /></Protected>} />
            <Route path="pr" element={<Protected roles={['admin']}><PR /></Protected>} />
            <Route path="calendar" element={<AdminCalendar />} />
            <Route path="chat" element={<AdminChat />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Overlays />
      </AuthProvider>
    </BrowserRouter>,
  );
}
