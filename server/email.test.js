import { test } from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { inflateSync } from 'node:zlib';
import { createNotifier, renderNotification, smtpTransport } from './email.js';
import { STATUSES } from './logic.js';
import { paymentFields, presentBooking } from './booking-items.js';
import { invoicePdf } from './docs.js';

const env = { SMTP_USER: 'shop@example.org', APP_URL: 'https://shop.example.org' };
const customer = { name: 'Alex & Sam', email: 'owner@example.org' };
const job = {
  id: 17, service_name: 'Oil & filter', price: 5500.10, est_time: '1 hour',
  vehicle_details: 'Toyota <Corolla>', vehicle_mileage: 12000, status: 'Booked',
  booking_date: '2026-12-22', booking_time: '09:00 AM - 11:00 AM', created_at: '2026-12-01',
};

test('Gmail uses TLS and missing credentials disable the transport', () => {
  assert.equal(smtpTransport({ ...env, SMTP_HOST: 'smtp.gmail.com' }), null);
  const smtp = smtpTransport({ ...env, SMTP_HOST: 'smtp.gmail.com', SMTP_PASS: 'test only' });
  assert.equal(smtp.options.port, 587);
  assert.equal(smtp.options.requireTLS, true);
  smtp.close();
});

test('appointment events and every staff status have text and HTML versions', () => {
  for (const event of ['booking','cancel','no-show','reschedule']) {
    const mail = renderNotification(event, job, customer, '', env.APP_URL);
    assert.match(mail.text, /2026-12-22/);
    assert.match(mail.subject, /INV-17/);
    assert.match(mail.html, /Toyota &lt;Corolla&gt;/);
    assert.match(mail.html, /https:\/\/shop.example.org\/history/);
  }
  for (const status of STATUSES) {
    const mail = renderNotification('status', { ...job, status }, customer, '', env.APP_URL);
    assert.ok(mail.subject.includes(status));
    assert.doesNotMatch(mail.html, /undefined|NaN/);
    if (status === 'Completed') {
      assert.match(mail.text, /17000 km/);
      assert.match(mail.html, /\/rate\/17/);
    }
  }
});

test('the completion email repeats the next service agreed at handover', () => {
  const handover = { km: 65000, date: new Date(2027, 6, 1).getTime() };
  const mail = renderNotification('status', { ...job, service_name: 'Brake Service', vehicle_mileage: 60000, status: 'Completed', workshop: { handover } }, customer, '', env.APP_URL);
  assert.match(mail.text, /Next service: 65000 km or by 1 Jul 2027/);
  assert.doesNotMatch(mail.text, /80000|Estimated/);
});

// The words on a PDF page: pdfkit writes them as hex strings inside compressed streams.
function pdfText(pdf) {
  const out = [], raw = pdf.toString('latin1');
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let page;
    try { page = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { continue; } // the logo
    for (const [, line] of page.matchAll(/\[(.*?)\] TJ/g)) out.push([...line.matchAll(/<([0-9a-f]*)>/g)].map(h => Buffer.from(h[1], 'hex').toString('latin1')).join(''));
  }
  return out.join('\n');
}

test('invoices carry the saved business name and never the walk-in placeholder email', async () => {
  const walkIn = { name: 'Sam', email: 'walk-in-1a2b3c4d@walk-in.invalid', phone: '0770000000' };
  const text = pdfText(await invoicePdf(job, walkIn, { name: 'Kandy Auto Care' }));
  assert.match(text, /^Kandy Auto Care$/m);
  assert.match(text, /0770000000/);
  assert.doesNotMatch(text, /TorquePoint|invalid/);
  assert.match(pdfText(await invoicePdf(job, customer, {})), /owner@example.org/);
  assert.equal((pdfText(await invoicePdf(job, customer, { name: 'A very long workshop name '.repeat(4).trim() })).match(/INV-17/g) || []).length, 1);
});

test('workshop messages are escaped and local links stay out of customer emails', () => {
  const message = '<img src=x>\nReady & checked';
  const mail = renderNotification('update', job, customer, message);
  assert.ok(mail.text.includes(message));
  assert.match(mail.html, /&lt;img src=x&gt;<br>Ready &amp; checked/);
  assert.doesNotMatch(mail.html + mail.text, /localhost/);
});

test('review replies carry the message and walk-ins without an email are never mailed', async () => {
  const mail = renderNotification('review', job, customer, 'Thanks <b>Alex</b>', env.APP_URL);
  assert.match(mail.subject, /Reply to your review/);
  assert.match(mail.html, /Thanks &lt;b&gt;Alex&lt;\/b&gt;/);
  const never = createNotifier(env, { sendMail: async () => assert.fail('mailed a placeholder address') });
  assert.equal(await never('booking', job, { name: 'Sam', email: 'walk-in-1a2b@walk-in.invalid' }), 'disabled');
});

test('SMTP errors and skipped mail are distinct and never reverse a transaction', async () => {
  assert.equal(await createNotifier(env)('booking', job, customer), 'disabled');
  const failing = createNotifier(env, { sendMail: async () => { throw Error('offline'); } });
  assert.equal(await failing('booking', job, customer), 'failed');
  assert.equal(await failing('booking', job, null), 'failed');
});

test('paid email contains a real PDF and the saved prices, delivered only to an in-memory transport', async () => {
  const invoice = presentBooking(job, [{ issue: 1, sku: 'OF-1', name: 'Oil filter', quantity: 2, unitPrice: 65025 }]);
  const paid = presentBooking({ ...job, ...paymentFields(invoice) });
  const memory = nodemailer.createTransport({ streamTransport: true, buffer: true });
  let result;
  const notify = createNotifier(env, { sendMail: async mail => {
    assert.match(mail.text, /Rs. 1,300.50/);
    assert.match(mail.text, /Rs. 6,800.60/);
    assert.equal(mail.attachments[0].content.subarray(0, 4).toString(), '%PDF');
    result = await memory.sendMail(mail);
    return { accepted: result.envelope.to };
  } });
  assert.equal(await notify('payment', paid, customer), 'accepted');
  assert.deepEqual(result.envelope.to, [customer.email]);
  assert.match(result.message.toString(), /TorquePoint-Invoice-17.pdf/);
  assert.match(result.message.toString(), /application\/pdf/);
});
