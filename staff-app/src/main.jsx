import { createRoot } from 'react-dom/client';
import { TriangleAlert } from 'lucide-react';
import { configured, useStore, signIn } from './store';
import { AdminApp } from './admin';
import { MechanicApp } from './mechanic';
import { Loading, Login, Overlays } from './ui';
import './styles.css';

function App() {
  const { phase, db, error } = useStore();
  if (!configured) return <main className="page narrow"><section className="panel"><h2>Setup needed</h2><p>Copy <code>staff-app/.env.example</code> to <code>staff-app/.env</code>, fill in your Supabase URL and anon key, then restart.</p></section></main>;
  if (phase === 'out') return <Login title="Workshop sign in" sub="Use the email and password the admin set up for you." reason={error} onSubmit={signIn} />;
  if (!db) return <main className="page narrow">{error ? <p role="alert">{error} Trying again every few seconds.</p> : <Loading>Loading the workshop…</Loading>}</main>;
  return (
    <>
      {(error || db.setup) && <p className="banner" role="alert"><TriangleAlert size={18} aria-hidden />{error ? `${error} Showing the last known jobs.` : db.setup}</p>}
      {db.me.role === 'mechanic' ? <MechanicApp user={db.me} /> : <AdminApp user={db.me} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<><App /><Overlays /></>);
