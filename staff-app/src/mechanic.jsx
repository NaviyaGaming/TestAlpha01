import { useState } from 'react';
import { Check, Plus, X, KeyRound, CirclePause, Undo2 } from 'lucide-react';
import { useDb, act } from './store';
import { pointsOf, RATINGS, HOLDS, IN_SHOP, money, billable, servicesFor, nextStage, workDone, progress } from './data';
import { Bar, Plate, Chips, Seg, StageTrack, Sheet, closeSheet, CheckRow, JobHead, PageHead, Empty, WorkshopBar, ServicePicker, useRoute, go, vehicleOf, customerOf, carName, CheckInRecord } from './ui';
import { LikelyFaults } from './parts';

const WAITING = { approval: 'Waiting for the customer to approve', qc: 'Quality check at the counter', ready: 'Ready for the customer', delivered: 'Handed over' };

export function MechanicApp({ user }) {
  const [page, id] = useRoute();
  return (
    <>
      <WorkshopBar user={user} />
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
      <PageHead title="Your jobs" sub={todo.length ? `${todo.length} vehicle${todo.length > 1 ? 's' : ''} to work on.` : 'Nothing to work on right now. New jobs show up here.'} />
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
    <button className={'mech-card' + (quiet ? ' quiet' : '')} style={{ viewTransitionName: 'job-' + job.id }} onClick={() => go('job/' + job.id)}>
      <span className="mech-card-top"><Plate no={v.plate} big id={job.id} />{job.tag && <span className="tag"><KeyRound size={14} aria-hidden />{job.tag}</span>}</span>
      <span className="mech-card-car">{carName(v)}</span>
      <span className="mech-card-what">{job.type === 'repair' ? 'Repair' : 'Service'}: {what || 'find the fault'}</span>
      {job.qcNote && <span className="alert"><Undo2 size={16} aria-hidden />Sent back: {job.qcNote}</span>}
      {job.hold && <span className="hold"><CirclePause size={14} aria-hidden />{job.hold}</span>}
      <span className={quiet ? 'with' : 'next'}>{action}</span>
    </button>
  );
}

function MechJob({ id, user }) {
  const db = useDb();
  const job = db.jobs.find(j => j.id === id);
  if (!job || !job.mechanicIds.includes(user.id)) {
    return <Empty title="This job isn’t assigned to you"><a className="btn" href="#/">Back to your jobs</a></Empty>;
  }
  const send = (action, body, msg) => act(id, action, body, msg);
  const work = servicesFor(db.work, vehicleOf(db, job));
  return (
    <>
      <JobHead job={job} v={vehicleOf(db, job)} c={customerOf(db, job)} showPhone={false} />
      <StageTrack stage={job.stage} />
      {job.stage === 'inspection' && <Inspection job={job} vehicle={vehicleOf(db, job)} work={work} send={send} />}
      {job.stage === 'work' && <Work job={job} send={send} />}
      {!['inspection', 'work'].includes(job.stage) && (
        <section className="panel quiet"><h2>{WAITING[job.stage]}</h2><p className="muted">Nothing to do on this one for now.</p></section>
      )}
      <CheckInRecord job={job} vehicle={vehicleOf(db, job)} />
    </>
  );
}

function Inspection({ job, vehicle, work, send }) {
  const [adding, setAdding] = useState(false);
  const points = pointsOf(job);
  const proposed = job.tasks.filter(t => t.state === 'proposed');
  const proposedRefs = proposed.map(t => t.ref);
  const agreed = new Set(billable(job).map(t => t.ref));
  const left = points.filter(ch => !job.inspection[ch.name]).length;
  const toggleWork = ref => send('recommend', { ref, on: !proposedRefs.includes(ref) });
  const to = nextStage(job);
  const finish = () => send('inspected', {},
    to === 'approval' ? 'Sent to the counter for approval.' : to === 'work' ? 'Inspection saved. Start the work.' : 'Saved. Nothing to fix.',
  );
  const label = to === 'approval' ? `Send ${proposed.length} for approval` : to === 'work' ? 'Finish and start the work' : 'Finish, nothing to fix';

  return (
    <>
      <LikelyFaults job={job} vehicle={vehicle} title="Check these first">
        {fault => {
          const fix = work.find(w => fault.fix.includes(w.name) && !agreed.has(w.id));
          return fix && <Recommend work={fix} on={proposedRefs.includes(fix.id)} onClick={() => toggleWork(fix.id)} />;
        }}
      </LikelyFaults>
      <section className="panel act">
        <div className="panel-head">
          <h2>Inspection</h2>
          {left > 0 && <button className="btn" onClick={() => send('rate', { checks: Object.fromEntries(points.filter(ch => !job.inspection[ch.name]).map(ch => [ch.name, 'ok'])) })}>Mark the rest good</button>}
        </div>
        <ul className="inspect">
          {points.map(ch => {
            const r = job.inspection[ch.name];
            const fix = (r === 'soon' || r === 'now') && work.find(w => ch.fix.includes(w.name) && !agreed.has(w.id));
            const on = fix && proposedRefs.includes(fix.id);
            return (
              <li key={ch.name} className={r || ''}>
                <span className="inspect-name">{ch.name}</span>
                <Seg label={ch.name} options={RATINGS} value={r} onChange={x => send('rate', { checks: { [ch.name]: x } })} />
                {fix && <Recommend work={fix} on={on} onClick={() => toggleWork(fix.id)} />}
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
          <ServicePicker label="Other work" work={work.filter(w => !agreed.has(w.id))} value={proposedRefs}
            onChange={next => toggleWork([...next, ...proposedRefs].find(ref => next.includes(ref) !== proposedRefs.includes(ref)))} />
          <div className="sheet-foot"><button className="btn primary big" onClick={e => closeSheet(e.currentTarget)}>Done</button></div>
        </Sheet>
      )}
    </>
  );
}

const Recommend = ({ work, on, onClick }) => (
  <button type="button" className={'chip suggest' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>
    {on ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}Recommend {work.name}<small>{money(work.price)}</small>
  </button>
);

function Work({ job, send }) {
  const lines = billable(job);
  const declined = job.tasks.filter(t => t.state === 'declined');
  const [done, all] = progress(job);
  return (
    <>
      {job.qcNote && <p className="alert" role="alert"><Undo2 size={18} aria-hidden />Sent back from quality check: {job.qcNote}</p>}
      <section className="panel act">
        <div className="panel-head"><h2>The work</h2><span className="muted">{done} of {all} done</span></div>
        <Bar value={done} of={all} label={`${done} of ${all} done`} />
        {lines.map(t => <div key={t.id} className="work-line"><CheckRow on={t.done} onClick={() => send('tick', { line: t.id, done: !t.done })}>{t.name}</CheckRow></div>)}
        {declined.length > 0 && <p className="muted small">The customer said no to {declined.map(t => t.name.toLowerCase()).join(', ')}. Leave these.</p>}
      </section>
      <section className="panel">
        <h3>On hold?</h3>
        <Chips label="Hold reason" options={HOLDS} value={job.hold} onChange={reason => send('hold', { reason })} />
      </section>
      <div className="action-bar">
        {!workDone(job) && <p className="why">Tick all the work first.</p>}
        <button className="btn primary big" disabled={!workDone(job)}
          onClick={() => send('finish', {}, 'Sent to quality check.')}>
          Send to quality check
        </button>
      </div>
    </>
  );
}
