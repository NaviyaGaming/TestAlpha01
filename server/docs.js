import { presentBooking } from './booking-items.js';
// Invoice PDF.
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';
import { money, realEmail } from './logic.js';

const LOGO = fileURLToPath(new URL('./logo.png', import.meta.url));
const BLUE = '#0052CC', MUTED = '#64748B', DARK = '#0F172A';
const fmtDate = d => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

export function invoicePdf(b, customer, biz = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks = [];
    doc.on('data', c => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);

    // Header
    try { doc.image(LOGO, 50, 45, { height: 45 }); } catch { /* logo optional */ }
    const name = biz.name || 'TorquePoint';
    doc.fillColor(BLUE).font('Helvetica-Bold').fontSize(24);
    for (let size = 24; size > 12 && doc.widthOfString(name) > 235;) doc.fontSize(--size); // one line beside the invoice number
    doc.text(name, 105, 68 - doc.currentLineHeight() / 2, { width: 240, height: 45, ellipsis: true });
    doc.fillColor(MUTED).font('Helvetica').fontSize(10)
      .text(`Invoice #INV-${b.id}`, 350, 50, { align: 'right' })
      .text(`Date: ${fmtDate(b.created_at)}`, { align: 'right' })
      .text(b.paid_at ? `Status: PAID (${fmtDate(b.paid_at)})` : 'Status: UNPAID - pay at the service center', { align: 'right' });
    doc.moveTo(50, 105).lineTo(545, 105).strokeColor(BLUE).lineWidth(2).stroke();

    // Bill to + appointment
    doc.fillColor(MUTED).fontSize(9).text('BILL TO', 50, 125).text('APPOINTMENT', 350, 125);
    doc.fillColor(DARK).fontSize(11).font('Helvetica-Bold').text(customer.name || 'Customer', 50, 140);
    doc.font('Helvetica');
    for (const line of [realEmail(customer.email), customer.phone].filter(Boolean)) doc.text(line);
    doc.text(fmtDate(b.booking_date + 'T00:00:00'), 350, 140).text(b.booking_time, 350);

    doc.font('Helvetica').fontSize(10).text('Vehicle: ' + b.vehicle_details, 50, 200, { width: 495 });
    let bottom = doc.y + 14;
    const bill = b.items ? b : presentBooking(b);
    function section(title, detail, rows) {
      function header() {
        doc.rect(50, bottom, 495, 24).fill('#F8FAFC');
        doc.fillColor(MUTED).fontSize(9)
          .text(title, 56, bottom + 8, { width: 210 })
          .text(detail, 270, bottom + 8, { width: 145 })
          .text('AMOUNT', 415, bottom + 8, { width: 124, align: 'right' });
        doc.fillColor(DARK).fontSize(10);
        bottom += 24;
      }
      for (const [i, [name, detailText, price]] of rows.entries()) {
        doc.fontSize(10);
        const height = 16 + Math.max(doc.heightOfString(name, { width: 210 }),
          doc.heightOfString(detailText, { width: 145 }));
        if (bottom + height + (i === 0 ? 24 : 0) > 650) {
          doc.addPage();
          bottom = 50;
          header();
        } else if (i === 0) header();
        doc.text(name, 56, bottom + 8, { width: 210 })
          .text(detailText, 270, bottom + 8, { width: 145 })
          .text(money(price), 415, bottom + 8, { width: 124, align: 'right' });
        bottom += height;
        doc.moveTo(50, bottom).lineTo(545, bottom).strokeColor('#E2E8F0').lineWidth(1).stroke();
      }
    }
    section('SERVICES', 'EST. TIME', bill.items.map(s => [s.service_name, s.est_time || '-', s.price]));
    section('SPARE PARTS', 'QTY x UNIT PRICE', bill.parts.map(p =>
      [p.name + ' (' + p.sku + ')', p.quantity + ' x ' + money(p.unitPrice), p.amount]));

    function row(label, amount, offset, bold = false) {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 13 : 10);
      doc.fillColor(DARK).text(label, 265, bottom + offset, { width: 105 });
      doc.fillColor(bold ? BLUE : DARK).text(money(amount), 370, bottom + offset, { width: 175, align: 'right' });
    }
    row('Services', bill.serviceTotal, 14);
    row('Spare parts', bill.partsTotal, 32);
    row('Tax (0%)', 0, 50);
    doc.moveTo(265, bottom + 68).lineTo(545, bottom + 68).strokeColor(DARK).lineWidth(1.5).stroke();
    row(b.paid_at ? 'Total Paid' : 'Total Due', bill.price, 78, true);

    doc.fillColor(MUTED).font('Helvetica').fontSize(9)
      .text([biz.name, biz.address, biz.phone, biz.email].filter(Boolean).join(' - '), 50, 770, { align: 'center', width: 495 });
    doc.end();
  });
}
