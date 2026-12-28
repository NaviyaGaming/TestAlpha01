import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Themed replacement for <select> and <input list> (the browser draws those itself, dark and unstyled on Windows).
// Controlled (value + onChange) or uncontrolled inside a FormData form (name, cleared by form.reset()).
// options: strings or { value, label }. searchable: type to filter. allowCustom: typed text is kept as the value.
// Same file lives in client-app and admin-app; keep them in step.
export function Select({ value: controlled, onChange: report, options = [], placeholder = 'Select', searchable = false, allowCustom = false,
  disabled, required, name, className = '', maxLength, 'aria-label': ariaLabel, uppercase }) {
  const [own, setOwn] = useState('');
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

  const hasSwatches = items.some(item => item.swatch);
  if (hasSwatches && allowCustom && q && !shown.some(item => item.label.toLowerCase() === q)) {
    shown.unshift({ value: query.trim(), label: `Use “${query.trim()}”` });
  }

  const place = () => {
    const r = wrap.current.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0;
    const bottom = top + (viewport?.height || innerHeight);
    const width = Math.min(Math.max(r.width, 180), innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, innerWidth - width - 12));
    const below = bottom - r.bottom, above = r.top - top;
    const up = below < 240 && above > below;
    setPos({ left, width, ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
      maxHeight: Math.max(0, Math.min(hasSwatches ? 214 : 300, (up ? above : below) - 16)) });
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
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    return () => {
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
      removeEventListener('pointerdown', down); removeEventListener('scroll', move, true); removeEventListener('resize', place); };
  }, [open]);
  useEffect(() => {
    const form = wrap.current.closest('form'), clear = () => setOwn('');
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
    <div ref={wrap} className={'select' + (open ? ' open' : '') + (disabled ? ' disabled' : '') + ' ' + className}>
      {current?.icon}
      {typing ? (
        <input ref={field} {...a11y} name={name} required={required} maxLength={maxLength} autoComplete="off" placeholder={placeholder}
          value={query ?? (current ? current.label : value)}
          onFocus={show} onClick={show}
          onChange={e => {
            const text = uppercase ? e.target.value.toUpperCase() : e.target.value;
            setQuery(text); setActive(0); if (!open) show();
            if (allowCustom) onChange(text);
          }}
          onBlur={() => !allowCustom && query !== null && setTimeout(() => setQuery(null), 150)} />
      ) : <>
        <button ref={field} type="button" {...a11y} className={current ? '' : 'placeholder'} onClick={() => (open ? close() : show())}>
          <span>{current ? current.label : placeholder}</span>
        </button>
        {(name || required) && <input className="select-proxy" tabIndex={-1} aria-hidden="true" name={name} required={required}
          value={value} onChange={() => {}} onFocus={() => field.current.focus()} />}
      </>}
      <i className="fa-solid fa-chevron-down select-caret" aria-hidden="true" />
      {open && pos && createPortal(
        <ul ref={list} id={listId} role="listbox" className="select-menu" style={pos} onMouseDown={e => e.preventDefault()}>
          {shown.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o === current}
              className={(i === active ? 'active' : '') + (o === current ? ' chosen' : '')}
              onMouseEnter={() => setActive(i)} onClick={() => pick(o)}>
              <span>{o.icon}{o.swatch && <span className="select-swatch" aria-hidden="true" style={{ backgroundColor: o.swatch }} />}{o.label}</span>{o === current && <i className="fa-solid fa-check" aria-hidden="true" />}
            </li>
          ))}
          {!shown.length && <li className="select-empty">{allowCustom && q ? `Use "${query.trim()}"` : 'No matches'}</li>}
        </ul>, wrap.current.closest('dialog') || document.body)}
    </div>
  );
}
