import { useState } from 'react';
import { Check, Plus, X, ChevronRight, KeyRound, CirclePause, Undo2 } from 'lucide-react';
import { useDb, act } from './store';
import { CHECKS, RATINGS, REPAIRS, SKILLS, HOLDS, IN_SHOP, money, billable, lineFor, workById, neededSkills, nextStage, workDone, progress, move } from './data';
import { Plate, Chips, Seg, Track, Sheet, CheckRow, JobHead, TopBar, toast, useRoute, go, vehicleOf, customerOf, carName, CheckInRecord } from './ui';

const WAITING = { approval: 'Waiting for the customer to approve', qc: 'Quality check at the counter', ready: 'Ready for the customer', delivered: 'Handed over' };

export function MechanicApp({ user }) {
  const [page, id] = useRoute();
  return (
    <>
      <TopBar user={user} />
      <main className="page narrow">{page === 'job' ? <MechJob id={+id} user={user} /> : <MyJobs user={user} />}</main>
    </>
  );
}

function MyJobs({ user }) {
  const db = useDb();
  const mine = db.jobs.filter(j => j.mechanicIds.includes(user.id) && IN_SHOP.includes(j.stage));
  const todo = mine.filter(j => j.stage === 'inspection' || j.stage === 'work').sort((a, b) => a.stageAt - b.stageAt);
  const waiting = mine.filter(j => !todo.includes(j));
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Hi {user.name.split(' ')[0]}</h1>
          <p className="sub">{todo.length ? `${todo.length} vehicle${todo.length > 1 ? 's' : ''} for you.` : 'Nothing for you right now. New jobs show up here.'}</p>
        </div>
      </header>
      <div className="mech-list">{todo.map(j => <MechCard key={j.id} job={j} db={db} />)}</div>
      {waiting.length > 0 && <>
        <h2 className="section-title">Waiting on the counter</h2>
        <div className="mech-list">{waiting.map(j => <MechCard key={j.id} job={j} db={db} quiet />)}</div>
      </>}
    </>
  );
}

function MechCard({ job, db, quiet }) {
  const v = vehicleOf(db, job);
  const started = Object.keys(job.inspection).length > 0;
  const action = job.stage === 'inspection' ? (started ? 'Continue inspection' : 'Start inspection')
    : job.stage === 'work' ? (job.qcNote ? 'Fix and send back' : 'Continue the work') : WAITING[job.stage];
  const what = [...job.concerns, ...billable(job).map(t => t.name)].join(', ');
  return (
    <button className={'mech-card' + (quiet ? ' quiet' : '')} onClick={() => go('job/' + job.id)}>
      <span className="mech-card-top"><Plate no={v.plate} big />{job.tag && <span className="tag"><KeyRound size={14} aria-hidden />{job.tag}</span>}</span>
      <span className="mech-card-car">{carName(v)}</span>
      <span className="mech-card-what">{job.type === 'repair' ? 'Repair' : 'Service'}: {what || 'find the fault'}</span>
      {job.qcNote && <span className="alert"><Undo2 size={16} aria-hidden />Sent back: {job.qcNote}</span>}
      {job.hold && <span className="hold"><CirclePause size={14} aria-hidden />{job.hold}</span>}
      <span className={quiet ? 'with' : 'next'}>{action}{!quiet && <ChevronRight size={18} aria-hidden />}</span>
    </button>
  );
}

function MechJob({ id, user }) {
  const db = useDb();
  const job = db.jobs.find(j => j.id === id);
  if (!job || !job.mechanicIds.includes(user.id)) {
    return <section className="panel empty"><p>This job isn’t assigned to you.</p><a className="btn" href="#/">Back to your jobs</a></section>;
  }
  const update = (fn, msg) => { act(d => fn(d.jobs.find(j => j.id === id))); if (msg) toast(msg); };
  return (
    <>
      <JobHead job={job} v={vehicleOf(db, job)} c={customerOf(db, job)} showPhone={false} />
      <Track stage={job.stage} />
      {job.stage === 'inspection' && <Inspection job={job} user={user} update={update} />}
      {job.stage === 'work' && <Work job={job} user={user} update={update} />}
      {!['inspection', 'work'].includes(job.stage) && (
        <section className="panel quiet"><h2>{WAITING[job.stage]}</h2><p className="muted">Nothing to do on this one for now.</p></section>
      )}
      <CheckInRecord job={job} />
    </>
  );
}

