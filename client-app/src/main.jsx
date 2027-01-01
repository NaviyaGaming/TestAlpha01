import '@fontsource-variable/inter/index.css';
import '@fortawesome/fontawesome-free/css/fontawesome.min.css';
import '@fortawesome/fontawesome-free/css/solid.min.css';
import '@fortawesome/fontawesome-free/css/regular.min.css';
import { lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { configured } from './supabase';
import { AuthProvider, Protected } from './auth';
import Home from './pages/Home';
import './pages/booking.css';
import './pages/garage.css';
import './pages/tracking.css';
import './pages/profile.css';
import './pages/invoice.css';
import './styles.css';
import './responsive.css';
import './customer.css';

// The homepage needs neither the sign-in forms nor the vehicle catalogue.
const page = (load, name) => lazy(async () => ({ default: (await load())[name] }));
const auth = () => import('./pages/Public');
const customer = () => import('./pages/Customer');
const Login = page(auth, 'Login');
const Register = page(auth, 'Register');
const ForgotPassword = page(auth, 'ForgotPassword');
const ResetPassword = page(auth, 'ResetPassword');
const Services = page(customer, 'Services');
const Book = page(customer, 'Book');
const Garage = page(customer, 'Garage');
const History = page(customer, 'History');
const Profile = page(customer, 'Profile');
const Rate = page(customer, 'Rate');

function RouteStart() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

const root = createRoot(document.getElementById('root'));

if (!configured) {
  root.render(<div className="center-card card"><h2>Setup needed</h2>
    <p>Copy <code>client-app/.env.example</code> to <code>client-app/.env</code>, fill in your Supabase URL and anon key, then restart <code>npm run dev</code>.</p></div>);
} else {
  const user = el => <Protected>{el}</Protected>;
  root.render(
    <BrowserRouter>
      <RouteStart />
      <AuthProvider>
        <Suspense fallback={<div className="loading" role="status">Loading…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/services" element={user(<Services />)} />
            <Route path="/book" element={user(<Book />)} />
            <Route path="/garage" element={user(<Garage />)} />
            <Route path="/history" element={user(<History />)} />
            <Route path="/profile" element={user(<Profile />)} />
            <Route path="/rate/:id" element={user(<Rate />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>,
  );
}
