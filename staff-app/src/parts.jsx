import { useState } from 'react';
import { X } from 'lucide-react';
import { DRIVES, ENGINES, GROUPS, LIGHT_MARKS, REARS, classify, diagnose, engineText, marksFor, marksOf, namesOn, partsOf, sectionsFor } from './data';
import { Badge, Chips, Field, Select, Tabs } from '../../ui/ui.jsx';

const capital = s => s[0].toUpperCase() + s.slice(1);
const toneOf = mark => (LIGHT_MARKS.includes(mark) ? 'minor' : 'major');
// What the vehicle on a job has. Jobs from before this was saved work it out again.
export const profileOf = (job, vehicle) => job.checkIn?.profile || classify(vehicle).profile;

// The part under a tap, or the nearest one within a fingertip: some are only a few millimetres wide on a phone.
function partAt(x, y) {
  for (const reach of [0, 6, 12]) for (let turn = 0; turn < 8; turn++) {
    const hit = document.elementFromPoint(x + reach * Math.cos(turn * Math.PI / 4), y + reach * Math.sin(turn * Math.PI / 4))?.closest('[data-part]');
    if (hit) return hit.dataset.part;
  }
}

// Bright metal that moves is shaded, so it stands out from the casings around it.
const STEEL = /^(Pistons|Connecting rods|Crankshaft|Camshaft|Timing chain|Flywheel|Crank pulley|Rotor|Rotor and magnets|Eccentric shaft|Motor shaft|Reduction gear|Power split gears|Propeller shaft|Front propeller shaft|Rear axle|Rear axle housing|Stationary gear)$|(camshafts|valves|Valves|drive shaft|brake disc|brake drum|bearing|leaf spring|tie rod)$/;
const lookOf = (damage, name) => {
  const marks = marksOf(damage, name);
  if (marks.length) return marks.some(m => toneOf(m) === 'major') ? 'major' : 'minor';
  return /window|glass|Windscreen/.test(name) ? 'glass' : /(front|rear|Spare) wheel$|hoses|belt$/.test(name) ? 'tyre' : STEEL.test(name) ? 'steel' : '';
};

function Drawing({ section, damage, part, onPick }) {
  const { view } = section, text = Math.max(view[2], view[3]) / (onPick ? 36 : 24), small = text * 0.85;
  return (
    <svg className={'part-map' + (onPick ? ' live' : '')} viewBox={view.join(' ')} role="img" aria-label={section.label + ' drawing'}
      style={{ fontSize: text }} onClick={onPick && (e => { const hit = partAt(e.clientX, e.clientY); if (hit) onPick(hit); })}>
      {section.ghost.map(d => <path key={d} className="ghost" d={d} />)}
      {section.parts.map(([name, ...shapes], i) => (name ? (
        <g key={name} data-part={name} className={`part ${lookOf(damage, name)}${name === part ? ' on' : ''}`}>
          <title>{[name, marksOf(damage, name).join(', ')].filter(Boolean).join(': ')}</title>
          {shapes.map((d, j) => <path key={j} d={d} />)}
        </g>
      ) : <g key={i} className="ghost">{shapes.map((d, j) => <path key={j} d={d} />)}</g>))}
      {section.detail.map((d, i) => <path key={i} className="detail" d={d} />)}
      {namesOn(section, small).map(({ part: name, lines, x, y, turned }) => (
        <text key={name} className={'part-name ' + lookOf(damage, name)} style={{ fontSize: small }} transform={`translate(${x} ${y})${turned ? ' rotate(-90)' : ''}`}>
          {lines.map((line, i) => <tspan key={i} x="0" y={(i - (lines.length - 1) / 2) * small * 1.1 + small * 0.34}>{line}</tspan>)}
        </text>
      ))}
      {section.labels.map(([text, x, y]) => <text key={text} x={x} y={y}>{text}</text>)}
    </svg>
  );
}