function Inspection({ job, user, update }) {
  const [adding, setAdding] = useState(false);
  const proposed = job.tasks.filter(t => t.state === 'proposed');
  const proposedRefs = proposed.map(t => t.ref);
  const agreed = new Set(billable(job).map(t => t.ref));
  const left = CHECKS.filter(ch => !job.inspection[ch.name]).length;
  const toggleWork = ref => update(j => {
    const had = j.tasks.find(t => t.ref === ref && t.state === 'proposed');
    j.tasks = had ? j.tasks.filter(t => t !== had) : [...j.tasks, lineFor(ref, 'proposed')];
  });
  const to = nextStage(job);
  const finish = () => update(
    j => move(j, to, user.name, proposed.length ? `Inspection done, ${proposed.length} recommended: ${proposed.map(t => t.name).join(', ')}` : 'Inspection done, nothing extra found'),
    to === 'approval' ? 'Sent to the counter for approval.' : to === 'work' ? 'Inspection saved. Start the work.' : 'Saved. Nothing to fix.',
  );
  const label = to === 'approval' ? `Send ${proposed.length} for approval` : to === 'work' ? 'Finish and start the work' : 'Finish, nothing to fix';

  return (
    <>
      <section className="panel act">
        <div className="panel-head">
          <h2>Inspection</h2>
          {left > 0 && <button className="btn" onClick={() => update(j => CHECKS.forEach(ch => { j.inspection[ch.name] ??= 'ok'; }))}>Mark the rest good</button>}
        </div>
        <ul className="inspect">
          {CHECKS.map(ch => {
            const r = job.inspection[ch.name];
            const fix = ch.fix && !agreed.has(ch.fix) && (r === 'soon' || r === 'now') && workById(ch.fix);
            const on = fix && proposedRefs.includes(fix.id);
            return (
              <li key={ch.name} className={r || ''}>
                <span className="inspect-name">{ch.name}</span>
                <Seg label={ch.name} options={RATINGS} value={r} onChange={x => update(j => { j.inspection[ch.name] = x; })} />
                {fix && (
                  <button type="button" className={'chip suggest' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggleWork(fix.id)}>
                    {on ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}Recommend {fix.name.toLowerCase()}<small>{money(fix.price)}</small>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Recommended work</h2>
          <button className="btn" onClick={() => setAdding(true)}><Plus size={16} aria-hidden />Add other work</button>
        </div>
        {proposed.length ? (
          <ul className="lines">
            {proposed.map(t => (
              <li key={t.id} className="line">
                <span className="line-name">{t.name}</span>
                <span className="line-price">{money(t.price)}<button className="icon-btn" aria-label={`Remove ${t.name}`} onClick={() => toggleWork(t.ref)}><X size={16} /></button></span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nothing yet. Rate a point as Soon or Urgent to get a one-tap suggestion.</p>}
        {agreed.size > 0 && <p className="muted small">Already agreed: {billable(job).map(t => t.name).join(', ')}.</p>}
      </section>

      <div className="action-bar">
        {left > 0 && <p className="why">{left} point{left > 1 ? 's' : ''} left to check.</p>}
        <button className="btn primary big" disabled={left > 0} onClick={finish}>{label}</button>
      </div>

      {adding && (
        <Sheet title="Add other work" onClose={() => setAdding(false)}>
          {(() => {
            const needed = neededSkills(job);
            return [...needed, ...SKILLS.filter(s => !needed.includes(s))].map(skill => {
              const items = REPAIRS.filter(r => r.skill === skill && !agreed.has(r.id));
              if (!items.length) return null;
              return (
                <div key={skill}>
                  <h3>{skill}</h3>
                  <Chips multi label={skill} options={items.map(r => ({ value: r.id, label: r.name, hint: money(r.price) }))} value={proposedRefs}
                    onChange={next => toggleWork(items.find(r => next.includes(r.id) !== proposedRefs.includes(r.id)).id)} />
                </div>
              );
            });
          })()}
          <div className="sheet-foot"><button className="btn primary big" onClick={() => setAdding(false)}>Done</button></div>
        </Sheet>
      )}
    </>
  );
}

function Work({ job, user, update }) {
  const lines = billable(job);
  const declined = job.tasks.filter(t => t.state === 'declined');
  const [done, all] = progress(job);
  const tick = (lineId, i) => update(j => {
    const t = j.tasks.find(x => x.id === lineId);
    if (i == null) t.done = !t.done; else t.steps[i].done = !t.steps[i].done;
  });
  const setHold = h => update(j => {
    j.hold = h;
    j.log.push({ at: Date.now(), by: user.name, text: h ? 'On hold: ' + h.toLowerCase() : 'Back to work' });
  });
  return (
    <>
      {job.qcNote && <p className="alert" role="alert"><Undo2 size={18} aria-hidden />Sent back from quality check: {job.qcNote}</p>}
      <section className="panel act">
        <div className="panel-head"><h2>The work</h2><span className="muted">{done} of {all} done</span></div>
        <span className="bar" role="img" aria-label={`${done} of ${all} done`}><span style={{ width: `${all ? (done / all) * 100 : 0}%` }} /></span>
        {lines.map(t => t.steps.length ? (
          <div key={t.id} className="work-line">
            <h3>{t.name}</h3>
            <ul className="checklist">{t.steps.map((s, i) => <li key={i}><CheckRow on={s.done} onClick={() => tick(t.id, i)}>{s.name}</CheckRow></li>)}</ul>
          </div>
        ) : (
          <div key={t.id} className="work-line"><CheckRow on={t.done} onClick={() => tick(t.id)}>{t.name}</CheckRow></div>
        ))}
        {declined.length > 0 && <p className="muted small">The customer said no to {declined.map(t => t.name.toLowerCase()).join(', ')}. Leave these.</p>}
      </section>
      <section className="panel">
        <h3>On hold?</h3>
        <Chips label="Hold reason" options={HOLDS} value={job.hold} onChange={setHold} />
      </section>
      <div className="action-bar">
        {!workDone(job) && <p className="why">Tick every step first.</p>}
        <button className="btn primary big" disabled={!workDone(job)}
          onClick={() => update(j => { j.qcNote = ''; j.hold = null; move(j, 'qc', user.name, 'Work finished, sent to quality check'); }, 'Sent to quality check.')}>
          Send to quality check
        </button>
      </div>
    </>
  );
}
