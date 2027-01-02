// The rules and the service catalogue live in the server, so the app and the API can't disagree.
export * from '../../server/workshop-rules.js';
export * from '../../server/vehicle-expert.js';
export * from '../../server/vehicle-parts.js';
export { slotStarted, today } from '../../server/logic.js';
export { servicesFor, vehicleTypes, fuels, maxYear, plateHelp, normalizePlate as validPlate } from '../../server/catalogue.js';

export const MAKES = {
  Toyota: ['Corolla', 'Axio', 'Prius', 'Aqua', 'Vitz', 'Premio', 'Land Cruiser'],
  Honda: ['Vezel', 'Fit', 'Grace', 'Civic'],
  Nissan: ['X-Trail', 'Leaf', 'Sunny', 'March'],
  Suzuki: ['Wagon R', 'Alto', 'Swift', 'Every'],
  Mitsubishi: ['Montero', 'Outlander', 'Lancer'],
  Mazda: ['Axela', 'Demio', 'CX-5'],
};
export const money = n => 'Rs ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
// Tidies a plate while it is being typed; validPlate() decides if it is a real one.
export const normalizePlate = s => s.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
export const samePhone = (a, b) => { const d = s => String(s || '').replace(/\D/g, '').slice(-9); return d(a).length === 9 && d(a) === d(b); };
