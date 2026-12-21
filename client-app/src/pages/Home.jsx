import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { Header, ChatWidget } from '../components';
import './home.css';

const services = [
  ['Oil & filter change', 'M2 11h4l4-4h5l4 4 9-4-8 10v6H9l-5-6H2z M8 3h9m-5 0v4 M27 15s-3 4-3 6a3 3 0 0 0 6 0c0-2-3-6-3-6Z', 'Replace old engine oil and the oil filter to keep moving parts lubricated.'],
  ['Brake service', 'M26 19a12 12 0 1 1-13-15 M17 3a13 13 0 0 1 13 13h-6a7 7 0 0 0-7-7Z M19 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M7 16h.3M15 24h.3M10 10h.3M21 22h.3', 'Check for worn pads, unusual noises and braking issues. Choose brake repairs or ABS diagnostics.'],
  ['Engine diagnostics', 'M3 13v10m0-5h4m5-13h9m-4 0v4 M7 12h4l2-3h8l3 5h2v-3h4v14h-4v-4h-2l-2 5h-9l-3-4H7z M18 13l-3 5h4l-3 4', 'Read fault codes and investigate warning lights, rough running or a loss of power.'],
  ['AC service', 'M16 2v28M4 9l24 14M4 23 28 9M12 5l4 4 4-4M12 27l4-4 4 4M5 14l5-2-1-5M23 25l-1-5 5-2M5 18l5 2-1 5M23 7l-1 5 5 2', 'Check cooling performance, refrigerant pressure and vents, or book a leak test.'],
];

function Arrow() {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>;
}

function GuestHeader() {
  const [open, setOpen] = useState(false);
  return <header className="tp-header" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
    <div className="tp-wrap">
      <a className="tp-wordmark" href="#home" onClick={() => setOpen(false)}>
        <img src="/torquepoint-192.png" width="48" height="48" alt="" />Torque<span>Point</span>
      </a>
      <nav aria-label="Main" id="tp-links" className={open ? 'expanded' : ''} onClick={() => setOpen(false)}>
        <a href="#home">Home</a><a href="#services">Services</a><a href="#about">How it works</a><a href="#contact">Contact</a>
        <Link className="tp-mobile-signup" to="/register">Get started</Link>
      </nav>
      <Link to="/login">Sign in</Link>
      <Link className="tp-action" to="/register">Get started <Arrow /></Link>
      <button aria-label="Navigation menu" aria-controls="tp-links" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '×' : '☰'}</button>
    </div>
  </header>;
}

export default function Home() {
  const { profile } = useAuth();
  return <div className="tp-home" id="home">
    {profile ? <Header /> : <GuestHeader />}
    <main>
      <section className="tp-hero">
        <img src="/workshop.webp" fetchPriority="high" alt="" />
        <div className="tp-wrap">
          <div className="tp-kicker">Vehicle service center</div>
          <h1>Expert care.<br/><span>Every mile.</span></h1>
          <p>Book your next service, track repairs in real time and keep your vehicle history in one place.</p>
          <div className="tp-actions">
            <Link className="tp-action" to="/services">Book a service <Arrow /></Link>
            <Link className="tp-action tp-track" to="/history">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>
              Track service
            </Link>
          </div>
        </div>
      </section>
      <section className="tp-wrap tp-section" id="services">
        <div className="tp-heading"><h2>Popular services</h2><Link to="/services">View all services <Arrow /></Link></div>
        <div className="tp-grid">
          {services.map(([name, path, description]) => <details key={name}>
            <summary>
              <svg aria-hidden="true" viewBox="0 0 32 32" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round"><path d={path}/></svg>
              {name}
            </summary>
            <p>{description}</p><Link to="/services">Browse services <Arrow /></Link>
          </details>)}
        </div>
      </section>
      <section className="tp-wrap tp-section" id="about">
        <h2>How it works</h2>
        <div className="tp-steps">
          {[
            ['/services','Book a visit','Choose your vehicle, select services and pick an available time.'],
            ['/history','Follow the work','Check your job status and read updates from the workshop.'],
            ['/history','Keep your records','Review past visits and download your invoices.'],
          ].map(([url,title,text],i) => <Link to={url} key={title}><b>0{i+1}</b><h3>{title}</h3><p>{text}</p></Link>)}
        </div>
      </section>
    </main>
    <footer id="contact">
      <div className="tp-wrap">
        <div><h2>TorquePoint</h2>124 Galle Road, Colombo, Sri Lanka</div>
        <a href="tel:+94112345678">+94 11 234 5678</a>
        <button className="tp-action" onClick={() => window.dispatchEvent(new Event('open-chat'))}>Chat with us <Arrow /></button>
      </div>
    </footer>
    <ChatWidget />
  </div>;
}
