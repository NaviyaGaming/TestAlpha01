import { useEffect, useRef, useState } from 'react';

// Themed replacement for confirm() / prompt(). Native <dialog> gives focus trap, Esc and backdrop for free.
//   if (!await ask({ title: 'Delete service?', message: '...', confirm: 'Delete', danger: true })) return;
//   const v = await ask({ title: 'Edit staff', fields: [{ name: 'name', label: 'Name', value: '' }] }); // -> { name } or null
let open = () => Promise.resolve(null);
export const ask = opts => open(opts);

// Toast: const [toast, setMsg] = useMsg(); render {toast}; setMsg('Saved.'). Hides itself after 4s.
export function useMsg() {
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4000); return () => clearTimeout(t); }, [msg]);
  const el = msg && (
    <div className="toast" role="status" onClick={() => setMsg('')}>
      <i className="fa-solid fa-circle-info" /><span>{msg}</span><i className="fa-solid fa-xmark toast-x" />
    </div>
  );
  return [el, setMsg];
}

export function DialogHost() {
  const [d, setD] = useState(null);
  const ref = useRef(null);
  open = opts => new Promise(resolve => setD({ ...opts, resolve }));
  useEffect(() => { if (d) ref.current.showModal(); }, [d]);
  if (!d) return null;

  const done = value => { ref.current.close(); setD(null); d.resolve(value); };
  const submit = e => {
    e.preventDefault();
    done(d.fields ? Object.fromEntries(new FormData(e.target)) : true);
  };
  return (
    <dialog ref={ref} className="dialog" onCancel={e => { e.preventDefault(); done(d.fields ? null : false); }}
      onClick={e => e.target === ref.current && done(d.fields ? null : false)}>
      <form onSubmit={submit}>
        <div className={'dialog-icon' + (d.danger ? ' danger' : '')}>
          <i className={'fa-solid ' + (d.icon || (d.danger ? 'fa-triangle-exclamation' : d.fields ? 'fa-pen' : 'fa-circle-question'))} />
        </div>
        <h3>{d.title || 'Are you sure?'}</h3>
        {d.message && <p className="muted">{d.message}</p>}
        {d.fields?.map((f, i) => (
          <label key={f.name}>{f.label}<input name={f.name} defaultValue={f.value ?? ''} autoFocus={i === 0} /></label>
        ))}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={() => done(d.fields ? null : false)}>{d.cancel || 'Cancel'}</button>
          <button className={'btn' + (d.danger ? ' btn-danger' : '')} autoFocus={!d.fields}>{d.confirm || (d.fields ? 'Save' : 'Confirm')}</button>
        </div>
      </form>
    </dialog>
  );
}
