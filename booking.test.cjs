const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getRequiredHours,
  parsePriceAmount,
  formatTry,
  summarizeSelection,
  getOpenStatus,
  getDaySlots,
  getDayStatus,
  hasBookingConflict,
  validateBookingForm,
  formatTrMobileInput,
  formatFullTrPhone,
  buildClientWhatsAppUrl,
  turkishTimeLocative,
} = require('./booking.js');

const SCHEDULE = {
  0: { open: '11:00', close: '18:00' },
  1: null, // Pazartesi Kapalı
  2: { open: '09:30', close: '20:00' },
  3: { open: '09:30', close: '20:00' },
  4: { open: '09:30', close: '20:00' },
  5: { open: '09:30', close: '20:00' },
  6: { open: '09:30', close: '20:00' },
};

const TEAM = ['x', 'y', 'z'];

test('getRequiredHours rounds minutes up into hourly blocks', () => {
  assert.equal(getRequiredHours(0), 1);
  assert.equal(getRequiredHours(45), 1);
  assert.equal(getRequiredHours(60), 1);
  assert.equal(getRequiredHours(75), 2);
  assert.equal(getRequiredHours(120), 2);
  assert.equal(getRequiredHours(180), 3);
});

test('parsePriceAmount handles integer and kuruş decimal TR prices accurately', () => {
  assert.deepEqual(parsePriceAmount('2.200 ₺'), { amount: 2200, isFrom: false });
  assert.deepEqual(parsePriceAmount('7.500 ₺+'), { amount: 7500, isFrom: true });
  assert.deepEqual(parsePriceAmount('2.200,50 ₺'), { amount: 2200.5, isFrom: false });
  assert.deepEqual(parsePriceAmount('950,75 ₺+'), { amount: 950.75, isFrom: true });
  assert.equal(formatTry(2200.5, false), '2.200,50 ₺');
  assert.equal(formatTry(2200, false), '2.200 ₺');
});

test('summarizeSelection sums decimal kuruş prices without 100x inflation', () => {
  const res = summarizeSelection([
    { name: 'Hizmet 1', durationMin: 60, price: '2.200,50 ₺' },
    { name: 'Hizmet 6', durationMin: 50, price: '2.400,25 ₺' },
  ]);
  assert.equal(res.totalMinutes, 110);
  assert.equal(res.requiredHours, 2);
  assert.equal(res.totalAmount, 4600.75);
  assert.equal(res.formattedTotal, '4.600,75 ₺');
});

test('stylist mode prevents overbooking when 3 any-bookings saturate capacity even for specific stylist', () => {
  const now = new Date(2026, 11, 8, 9, 0);
  const bookings = [
    { id: '1', date: '2026-12-10', startHour: 12, durationHours: 1, stylistId: 'any', status: 'approved' },
    { id: '2', date: '2026-12-10', startHour: 12, durationHours: 1, stylistId: 'any', status: 'approved' },
    { id: '3', date: '2026-12-10', startHour: 12, durationHours: 1, stylistId: 'any', status: 'approved' },
  ];

  // Specific stylist X must also see 12:00 as booked because all 3 team slots are full
  const slotsForX = getDaySlots('2026-12-10', {
    neededHours: 1,
    stylistId: 'x',
    teamIds: TEAM,
    slotMode: 'stylist',
    approvedBookings: bookings,
    schedule: SCHEDULE,
    now,
  });
  assert.equal(slotsForX.find((s) => s.hour === 12).status, 'booked');
});

test('hasBookingConflict catches salon-wide ("all") booking colliding with existing stylist booking', () => {
  const existing = [
    { id: 'a', date: '2026-12-12', startHour: 14, durationHours: 2, stylistId: 'x', status: 'approved' },
  ];
  // Admin adding "all" over existing X booking must be caught as conflict
  assert.equal(
    hasBookingConflict({ id: 'b', date: '2026-12-12', startHour: 10, durationHours: 10, stylistId: 'all' }, existing, TEAM, 'stylist'),
    true
  );
  // Adding Y at 15:00 when only X is booked is still allowed in stylist mode
  assert.equal(
    hasBookingConflict({ id: 'c', date: '2026-12-12', startHour: 15, durationHours: 1, stylistId: 'y' }, existing, TEAM, 'stylist'),
    false
  );
  // Adding Y at 15:00 in salon mode conflicts
  assert.equal(
    hasBookingConflict({ id: 'c', date: '2026-12-12', startHour: 15, durationHours: 1, stylistId: 'y' }, existing, TEAM, 'salon'),
    true
  );
});

