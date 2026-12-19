import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { configured } from './supabase';
import { AuthProvider, Protected } from './auth';
import { Home, Login, Register } from './pages/Public';
import { Services, Book, History, Profile, Rate, Garage } from './pages/Customer';
import './styles.css';

const root = createRoot(document.getElementById('root'));

if (!configured) {
  root.render(<div className="center-card card"><h2>Setup needed</h2>
    <p>Copy <code>client-app/.env.example</code> to <code>client-app/.env</code>, fill in your Supabase URL and anon key, then restart <code>npm run dev</code>.</p></div>);
} else {
  const user = el => <Protected>{el}</Protected>;
  root.render(
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/services" element={user(<Services />)} />
          <Route path="/book" element={user(<Book />)} />
          <Route path="/garage" element={user(<Garage />)} />
          <Route path="/history" element={user(<History />)} />
          <Route path="/profile" element={user(<Profile />)} />
          <Route path="/rate/:id" element={user(<Rate />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>,
  );
}
