// The one set of components for the customer site and the admin and staff apps. Looks and motion live in ui.css; icons are lucide-react.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, EllipsisVertical, Eye, EyeOff, Search, Star, TriangleAlert, X } from 'lucide-react';
import './ui.css';

// ---------- motion ----------
// Makes a change as one movement: anything with the same viewTransitionName before and after travels between the two.
// Browsers without view transitions, and people who ask for less motion, just get the change.
const still = matchMedia('(prefers-reduced-motion: reduce)');
export function glide(update) {
  if (!document.startViewTransition || still.matches || document.hidden) return update();
  document.startViewTransition(() => flushSync(update)).ready.catch(() => {}); // rejects when a newer one takes over
}

// Keeps --x and --w on a strip at the child marked data-on; the CSS marker slides there.
function useMarker(on) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const place = () => {
      const at = el.querySelector('[data-on]');
      el.style.setProperty('--w', (at?.offsetWidth || 0) + 'px');
      if (!at) return;
      el.style.setProperty('--x', at.offsetLeft + 'px');
      if (el.scrollWidth > el.clientWidth) el.scrollLeft = at.offsetLeft + at.offsetWidth / 2 - el.clientWidth / 2;
    };
    const sizes = new ResizeObserver(place);
    place();
    [el, ...el.children].forEach(x => sizes.observe(x)); // the web font changes the widths when it arrives
    return () => sizes.disconnect();
  }, [on]);
  return ref;
}

// ---------- frame ----------
// A saved dark theme is applied in each app's index.html, before the first paint.
function DarkMode() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  function change(e) {
    const on = e.target.checked;
    setDark(on);
    if (on) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    localStorage.setItem('theme', on ? 'dark' : 'light');
  }
  return <label className="switch" onClick={e => e.stopPropagation()}>Dark mode<input type="checkbox" role="switch" checked={dark} onChange={change} /></label>;
}

// nav: [path, label] pairs. link(path) gives the props for an <a>, so each app keeps its own router.
// children: more account menu items, or for a visitor who isn't signed in, what the bar shows instead of the menu.
export function TopBar({ nav = [], at, link, user, role, onSignOut, children }) {
  const strip = useMarker(at);
  return (
    <header className="topbar">
      <a className="brand" {...link('')}><img src="/logo-mark.png" alt="" />TorquePoint</a>
      <nav className="tabs" aria-label="Main" ref={strip}>
        {nav.map(([path, label]) => <a key={label} {...link(path)} aria-current={at === path ? 'page' : undefined} data-on={at === path || undefined}>{label}</a>)}
      </nav>
      {!user ? children : <Menu label="Your account" className="account" trigger={<><Avatar name={user.name || user.email} /><span>{user.name || user.email}<small>{role}</small></span></>}>
        <div className="menu-head">{user.name || user.email}<small>{user.name && user.email ? user.email : role}</small></div>
        {children}
        <DarkMode />
        <button role="menuitem" onClick={onSignOut}>Sign out</button>
      </Menu>}
    </header>
  );
}

export function PageHead({ title, sub, back, children }) {
  return (
    <header className="page-head">
      <div>
        {back && <a className="back" {...back}><ChevronLeft size={18} aria-hidden />{back.children}</a>}
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children && <div className="head-actions">{children}</div>}
    </header>
  );
}

// The pages outside the app: sign in, register, reset a password. home: link props for the plate.
export function Entry({ title, sub, home, children }) {
  return (
    <main className="login"><div>
      {home ? <a className="plate" {...home}>TORQUEPOINT</a> : <span className="plate">TORQUEPOINT</span>}
      <h1>{title}</h1>
      {sub && <p className="sub">{sub}</p>}
      {children}
    </div></main>
  );
}

// onSubmit(values) throws to show why it was refused.
export function EntryForm({ submit, doing = 'Saving…', reason, onSubmit, children }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    setBusy(true); setError('');
    try { await onSubmit(values); } catch (err) { setError(err.message); }
    setBusy(false);
  }
  return (
    <form onSubmit={send}>
      {children}
      {(error || reason) && !busy && <p className="alert" role="alert">{error || reason}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? doing : submit}</button>
    </form>
  );
}

export const Login = ({ reason, onSubmit, forgot, children, ...page }) => (
  <Entry {...page}>
    <EntryForm submit="Sign in" doing="Signing in…" reason={reason} onSubmit={f => onSubmit(f.email.trim(), f.password)}>
      <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
      <Field label="Password"><Password name="password" autoComplete="current-password" required /></Field>
      {forgot}
    </EntryForm>
    {children}
  </Entry>
);