// The condition of each part, by class and section. Tap a part (or search for it), then tap what is wrong with it.
// Without onChange it is a record: only the sections where something was marked.
export function PartMap({ profile, value, onChange }) {
  const all = sectionsFor(profile), home = partsOf(all);
  const marked = all.map(s => [s, Object.keys(value).filter(p => home.get(p) === s)]).filter(([, parts]) => parts.length);
  const others = Object.keys(value).filter(p => !home.has(p)); // saved under a name the drawings no longer use
  const sections = onChange ? all : marked.map(([s]) => s);
  const [open, setOpen] = useState(sections[0]?.key);
  const [part, setPart] = useState('');
  if (!sections.length && !others.length) return <p className="muted">Nothing marked.</p>;

  const section = sections.find(s => s.key === open) || sections[0];
  const show = s => { setOpen(s.key); setPart(''); };
  const pick = name => { setPart(name); if (!section.parts.some(([p]) => p === name)) setOpen(home.get(name).key); };
  const mark = (name, marks) => { const next = { ...value, [name]: marks }; if (!marks.length) delete next[name]; onChange(next); };
  const count = list => marked.filter(([s]) => list.includes(s)).reduce((sum, [, parts]) => sum + parts.length, 0);
  const inGroup = group => sections.filter(s => s.group === group), siblings = section ? inGroup(section.group) : [];

  return (
    <div className="parts">
      <div className={'parts-grid' + (onChange ? ' live' : '')}>
        {section && (
          <Tabs label="Parts of the vehicle" value={section.group} onChange={group => show(inGroup(group).find(s => count([s])) || inGroup(group)[0])}
            options={GROUPS.filter(g => inGroup(g).length).map(g => [g, <>{g}{count(inGroup(g)) > 0 && <b className="tally">{count(inGroup(g))}</b>}</>])}>
            {siblings.length > 1 && <Chips label={section.group + ' sections'} value={section.key} onChange={key => key && show(all.find(s => s.key === key))}
              options={siblings.map(s => ({ value: s.key, label: s.label, hint: count([s]) || null }))} />}
            <Drawing section={section} damage={value} part={part} onPick={onChange && pick} />
            {section.note && <p className="muted small">{section.note}</p>}
          </Tabs>
        )}
        {onChange && (
          <div className="part-edit">
            <Field label="Part"><Select searchable placeholder="Tap the drawing, or search" value={part} onChange={pick}
              options={[section, ...all.filter(s => s !== section)].flatMap(s => [...home.keys()].filter(p => home.get(p) === s))} /></Field>
            {!part ? <p className="muted small">Pick a part, then what is wrong with it.</p> : <Chips multi label={'What is wrong with: ' + part} value={marksOf(value, part)} onChange={marks => mark(part, marks)}
              options={marksFor(home.get(part), part).map(m => ({ value: m, label: capital(m) }))} />}
          </div>
        )}
        <div className="part-list">
          {!marked.length && !others.length && <p className="muted">Nothing marked yet.</p>}
          {[...marked, ...(others.length ? [[{ key: 'others', label: 'Also marked' }, others]] : [])].map(([s, parts]) => (
            <div key={s.key}>
              <h4>{s.label}</h4>
              <ul className="plain">{parts.map(p => {
                const text = <><strong>{p}</strong><span>{marksOf(value, p).map(m => <span key={m} className={'mark ' + toneOf(m)}>{m}</span>)}</span></>;
                return <li key={p}>{onChange ? <>
                  <button type="button" className="part-row" aria-current={p === part || undefined} onClick={() => pick(p)}>{text}</button>
                  <button type="button" className="icon-btn" aria-label={'Clear ' + p} onClick={() => mark(p, [])}><X size={18} /></button>
                </> : <div className="part-row">{text}</div>}</li>;
              })}</ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// What the expert system says this vehicle has, why, and a way to correct it. The drawings and the inspection follow from it.
export function VehicleSpec({ vehicle, set, onChange }) {
  const { profile: p, why } = classify(vehicle, set), corrected = Object.keys(p.set).length > 0;
  const facts = ['engine', 'layout', 'drive', ...(p.frame ? ['frame'] : []), 'rear', 'brakes'].filter(k => p.power !== 'motor' || k !== 'layout');
  return (
    <div className="spec">
      <p><strong>{engineText(p)}</strong>. {DRIVES[p.drive]}. {REARS[p.rear]} at the back{p.frame ? ', on a separate chassis frame' : ''}.</p>
      <details>
        <summary>{corrected ? 'Corrected by staff' : 'Not right, or want to know why?'}</summary>
        <div className="spec-fix">
          {p.power !== 'motor' && <Field label="Engine"><Select value={p.engine} onChange={engine => onChange({ ...set, engine })}
            options={Object.entries(ENGINES).filter(([k]) => k !== 'motor').map(([value, label]) => ({ value, label }))} /></Field>}
          <Field label="Driven wheels"><Select value={p.drive} onChange={drive => onChange({ ...set, drive })} options={Object.entries(DRIVES).map(([value, label]) => ({ value, label }))} /></Field>
          {corrected && <button type="button" className="btn" onClick={() => onChange({})}>Undo the correction</button>}
        </div>
        <ul>{[...new Set(facts.map(k => why[k]))].map(text => <li key={text}>{text}</li>)}</ul>
      </details>
    </div>
  );
}

// What may be wrong, worked out from the customer's words, the marks and the inspection. children(fault) adds an action.
const FAULT_TONE = { 'Very likely': 'stop', Likely: 'soon', Possible: '' };
export function LikelyFaults({ job, vehicle, title = 'Likely faults', children }) {
  const faults = diagnose({ concerns: job.concerns, damage: job.checkIn?.damage, inspection: job.inspection }, profileOf(job, vehicle)).slice(0, 5);
  if (!faults.length) return null;
  return (
    <section className="panel">
      <h3>{title}</h3>
      <ul className="faults">
        {faults.map(f => (
          <li key={f.fault}>
            <p className="fault-name"><strong>{f.fault}</strong><Badge tone={FAULT_TONE[f.likely]}>{f.likely}</Badge></p>
            <p className="muted small">Because {f.because.join(', and ')}.</p>
            <p>{f.test}</p>
            {children?.(f)}
          </li>
        ))}
      </ul>
      <p className="muted small">A suggestion from the rules in this app. The mechanic decides.</p>
    </section>
  );
}
