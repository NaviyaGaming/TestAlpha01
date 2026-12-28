import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Same file lives in client-app and admin-app; keep them in step.
// "⋮" button that opens a small menu of row actions. The menu is portalled so the scrolling table can't clip it
// (into the open <dialog> when there is one, so the popup doesn't cover it).
// Pass `trigger` to show something other than "⋮" on the button (e.g. a gear or an avatar).
export function RowMenu({ label, children, trigger = <i className="fa-solid fa-ellipsis-vertical" /> }) {
  const [pos, setPos] = useState(null);
  const button = useRef(null), menu = useRef(null);
  const close = () => setPos(null);
  const toggle = () => {
    if (pos) return close();
    const r = button.current.getBoundingClientRect();
    setPos(innerHeight - r.bottom < 180 ? { right: innerWidth - r.right, bottom: innerHeight - r.top + 4 } : { right: innerWidth - r.right, top: r.bottom + 4 });
  };
  useEffect(() => {
    if (!pos) return;
    const down = e => !button.current.contains(e.target) && !menu.current?.contains(e.target) && close();
    const key = e => { if (e.key === 'Escape') { close(); button.current.focus(); } };
    addEventListener('pointerdown', down); addEventListener('keydown', key);
    addEventListener('scroll', close, true); addEventListener('resize', close);
    return () => { removeEventListener('pointerdown', down); removeEventListener('keydown', key); removeEventListener('scroll', close, true); removeEventListener('resize', close); };
  }, [pos]);
  useEffect(() => { if (pos) menu.current?.querySelector('button, a')?.focus(); }, [pos]);
  return <>
    <button ref={button} type="button" className="icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={Boolean(pos)} onClick={toggle}>
      {trigger}
    </button>
    {pos && createPortal(<div ref={menu} role="menu" className="row-menu" style={pos} onClick={close}>{children}</div>, button.current.closest('dialog') || document.body)}
  </>;
}