export const GoogleButton = ({ onClick }) => <>
  <p className="or">or</p>
  <button type="button" className="btn big" onClick={onClick}>
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
    Continue with Google
  </button>
</>;

// ---------- small pieces ----------
// id: the job it belongs to. The plate then travels from the board to the job page and back.
export const Plate = ({ no, big, id }) => <span className={'plate' + (big ? ' big' : '') + (no ? '' : ' none')} style={id && { viewTransitionName: 'plate-' + id }}>{no || 'No plate'}</span>;
export const Avatar = ({ name }) => <span className="avatar" title={name} aria-hidden>{(name || '?').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()}</span>;
export const Badge = ({ tone = '', children }) => <span className={'badge ' + tone}>{children}</span>; // tone: go, soon or stop
export const Bar = ({ value, of, label }) => <span className="bar" role="img" aria-label={label}><span style={{ width: `${of ? (value / of) * 100 : 0}%` }} /></span>;
// A rating. With onChange it is the picker.
export const Stars = ({ n, onChange }) => (
  <span className={'stars' + (onChange ? ' pick' : '')} role={onChange ? 'radiogroup' : 'img'} aria-label={onChange ? 'Rating' : `${n} out of 5`}>
    {[1, 2, 3, 4, 5].map(i => {
      const star = <Star key={i} size={onChange ? 36 : 16} className={i <= n ? 'on' : ''} aria-hidden />;
      return onChange ? <button type="button" key={i} role="radio" aria-checked={n === i} aria-label={`${i} out of 5`} onClick={() => onChange(i)}>{star}</button> : star;
    })}
  </span>
);
// Where a vehicle is, or where a form is. onPick(i) makes the finished steps buttons that go back.
export const Track = ({ steps, at, onPick, label }) => (
  <ol className="track" aria-label={label}>
    {steps.map((s, i) => (
      <li key={s} className={i < at ? 'past' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
        {onPick ? <button type="button" disabled={i >= at} onClick={() => onPick(i)}>{s}</button> : <span>{s}</span>}
      </li>
    ))}
  </ol>
);
// [step, dir, setStep] for a form in steps. Put dir on the step's data-dir and it slides in from that side.
export function useSteps() {
  const [[step, dir], set] = useState([0, 0]);
  return [step, dir, to => { set([to, Math.sign(to - step)]); scrollTo(0, 0); }];
}
export const Loading = ({ children = 'Loading…' }) => <p className="loading" role="status">{children}</p>;
export const Empty = ({ title, children }) => <section className="empty"><h2>{title}</h2>{children}</section>;

// Runs fn now and every ms. Skips while the tab is hidden, never overlaps a slow request,
// and refreshes immediately when the tab becomes visible again.
export function usePoll(fn, ms, deps = []) {
  useEffect(() => {
    let alive = true, busy = false;
    const tick = async () => {
      if (!alive || busy || document.hidden) return;
      busy = true;
      try { await fn(); } catch { /* the caller shows its own errors */ } finally { busy = false; }
    };
    tick();
    const t = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, deps);
}

// ---------- fields ----------
export function Field({ label, optional, hint, big, inline, children }) {
  return (
    <label className={'field' + (big ? ' big' : '') + (inline ? ' inline' : '')}>
      <span>{label}{optional && <small>Optional</small>}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Password(props) {
  const [show, setShow] = useState(false);
  return (
    <span className="password">
      <input {...props} type={show ? 'text' : 'password'} />
      <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </span>
  );
}

export const SearchBox = ({ value, onChange, placeholder, label = placeholder, wide }) => (
  <label className={'search' + (wide ? ' wide' : '')}>
    <Search size={18} aria-hidden />
    <input type="search" placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} aria-label={label} />
  </label>
);

export const Switch = ({ label, ...input }) => <label className="switch"><input type="checkbox" role="switch" {...input} /><span>{label}</span></label>;

// Tap-to-pick buttons. Strings or { value, label, hint }. multi = array value, else single (tap again to clear).
export function Chips({ options, value, onChange, multi, label, small }) {
  return (
    <div className={'chips' + (small ? ' small' : '')} role="group" aria-label={label}>
      {options.map(o => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        const on = multi ? value.includes(opt.value) : value === opt.value;
        const next = multi ? (on ? value.filter(v => v !== opt.value) : [...value, opt.value]) : on ? null : opt.value;
        return (
          <button type="button" key={opt.value} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange(next)}>
            {on && multi && <Check size={16} aria-hidden />}{opt.label}{opt.hint != null && <small>{opt.hint}</small>}
          </button>
        );
      })}
    </div>
  );
}

// Two to four answers side by side. options: { value, label }.
export function Seg({ options, value, onChange, label, wide }) {
  const strip = useMarker(value);
  return (
    <div className={'seg' + (wide ? ' wide' : '')} role="radiogroup" aria-label={label} data-value={value || undefined} ref={strip}>
      {options.map(o => <button type="button" key={o.value} role="radio" aria-checked={value === o.value} data-on={value === o.value || undefined} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

// Sections of one page or sheet. options: [key, label]. children: what the open one shows.
export function Tabs({ options, value, onChange, label, children }) {
  const strip = useMarker(value);
  return <>
    <div className="tabs" role="tablist" aria-label={label} ref={strip}>
      {options.map(([key, text]) => <button type="button" key={key} role="tab" aria-selected={value === key} data-on={value === key || undefined} onClick={() => onChange(key)}>{text}</button>)}
    </div>
    <div className="tab-panel" role="tabpanel" key={value}>{children}</div>
  </>;
}

// A whole-row tick box: easy to hit with a thumb or a gloved finger.
export const CheckRow = ({ on, disabled, onClick, children }) => (
  <button type="button" className={'check-row' + (on ? ' on' : '')} aria-pressed={on} disabled={disabled} onClick={onClick}>
    <span className="box" aria-hidden><Check size={18} strokeWidth={3} /></span><span>{children}</span>
  </button>
);

// Themed replacement for <select> and <input list>, which the browser draws itself.
// Controlled (value + onChange) or uncontrolled inside a form (name, cleared by form.reset()).
// options: strings or { value, label, icon }. searchable: type to filter. allowCustom: typed text is kept as the value.
export function Select({ value: controlled, onChange: report, options = [], placeholder = 'Select', searchable = false, allowCustom = false,
  disabled, required, name, small, maxLength, defaultValue = '', 'aria-label': ariaLabel }) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const onChange = v => { setOwn(v); report?.(v); };
  const items = options.map(o => (typeof o === 'object' ? o : { value: o, label: o }));
  const current = items.find(o => String(o.value) === String(value));
  const typing = searchable || allowCustom;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null); // null = not filtering yet, show every option
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(null);
  const wrap = useRef(null), field = useRef(null), list = useRef(null);
  const listId = useId();

  const q = (query ?? '').trim().toLowerCase();
  const starts = o => String(o.label).toLowerCase().startsWith(q);
  const shown = q ? items.filter(o => String(o.label).toLowerCase().includes(q)).sort((a, b) => starts(b) - starts(a)) : items;

  const place = () => {
    const r = wrap.current.getBoundingClientRect();
    const below = innerHeight - r.bottom, up = below < 240 && r.top > below;
    setPos({ left: r.left, width: Math.max(r.width, 180), ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }), maxHeight: Math.min(300, (up ? r.top : below) - 16) });
  };
  const show = () => { if (disabled || open) return; place(); setOpen(true); setActive(Math.max(0, items.indexOf(current))); };
  const close = () => { setOpen(false); setQuery(null); };
  const pick = o => { onChange(o.value); close(); if (!typing) field.current.focus(); };

  // Close on outside click; follow the field when the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    const down = e => !wrap.current.contains(e.target) && !list.current?.contains(e.target) && close();
    const move = e => !list.current?.contains(e.target) && place();
    addEventListener('pointerdown', down); addEventListener('scroll', move, true); addEventListener('resize', place);
    return () => { removeEventListener('pointerdown', down); removeEventListener('scroll', move, true); removeEventListener('resize', place); };
  }, [open]);
  useEffect(() => {
    const form = wrap.current.closest('form'), clear = () => setOwn(defaultValue);
    form?.addEventListener('reset', clear);
    return () => form?.removeEventListener('reset', clear);
  }, []);
  useLayoutEffect(() => { list.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active, open]);

  function key(e) {
    const step = d => { e.preventDefault(); if (!open) return show(); setActive(i => Math.min(shown.length - 1, Math.max(0, i + d))); };
    if (e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowUp') step(-1);
    else if (e.key === 'Home' && open && !typing) { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' && open && !typing) { e.preventDefault(); setActive(shown.length - 1); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close();
    else if (e.key === 'Enter' || (e.key === ' ' && !typing)) {
      if (open && shown[active]) { e.preventDefault(); pick(shown[active]); }
      else if (!typing) { e.preventDefault(); show(); }
      else close(); // typed text with no match: keep it, let Enter submit the form
    } else if (!typing && e.key.length === 1) { // type-ahead: jump to the next option starting with that letter
      const from = open ? active + 1 : items.indexOf(current) + 1;
      const hit = [...items.slice(from), ...items.slice(0, from)].find(o => String(o.label).toLowerCase().startsWith(e.key.toLowerCase()));
      if (hit) open ? setActive(items.indexOf(hit)) : onChange(hit.value);
    }
  }

  const a11y = { role: 'combobox', 'aria-expanded': open, 'aria-controls': listId, 'aria-haspopup': 'listbox', 'aria-label': ariaLabel,
    'aria-activedescendant': open && shown[active] ? `${listId}-${active}` : undefined, onKeyDown: key, disabled };

  return (
    <div ref={wrap} className={'select' + (open ? ' open' : '') + (small ? ' small' : '')}>
      {typing ? (
        <input ref={field} {...a11y} name={name} required={required} maxLength={maxLength} autoComplete="off" placeholder={placeholder}
          value={query ?? (current ? current.label : value)} onFocus={show} onClick={e => { show(); if (!allowCustom && query === null) e.target.select(); }} // typing replaces the last choice
          onChange={e => { setQuery(e.target.value); setActive(0); if (!open) show(); if (allowCustom) onChange(e.target.value); }}
          onBlur={() => !allowCustom && query !== null && setTimeout(() => setQuery(null), 150)} />
      ) : <>
        <button ref={field} type="button" {...a11y} className={current ? '' : 'placeholder'} onClick={() => (open ? close() : show())}><span>{current ? current.label : placeholder}</span></button>
        {(name || required) && <input className="select-proxy" tabIndex={-1} aria-hidden="true" name={name} required={required} value={value} onChange={() => {}} onFocus={() => field.current.focus()} />}
      </>}
      <ChevronDown className="select-caret" size={16} aria-hidden />
      {open && pos && createPortal(
        <ul ref={list} id={listId} role="listbox" className="select-menu" style={pos} onMouseDown={e => e.preventDefault()}>
          {shown.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o === current} className={(i === active ? 'active' : '') + (o === current ? ' chosen' : '')}
              onMouseEnter={() => setActive(i)} onClick={e => { e.preventDefault(); pick(o); }}>
              {o.icon}<span>{o.label}</span>{o === current && <Check size={16} aria-hidden />}
            </li>
          ))}
          {!shown.length && <li className="select-empty">{allowCustom && q ? `Use "${query.trim()}"` : 'No matches'}</li>}
        </ul>, wrap.current.closest('dialog') || document.body)}
    </div>
  );
}