test('past hours on today never turn today red "full" after closing time', () => {
  // Dec 8, 2026 at 21:00 (after closing), with a morning approved booking at 10:00
  const afterClose = new Date(2026, 11, 8, 21, 0);
  const bookings = [
    { id: 'm1', date: '2026-12-08', startHour: 10, durationHours: 2, stylistId: 'x', status: 'approved' },
  ];

  const slots = getDaySlots('2026-12-08', {
    neededHours: 1,
    stylistId: 'x',
    teamIds: TEAM,
    slotMode: 'stylist',
    approvedBookings: bookings,
    schedule: SCHEDULE,
    now: afterClose,
  });
  assert.equal(slots.find((s) => s.hour === 10).status, 'past');

  const dayStatus = getDayStatus('2026-12-08', {
    neededHours: 1,
    stylistId: 'x',
    teamIds: TEAM,
    slotMode: 'stylist',
    approvedBookings: bookings,
    schedule: SCHEDULE,
    now: afterClose,
  });
  assert.equal(dayStatus.status, 'past');
});

test('validateBookingForm rejects end hours past closing (e.g. 18:00 + 10h = 28:00)', () => {
  assert.equal(
    validateBookingForm({ fullName: 'Müşteri 1', phone: '532 200 55 69', date: '2026-12-12', startHour: 18, durationHours: 10 }).ok,
    false
  );
  assert.equal(
    validateBookingForm({ fullName: 'Müşteri 1', phone: '532 200 55 69', date: '2026-12-12', startHour: 18, durationHours: 2 }).ok,
    true
  );
  assert.equal(
    validateBookingForm({ fullName: 'Müşteri 1', phone: '532 200 55 69', date: '2026-12-12', startHour: 19, durationHours: 2 }).ok,
    false
  );
  assert.equal(
    validateBookingForm({ fullName: 'Müşteri 1', phone: '532 200 55 69', date: '2026-12-12', startHour: 10, durationHours: 10 }).ok,
    true
  );
});

test('Turkish vowel harmony locative suffix for opening times', () => {
  assert.equal(turkishTimeLocative('09:30'), 'da');
  assert.equal(turkishTimeLocative('11:00'), 'de');
  assert.equal(turkishTimeLocative('10:00'), 'da');
  assert.equal(turkishTimeLocative('13:00'), 'te');
  assert.equal(turkishTimeLocative('14:00'), 'te');
  assert.equal(turkishTimeLocative('15:00'), 'te');

  // Sunday 09:00 before 11:00 open -> "Bugün 11:00’de açılır"
  const sunMorning = new Date(2026, 11, 6, 9, 0);
  assert.equal(getOpenStatus(SCHEDULE, sunMorning).label, 'Şu an kapalı · Bugün 11:00’de açılır');
});

test('formatTrMobileInput handles full pasted +90 and 05 formats without truncation', () => {
  assert.equal(formatTrMobileInput('+90 532 200 55 69'), '532 200 55 69');
  assert.equal(formatTrMobileInput('0532 200 55 69'), '532 200 55 69');
  assert.equal(formatTrMobileInput('53220055699999'), '532 200 55 69');
  assert.equal(formatFullTrPhone('+90 532 200 55 69'), '+90 532 200 55 69');
});

test('buildClientWhatsAppUrl generates status-specific TR confirmation links', () => {
  const approvedUrl = buildClientWhatsAppUrl(
    {
      clientName: 'Müşteri 1',
      clientPhone: '+90 532 200 55 69',
      date: '2026-12-10',
      startHour: 14,
      durationHours: 2,
      status: 'approved',
    },
    'Hair Saloon Çukurova'
  );
  assert.ok(approvedUrl.startsWith('https://wa.me/905322005569?text='));
  assert.ok(decodeURIComponent(approvedUrl).includes('onaylanmıştır'));
});
