import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { configured } from './supabase';
import { AuthProvider, Protected } from './auth';
import { Shell } from './components';
import { Home } from './pages/Home';
import { Empty, Loading, Overlays } from '../../ui/ui.jsx';
import './styles.css';

// The home page needs neither the sign-in forms nor the list of every make and model.
const page = (load, name) => lazy(async () => ({ default: (await load())[name] }));
const entry = () => import('./pages/Entry');
const Login = page(entry, 'Login');
const Register = page(entry, 'Register');
const ForgotPassword = page(entry, 'ForgotPassword');
const ResetPassword = page(entry, 'ResetPassword');
const Booking = page(() => import('./pages/Booking'), 'Booking');
const Garage = page(() => import('./pages/Garage'), 'Garage');
const Bookings = page(() => import('./pages/Bookings'), 'Bookings');
const Profile = page(() => import('./pages/Profile'), 'Profile');
const Rate = page(() => import('./pages/Rate'), 'Rate');

const root = createRoot(document.getElementById('root'));

if (!configured) {
  root.render(<main className="page narrow"><Empty title="Setup needed">
    <p>Copy <code>client-app/.env.example</code> to <code>client-app/.env</code>, fill in your Supabase URL and anon key, then restart <code>npm run dev</code>.</p></Empty></main>);
} else {
  root.render(
    <BrowserRouter useTransitions={false}>{/* page changes animate through glide() instead */}
      <AuthProvider>
        <Suspense fallback={<main className="page narrow"><Loading /></main>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route element={<Shell />}>
              <Route path="/" element={<Home />} />
              <Route element={<Protected />}>
                <Route path="/services" element={<Booking />} />
                <Route path="/garage" element={<Garage />} />
                <Route path="/history" element={<Bookings />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/rate/:id" element={<Rate />} />
              </Route>
            </Route>
            <Route path="/book" element={<Navigate to="/services" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <Overlays />
      </AuthProvider>
    </BrowserRouter>,
  );
}