// ---------- menus, sheets, questions, messages ----------
// A native popover, so it sits above tables and sheets, and a click outside or Esc closes it.
export function Menu({ label, className = '', trigger = <EllipsisVertical size={18} />, children }) {
  const id = useId(), button = useRef(null), menu = useRef(null);
  const close = () => menu.current?.hidePopover();
  const items = () => [...menu.current.querySelectorAll('a, button:not(:disabled), input')];
  function place(e) {
    if (e.newState !== 'open') return;
    const r = button.current.getBoundingClientRect(), up = innerHeight - r.bottom < menu.current.childElementCount * 44 + 24 && r.top > innerHeight / 2;
    Object.assign(menu.current.style, { right: document.documentElement.clientWidth - r.right + 'px', top: up ? 'auto' : r.bottom + 4 + 'px', bottom: up ? innerHeight - r.top + 4 + 'px' : 'auto' });
    addEventListener('scroll', close, { capture: true, once: true });
  }
  function move(e) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = items();
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  }
  return <>
    <button ref={button} type="button" className={'icon-btn ' + className} aria-label={label} title={className ? undefined : label} aria-haspopup="menu" popoverTarget={id}>{trigger}</button>
    <div ref={menu} id={id} popover="auto" role="menu" className="menu" onBeforeToggle={place} onToggle={e => e.newState === 'open' && items()[0]?.focus()} onKeyDown={move} onClick={close}>{children}</div>
  </>;
}

