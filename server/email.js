import nodemailer from 'nodemailer';
import { invoicePdf } from './docs.js';
import { money, nextServiceMileage, realEmail } from './logic.js';

export function smtpTransport(env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = env;
  if (!host || !user || !pass?.trim()) return null;
  const port = Number(env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user, pass: host === 'smtp.gmail.com' ? pass.replaceAll(' ', '') : pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const statusNotes = {
  Booked: 'Your appointment is back on the schedule.',
  'Vehicle Received': 'We’ve checked in your vehicle at the service center.',
  'Awaiting Parts': 'We’re waiting for parts. We’ll let you know when work resumes.',
  'In Progress': 'Our team is working on your vehicle.',
  'Ready for Pickup': 'Your vehicle is ready for collection at TorquePoint.',
  Completed: 'Your service is complete. Thank you for choosing TorquePoint.',
};

function content(event, job, message) {
  switch (event) {
    case 'booking': return ['Booking confirmed', 'Your appointment is confirmed.'];
    case 'reschedule': return ['Appointment rescheduled', 'Your new appointment replaces your previous time.'];
    case 'cancel': return ['Booking cancelled', 'Your appointment has been cancelled.'];
    case 'no-show': return ['Missed appointment', 'We didn’t see you at your appointment, so we cancelled it. You can book a new time whenever it suits you.'];
    case 'update': return ['Workshop update', message];
    case 'review': return ['Reply to your review', message];
    case 'payment': return ['Payment received', 'Thank you for your payment. Your itemized PDF invoice is attached.'];
    case 'status': return [job.status, statusNotes[job.status]];
    default: throw new Error('Unknown notification type');
  }
}

// Both formats use the same facts. Only server-owned strings become HTML markup.
export function renderNotification(event, job, customer, message, appUrl) {
  const [title, note] = content(event, job, message);
  const complete = event === 'status' && job.status === 'Completed';
  const facts = [
    ['Vehicle', job.vehicle_details], ['Service', job.service_name],
    [['cancel', 'no-show'].includes(event) ? 'Cancelled slot' : 'Appointment', job.booking_date + ' · ' + job.booking_time],
  ];
  if (event === 'update') facts.push(['Status', job.status]);
  if (event === 'booking') facts.push(['Service charges', money(job.price)]);
  if (event === 'payment') facts.push(['Services', money(job.serviceTotal)], ['Spare parts', money(job.partsTotal)], ['Total paid', money(job.price)]);
  // What the counter agreed at handover. Jobs completed in the old admin app have no plan, so estimate one.
  const plan = job.workshop?.handover;
  if (complete) facts.push(['Mileage', job.vehicle_mileage + ' km'], plan?.km
    ? ['Next service', `${plan.km} km or by ${new Date(plan.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`]
    : ['Estimated next service', nextServiceMileage(job.service_name, job.vehicle_mileage) + ' km']);
  const greeting = customer.name ? 'Hi ' + customer.name + ',' : 'Hello,';
  const subject = 'TorquePoint · ' + title + ' · #INV-' + job.id;
  const url = new URL(appUrl || 'http://localhost:5173');
  const link = ['https:', 'http:'].includes(url.protocol) && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    ? url.origin + (complete ? '/rate/' + job.id : '/history') : null;
  const action = complete ? 'Rate your service' : 'View service history';
  const footer = 'TorquePoint Service Center';
  const text = [subject, greeting, note, ...facts.map(([label, value]) => label + ': ' + value),
    link && action + ': ' + link, footer].filter(Boolean).join('\n\n');
  const html = `<div style="background:#f4f7fb;padding:18px;font:15px/1.6 Arial,sans-serif;color:#112039">
    <div style="max-width:570px;margin:auto;background:#fff;border-radius:14px;overflow:hidden">
      <div style="padding:20px 24px;background:#0b1c37;color:white;font-size:21px;font-weight:bold">Torque<span style="color:#71abff">Point</span></div>
      <div style="padding:24px">
        <div style="color:#115ce0;font-weight:bold">#INV-${escape(job.id)}</div>
        <h1 style="font-size:24px;margin:4px 0 18px">${escape(title)}</h1>
        <p>${escape(greeting)}</p><p>${escape(note).replace(/\r?\n/g, '<br>')}</p>
        <table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px">
        ${facts.map(([label, value]) => `<tr><td style="vertical-align:top;padding:10px 6px;border-top:1px solid #dde6f0;color:#526581">${label}</td>
          <td style="padding:10px 6px;border-top:1px solid #dde6f0;font-weight:bold;overflow-wrap:anywhere">${escape(value)}</td></tr>`).join('')}
        </table>
        ${link ? `<a href="${escape(link)}" style="display:inline-block;margin-top:20px;padding:10px 18px;background:#115ce0;color:white;text-decoration:none;border-radius:8px">${action}</a>` : ''}
        <p style="color:#526581;margin:20px 0 0">${footer}</p>
      </div>
    </div></div>`;
  return { subject, text, html };
}

// A saved appointment or payment must remain successful even if PDF or SMTP fails.
export function createNotifier(env, transport = smtpTransport(env)) {
  return async function notify(event, job, customer, message, business) {
    if (!transport) return 'disabled';
    if (customer?.email && !realEmail(customer.email)) return 'disabled'; // walk-in customers without an email
    if (!customer?.email || /[\r\n,;<>]/.test(customer.email)) return 'failed';
    try {
      const mail = renderNotification(event, job, customer, message, env.APP_URL);
      if (event === 'payment') mail.attachments = [{
        filename: `TorquePoint-Invoice-${job.id}.pdf`, content: await invoicePdf(job, customer, business), contentType: 'application/pdf',
      }];
      const result = await transport.sendMail({
        from: env.MAIL_FROM || { name: 'TorquePoint', address: env.SMTP_USER },
        to: { address: customer.email }, ...mail,
      });
      if (!result.accepted?.length) throw new Error('Recipient rejected');
      return 'accepted';
    } catch (error) {
      console.error('[mail]', event, job.id, error.code || 'failed');
      return 'failed';
    }
  };
}

export const notify = createNotifier(process.env);
