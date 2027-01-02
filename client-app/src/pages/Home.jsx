import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../api';
import { SLOTS } from '../lib';
import { glide } from '../../../ui/ui.jsx';

// "9:00 AM to 5:00 PM", from the times people can book.
const HOURS = [SLOTS[0].split(' - ')[0], SLOTS.at(-1).split(' - ')[1]].map(t => t.replace(/^0/, '')).join(' to ');

const SERVICES = [
  ['Oil and filter change', 'Old engine oil drained, new oil and a new filter fitted.'],
  ['Brake service', 'Pads, discs and fluid checked. ABS faults traced.'],
  ['Engine diagnostics', 'Fault codes read, and the cause of a warning light or rough running found.'],
  ['AC service', 'Gas pressure, leaks and cooling tested.'],
];

export function Home() {
  const navigate = useNavigate();
  const [shop, setShop] = useState({});
  useEffect(() => { fetch(API_BASE + '/business').then(r => r.json()).then(b => b.name && setShop(b), () => {}); }, []);

  function start(e) {
    e.preventDefault();
    const plate = new FormData(e.target).get('plate').trim().toUpperCase();
    glide(() => { navigate('/services', { state: plate ? { plate } : undefined }); scrollTo(0, 0); });
  }

  return <>
    <main className="home">
      <section className="hero">
        <h1>Book your vehicle in for a service</h1>
        <form onSubmit={start}>
          <label htmlFor="plate">Your number plate</label>
          <input id="plate" name="plate" className="plate" maxLength={20} placeholder="CAB-1234" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          <button className="btn primary big">Pick services and a time</button>
        </form>
        <p className="muted">Open Monday to Saturday, {HOURS}. You see every price before you book, and you pay at the counter.</p>
      </section>
      <section>
        <h2>Common services</h2>
        <dl className="offer-list pairs">{SERVICES.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
      </section>
      <section>
        <h2>After you book</h2>
        <dl className="offer-list">
          <div><dt>Bring the vehicle at your time</dt><dd>We note its condition with you when you hand over the key.</dd></div>
          <div><dt>Follow the work</dt><dd>Your bookings page shows the stage it is at, and any message from the workshop.</dd></div>
          <div><dt>Keep the record</dt><dd>Invoices and past visits stay in your account.</dd></div>
        </dl>
      </section>
    </main>
    <footer className="foot">
      <div>
        <p><strong>{shop.name || 'TorquePoint'}</strong><br />{shop.address}</p>
        <p>{shop.phone && <a href={'tel:' + shop.phone.replace(/[^\d+]/g, '')}>{shop.phone}</a>}{shop.email && <><br /><a href={'mailto:' + shop.email}>{shop.email}</a></>}</p>
      </div>
    </footer>
  </>;
}