// Popup. Close it through the dialog itself (closeSheet, Esc, a click outside), and onClose runs once it has left the screen.
export const closeSheet = el => el.closest('dialog').close();
export function Sheet({ title, sub, busy, size = '', onClose, children }) {
  const ref = useRef(null), id = useId();
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    ref.current.querySelector('input:not([type="radio"], [role="combobox"], .select-proxy), textarea')?.focus(); // autoFocus can't work while the dialog is still closed
  }, []);
  async function left(e) {
    const el = ref.current;
    if (!el || e.target !== el) return;
    await Promise.allSettled(el.getAnimations().map(a => a.finished));
    onClose();
  }
  return (
    <dialog ref={ref} className={'sheet ' + size} aria-labelledby={id} onClose={left} onCancel={e => busy && e.preventDefault()} onClick={e => e.target === ref.current && !busy && ref.current.close()}>
      <div className="sheet-inner">
        <header className="sheet-head">
          <div><h2 id={id}>{title}</h2>{sub && <p>{sub}</p>}</div>
          <button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={() => ref.current.close()}><X size={22} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

// A sheet with a form. onSubmit(values) saves; if it throws, the sheet stays open and says why.
export function FormSheet({ submit = 'Save', keep = 'Cancel', danger, disabled, noValidate, onSubmit, children, ...sheet }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setError('');
    try { await onSubmit(Object.fromEntries(new FormData(form))); closeSheet(form); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <Sheet busy={busy} {...sheet}>
      <form onSubmit={send} noValidate={noValidate}>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <footer className="sheet-foot">
          <button type="button" className="btn" disabled={busy} onClick={e => closeSheet(e.currentTarget)}>{keep}</button>
          <button className={'btn ' + (danger ? 'danger' : 'primary')} disabled={busy || disabled}>{busy ? 'Saving…' : submit}</button>
        </footer>
      </form>
    </Sheet>
  );
}

// if (!await ask({ title: 'Delete service?', message: '…', confirm: 'Delete', danger: true })) return;
let show = () => {};
export const ask = question => new Promise(resolve => show({ ...question, resolve }));
// toast('Saved.') or toast(error.message, true)
let push = () => {}, toasts = 0;
export const toast = (msg, bad) => push(msg, bad);

// Draws the questions and messages above. Render it once.
export function Overlays() {
  const [q, setQ] = useState(null);
  const [list, setList] = useState([]);
  const box = useRef(null);
  useEffect(() => {
    show = setQ;
    const change = (id, patch) => setList(l => l.flatMap(t => (t.id === id ? (patch ? [{ ...t, ...patch }] : []) : [t])));
    push = (msg, bad) => {
      const id = ++toasts;
      setList(l => [...l.slice(-2), { id, msg, bad }]);
      if (document.querySelector('dialog[open]')) box.current.hidePopover(); // come back on top of the open sheet
      box.current.showPopover();
      setTimeout(() => { change(id, { gone: true }); setTimeout(change, 250, id); }, bad ? 7000 : 3500);
    };
    box.current.showPopover();
  }, []);
  return <>
    {q && <FormSheet size="ask" title={q.title} submit={q.confirm} keep={q.keep} danger={q.danger} onSubmit={async () => q.resolve(true)}
      onClose={() => { q.resolve(false); setQ(now => (now === q ? null : now)); }}><p>{q.message}</p></FormSheet>}
    <div ref={box} popover="manual" className="toasts" role="status" aria-live="polite">
      {list.map(t => <div key={t.id} className={'toast' + (t.bad ? ' bad' : '') + (t.gone ? ' gone' : '')}>{t.bad ? <TriangleAlert size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />}{t.msg}</div>)}
    </div>
  </>;
}

// ---------- calendar ----------
// month: 'YYYY-MM'. day('YYYY-MM-DD') gives each day's button props, plus `extra` to draw under the number.
export function Calendar({ month, onMonth, day, min, max }) {
  const [dir, setDir] = useState(0);
  const [y, m] = month.split('-').map(Number), two = n => String(n).padStart(2, '0');
  const today = new Date().toLocaleDateString('en-CA');
  const shift = d => { const t = new Date(y, m - 1 + d, 1); setDir(d); onMonth(`${t.getFullYear()}-${two(t.getMonth() + 1)}`); };
  return (
    <div>
      <div className="cal-head">
        <button type="button" className="icon-btn" aria-label="Previous month" disabled={min && month <= min.slice(0, 7)} onClick={() => shift(-1)}><ChevronLeft size={20} /></button>
        <h2 aria-live="polite">{new Date(y, m - 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' })}</h2>
        <button type="button" className="icon-btn" aria-label="Next month" disabled={max && month >= max.slice(0, 7)} onClick={() => shift(1)}><ChevronRight size={20} /></button>
      </div>
      <div className="cal-grid" key={month} data-dir={dir}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="cal-name">{d}</div>)}
        {Array.from({ length: new Date(y, m - 1, 1).getDay() }, (_, i) => <span key={i} />)}
        {Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
          const date = `${month}-${two(i + 1)}`, { className = '', extra, ...props } = day(date);
          return <button type="button" key={date} {...props} className={`cal-day ${className}${date === today ? ' today' : ''}`}><span>{i + 1}</span>{extra}</button>;
        })}
      </div>
    </div>
  );
}
