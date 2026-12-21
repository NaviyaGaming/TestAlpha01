import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, lineFor, total, workDone, nextStage, rankMechanics, neededSkills, freeTag, normalizePlate, nextServiceAt } from './data.js';

const job = o => ({ tasks: [], concerns: [], mechanicIds: [], stage: 'inspection', ...o });

test('only approved work is billed and must be finished', () => {
  const j = job({ tasks: [lineFor('minor'), lineFor('battery', 'proposed'), lineFor('shocks', 'declined')] });
  assert.equal(total(j), 12500);
  assert.equal(workDone(j), false);
  j.tasks[0].steps.forEach(s => (s.done = true));
  assert.equal(workDone(j), true);
  assert.equal(workDone(job()), false, 'nothing approved is not "done"');
});

test('a job goes to approval, work or straight to ready', () => {
  assert.equal(nextStage(job({ tasks: [lineFor('oil'), lineFor('gas', 'proposed')] })), 'approval');
  assert.equal(nextStage(job({ tasks: [lineFor('oil'), lineFor('gas', 'declined')] })), 'work');
  assert.equal(nextStage(job({ tasks: [lineFor('gas', 'declined')] })), 'ready');
});

test('mechanics rank by matching skill, then by fewest cars on the ramp', () => {
  const { users } = seed(0);
  const skills = neededSkills(job({ concerns: ['Brake noise or weak brakes'], tasks: [lineFor('align')] }));
  assert.deepEqual(skills, ['Tyres & alignment', 'Brakes']);
  const busy = [job({ stage: 'work', mechanicIds: ['u-saman'] })];
  const ranked = rankMechanics(users, busy, ['Diagnostics']).map(r => r.m.id);
  assert.deepEqual(ranked.slice(0, 2), ['u-nimal', 'u-saman'], 'free Diagnostics mechanic beats the busy one');
  assert.equal(rankMechanics(users, [], skills)[0].m.id, 'u-kasun');
  users.find(u => u.id === 'u-kasun').active = false;
  assert.ok(!rankMechanics(users, [], skills).some(r => r.m.id === 'u-kasun'), 'turned-off mechanics are never suggested');
});

test('key tags reuse the lowest free number', () => {
  assert.equal(freeTag([{ stage: 'work', tag: 1 }, { stage: 'delivered', tag: 2 }, { stage: 'qc', tag: 3 }]), 2);
});

test('helpers', () => {
  assert.equal(normalizePlate(' cab 4521 '), 'CAB-4521');
  const next = nextServiceAt(80000, { km: 5000, months: 6 }, new Date(2026, 0, 15).getTime());
  assert.equal(next.km, 85000);
  assert.equal(new Date(next.date).getMonth(), 6);
});
