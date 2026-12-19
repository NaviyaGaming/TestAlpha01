import { bookingItems } from './booking-items.js';
// Invoice PDF + outgoing email.
import PDFDocument from 'pdfkit';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'node:url';
import { money } from './logic.js';

const LOGO = fileURLToPath(new URL('./logo.png', import.meta.url));
const BLUE = '#0052CC', MUTED = '#64748B', DARK = '#0F172A';
const fmtDate = d => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

export function invoicePdf(b, customer) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks = [];
    doc.on('data', c => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);

    // Header
    try { doc.image(LOGO, 50, 45, { height: 45 }); } catch { /* logo optional */ }
    doc.fillColor(BLUE).font('Helvetica-Bold').fontSize(24).text('TorquePoint', 105, 55);
    doc.fillColor(MUTED).font('Helvetica').fontSize(10)
      .text(`Invoice #INV-${b.id}`, 350, 50, { align: 'right' })
      .text(`Date: ${fmtDate(b.created_at)}`, { align: 'right' })
      .text(b.paid_at ? `Status: PAID (${fmtDate(b.paid_at)})` : 'Status: UNPAID - pay at the service center', { align: 'right' });
    doc.moveTo(50, 105).lineTo(545, 105).strokeColor(BLUE).lineWidth(2).stroke();

    // Bill to + appointment
    doc.fillColor(MUTED).fontSize(9).text('BILL TO', 50, 125).text('APPOINTMENT', 350, 125);
    doc.fillColor(DARK).fontSize(11).font('Helvetica-Bold').text(customer.name || 'Customer', 50, 140);
    doc.font('Helvetica').text(customer.email).text(customer.phone || '');
    doc.text(fmtDate(b.booking_date + 'T00:00:00'), 350, 140).text(b.booking_time, 350);

    doc.font('Helvetica').fontSize(10).text('Vehicle: ' + b.vehicle_details, 50, 200, { width: 495 });
    let bottom = doc.y + 14;
    function tableHeader() {
      doc.rect(50, bottom, 495, 24).fill('#F8FAFC');
      doc.fillColor(MUTED).fontSize(9)
        .text('SERVICE', 56, bottom + 8, { width: 240 })
        .text('EST. TIME', 305, bottom + 8, { width: 95 })
        .text('AMOUNT', 405, bottom + 8, { width: 134, align: 'right' });
      doc.fillColor(DARK).fontSize(11);
      bottom += 24;
    }
    tableHeader();
    for (const item of bookingItems(b)) {
      const time = item.est_time || '-';
      const height = 16 + Math.max(doc.heightOfString(item.service_name, { width: 240 }),
        doc.heightOfString(time, { width: 95 }));
      if (bottom + height > 680) {
        doc.addPage();
        bottom = 50;
        tableHeader();
      }
      doc.text(item.service_name, 56, bottom + 8, { width: 240 })
        .text(time, 305, bottom + 8, { width: 95 })
        .text(money(item.price), 405, bottom + 8, { width: 134, align: 'right' });
      bottom += height;
      doc.moveTo(50, bottom).lineTo(545, bottom).strokeColor('#E2E8F0').lineWidth(1).stroke();
    }

    // Totals
    const row = (label, value, ty, bold) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 14 : 11).fillColor(DARK).text(label, 330, ty);
      doc.fillColor(bold ? BLUE : DARK).text(value, 385, ty, { width: 160, align: 'right' });
    };
    row('Subtotal', money(b.price), bottom + 20);
    row('Tax (0%)', money(0), bottom + 40);
    doc.moveTo(290, bottom + 62).lineTo(545, bottom + 62).strokeColor(DARK).lineWidth(1.5).stroke();
    row(b.paid_at ? 'Total Paid' : 'Total Due', money(b.price), bottom + 72, true);

    doc.fillColor(MUTED).font('Helvetica').fontSize(9)
      .text('TorquePoint Service Center - 124 Galle Road, Colombo - +94 11 234 5678', 50, 770, { align: 'center', width: 495 });
    doc.end();
  });
}

const smtp = process.env.SMTP_HOST && nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

// Never throws: a failed email must not fail the request that triggered it.
export async function sendMail(to, subject, html, attachments) {
  if (!smtp) return console.warn(`[mail] SMTP not configured, skipped "${subject}" to ${to}`);
  try {
    await smtp.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, html, attachments });
  } catch (e) {
    console.error('[mail] failed:', e.message);
  }
}

// Escape values interpolated into email HTML.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
