// Shared by the customer site and the admin app. The booking rules come from the server, so the apps and the API can't disagree.
export { SLOTS, STATUSES, slotStarted, dateError, lastBookingDay } from '../server/logic.js';

export const money = n => 'Rs ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
const toDate = d => new Date(d.length === 10 ? d + 'T00:00:00' : d);
export const fmtDate = d => d ? toDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const fmtTime = d => `${fmtDate(d)}, ${toDate(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
export const localDate = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD
export const thisMonth = () => localDate().slice(0, 7);
