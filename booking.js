(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.SalonBooking = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DAY_NAMES_TR = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const MONTH_NAMES_TR = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
  ];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toIsoDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseIsoDate(iso) {
    const parts = String(iso || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    if (d.getFullYear() !== parts[0] || d.getMonth() !== parts[1] - 1 || d.getDate() !== parts[2]) {
      return null;
    }
    return d;
  }

  function formatDateTr(iso) {
    const d = parseIsoDate(iso);
    if (!d) return iso || '';
    return `${d.getDate()} ${MONTH_NAMES_TR[d.getMonth()]} ${d.getFullYear()}, ${DAY_NAMES_TR[d.getDay()]}`;
  }

  function formatHour(hour) {
    return `${pad2(hour)}:00`;
  }

  function formatTimeRange(startHour, durationHours) {
    const dur = Math.max(1, Number(durationHours) || 1);
    return `${formatHour(startHour)} – ${formatHour(startHour + dur)}`;
  }

  /**
   * Returns proper Turkish locative suffix ('da / 'de / 'ta / 'te) for an HH:MM clock time.
   */
  function turkishTimeLocative(hhmm) {
    const parts = String(hhmm || '').split(':');
    if (parts.length !== 2) return 'da';
    const hour = parseInt(parts[0], 10);
    const min = parseInt(parts[1], 10);
    if (Number.isNaN(hour) || Number.isNaN(min)) return 'da';

    const target = min > 0 ? min : hour;
    const tensSuffix = { 10: 'da', 20: 'de', 30: 'da', 40: 'ta', 50: 'de', 0: 'da' };
    const unitSuffix = { 1: 'de', 2: 'de', 3: 'te', 4: 'te', 5: 'te', 6: 'da', 7: 'de', 8: 'de', 9: 'da' };

    if (target % 10 === 0) {
      return tensSuffix[target] || 'da';
    }
    return unitSuffix[target % 10] || 'da';
  }

  /**
   * Formats a Turkish mobile number live as "5XX XXX XX XX" (strictly 10 digits, starting with 5).
   * Handles pasted "+90 5..." or "05..." prefixes and strips any extra digits beyond 10.
   */
  function formatTrMobileInput(raw) {
    let digits = String(raw || '').replace(/\D+/g, '');
    if (digits.startsWith('90') && digits.length > 2 && digits[2] === '5') {
      digits = digits.slice(2);
    }
    while (digits.length > 0 && digits[0] !== '5') {
      digits = digits.slice(1);
    }
    digits = digits.slice(0, 10);

    const p1 = digits.slice(0, 3);
    const p2 = digits.slice(3, 6);
    const p3 = digits.slice(6, 8);
    const p4 = digits.slice(8, 10);
    return [p1, p2, p3, p4].filter(Boolean).join(' ');
  }

  function formatFullTrPhone(raw) {
    const formatted = formatTrMobileInput(raw);
    return formatted ? `+90 ${formatted}` : '';
  }

  function normalizeWhatsAppPhone(rawPhone) {
    const digits = String(rawPhone || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.length === 11 && digits.startsWith('0')) {
      return '90' + digits.slice(1);
    }
    if (digits.length === 10 && digits.startsWith('5')) {
      return '90' + digits;
    }
    return digits;
  }

  /**
   * Parses Turkish-formatted prices including optional kuruş decimals (e.g. "2.200,50 ₺", "7.500 ₺+").
   */
  function parsePriceAmount(priceText) {
    const raw = String(priceText || '');
    const isFrom = raw.includes('+');
    const cleaned = raw.replace(/[^\d.,]/g, '');
    if (!cleaned) return { amount: 0, isFrom };

    let normalized;
    if (cleaned.includes(',')) {
      // Turkish decimal format: dots are thousands separators, comma is decimal point
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      // Pure thousands-grouped integer like "2.200" or "12.500"
      normalized = cleaned.replace(/\./g, '');
    } else {
      normalized = cleaned;
    }

    const num = parseFloat(normalized);
    return {
      amount: Number.isFinite(num) ? Math.round(num * 100) / 100 : 0,
      isFrom,
    };
  }

  function formatTry(amount, isFrom) {
    const rounded = Math.round((Number(amount) || 0) * 100) / 100;
    const hasDecimals = Math.abs(rounded % 1) > 0.001;
    const formatted = rounded.toLocaleString('tr-TR', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    });
    return `${formatted} ₺${isFrom ? '+' : ''}`;
  }

  function formatDuration(totalMinutes) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    if (mins === 0) return '';
    if (mins < 60) return `${mins} dk`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `${hours} sa ${rem} dk` : `${hours} sa`;
  }

  function getRequiredHours(totalMinutes) {
    const mins = Number(totalMinutes) || 0;
    if (mins <= 0) return 1;
    return Math.max(1, Math.ceil(mins / 60));
  }

  function summarizeSelection(selectedServices) {
    const items = Array.isArray(selectedServices) ? selectedServices.filter(Boolean) : [];
    let totalMinutes = 0;
    let totalAmount = 0;
    let hasFromPrice = false;

    for (const svc of items) {
      totalMinutes += Number(svc.durationMin) || 0;
      const parsed = parsePriceAmount(svc.price);
      totalAmount += parsed.amount;
      if (parsed.isFrom) hasFromPrice = true;
    }

    totalAmount = Math.round(totalAmount * 100) / 100;

    return {
      count: items.length,
      totalMinutes,
      requiredHours: getRequiredHours(totalMinutes),
      totalAmount,
      hasFromPrice,
      formattedTotal: items.length && totalAmount > 0 ? formatTry(totalAmount, hasFromPrice) : '',
      formattedDuration: formatDuration(totalMinutes),
    };
  }

  function timeToMinutes(hhmm) {
    if (!hhmm || typeof hhmm !== 'string') return null;
    const parts = hhmm.split(':');
    if (parts.length !== 2) return null;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  }

  function getOpenStatus(schedule, nowDate) {
    const now = nowDate instanceof Date ? nowDate : new Date();
    if (!schedule || typeof schedule !== 'object') {
      return { isOpen: false, label: 'Randevu ile çalışılır' };
    }

    const todayIdx = now.getDay();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const todayRule = schedule[todayIdx];

    if (todayRule && todayRule.open && todayRule.close) {
      const openMin = timeToMinutes(todayRule.open);
      const closeMin = timeToMinutes(todayRule.close);
      if (openMin !== null && closeMin !== null) {
        if (nowMin >= openMin && nowMin < closeMin) {
          return {
            isOpen: true,
            label: `Şu an açık · Kapanış ${todayRule.close}`,
          };
        }
        if (nowMin < openMin) {
          const suffix = turkishTimeLocative(todayRule.open);
          return {
            isOpen: false,
            label: `Şu an kapalı · Bugün ${todayRule.open}’${suffix} açılır`,
          };
        }
      }
    }

    for (let offset = 1; offset <= 7; offset++) {
      const nextIdx = (todayIdx + offset) % 7;
      const rule = schedule[nextIdx];
      if (rule && rule.open) {
        const dayWord = offset === 1 ? 'Yarın' : DAY_NAMES_TR[nextIdx];
        return {
          isOpen: false,
          label: `Şu an kapalı · ${dayWord} ${rule.open}`,
        };
      }
    }

    return { isOpen: false, label: 'Şu an kapalı' };
  }

  /**
   * Checks whether a single hour slot on a date is occupied by approved bookings.
   * - slotMode === 'salon': any approved booking covering that hour marks it busy.
   * - slotMode === 'stylist': enforces BOTH per-stylist exclusivity AND total team capacity
   *   (including 'any' unassigned bookings and 'all' salon-wide blocks).
   */
  function isHourOccupied(dateStr, hour, { stylistId, teamIds, approvedBookings, slotMode = 'salon' }) {
    const dayBookings = (approvedBookings || []).filter(
      (b) =>
        b &&
        b.status === 'approved' &&
        b.date === dateStr &&
        hour >= Number(b.startHour) &&
        hour < Number(b.startHour) + Math.max(1, Number(b.durationHours) || 1)
    );

    if (!dayBookings.length) return false;

    // Salon-wide mode OR candidate itself is a salon-wide ('all') block: any existing booking conflicts.
    if (slotMode !== 'stylist' || stylistId === 'all') return true;

    // An existing salon-wide ('all') booking blocks every stylist.
    if (dayBookings.some((b) => b.stylistId === 'all')) return true;

    const validTeam = Array.isArray(teamIds) && teamIds.length ? teamIds : ['default'];

    const bookedSpecific = new Set();
    let unassignedCount = 0;
    for (const b of dayBookings) {
      if (b.stylistId && b.stylistId !== 'any' && validTeam.includes(b.stylistId)) {
        bookedSpecific.add(b.stylistId);
      } else {
        unassignedCount += 1;
      }
    }

    // If total salon capacity is already reached (e.g. 3 'any' bookings for 3 stylists),
    // the hour is full for EVERY stylist (specific or 'any').
    if (bookedSpecific.size + unassignedCount >= validTeam.length) {
      return true;
    }

    if (stylistId && stylistId !== 'any') {
      return bookedSpecific.has(stylistId);
    }

    return false;
  }

  /**
   * Returns hourly slots from startHour (default 10) to endHour (default 19) inclusive
   * and whether each hour can start a booking of `neededHours` consecutive free slots.
   */
  function getDaySlots(dateStr, options = {}) {
    const startHour = options.startHour !== undefined ? options.startHour : 10;
    const endHour = options.endHour !== undefined ? options.endHour : 19;
    const neededHours = Math.max(1, Number(options.neededHours) || 1);
    const now = options.now instanceof Date ? options.now : new Date();
    const schedule = options.schedule || null;

    const d = parseIsoDate(dateStr);
    if (!d) return [];

    if (schedule && schedule[d.getDay()] === null) {
      return [];
    }

    const todayStr = toIsoDate(now);
    const isToday = dateStr === todayStr;
    const currentHour = now.getHours();

    const raw = [];
    for (let h = startHour; h <= endHour; h++) {
      const isPast = isToday && h <= currentHour;
      const isBooked = !isPast && isHourOccupied(dateStr, h, options);
      raw.push({
        hour: h,
        label: formatHour(h),
        isPast,
        isBooked,
      });
    }

    return raw.map((slot, idx) => {
      if (slot.isPast) {
        return { ...slot, status: 'past', canStart: false };
      }
      if (slot.isBooked) {
        return { ...slot, status: 'booked', canStart: false };
      }

      let fits = idx + neededHours <= raw.length;
      if (fits) {
        for (let k = 0; k < neededHours; k++) {
          const next = raw[idx + k];
          if (!next || next.isBooked || next.isPast) {
            fits = false;
            break;
          }
        }
      }

      return {
        ...slot,
        status: fits ? 'available' : 'insufficient',
        canStart: fits,
      };
    });
  }

  /**
   * Computes calendar day status for a date within the 1-month booking window.
   * Statuses: 'past' | 'out-of-range' | 'closed' | 'full' | 'available'
   */
  function getDayStatus(dateStr, options = {}) {
    const now = options.now instanceof Date ? options.now : new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const maxDays = options.maxDaysAhead !== undefined ? options.maxDaysAhead : 30;
    const maxDate = new Date(todayStart);
    maxDate.setDate(maxDate.getDate() + maxDays);

    const d = parseIsoDate(dateStr);
    if (!d) return { status: 'out-of-range', availableCount: 0, bookedCount: 0 };
    if (d < todayStart) return { status: 'past', availableCount: 0, bookedCount: 0 };
    if (d > maxDate) return { status: 'out-of-range', availableCount: 0, bookedCount: 0 };

    if (options.schedule && options.schedule[d.getDay()] === null) {
      return { status: 'closed', availableCount: 0, bookedCount: 0 };
    }

    const slots = getDaySlots(dateStr, options);
    const availableCount = slots.filter((s) => s.canStart).length;
    const bookedCount = slots.filter((s) => s.status === 'booked').length;
    const futureCount = slots.filter((s) => s.status !== 'past').length;

    if (futureCount === 0) {
      return { status: 'past', availableCount: 0, bookedCount: 0 };
    }

    if (availableCount === 0) {
      return {
        status: bookedCount > 0 ? 'full' : 'past',
        availableCount: 0,
        bookedCount,
      };
    }

    return {
      status: 'available',
      availableCount,
      bookedCount,
    };
  }

  function hasBookingConflict(candidate, existingBookings, teamIds, slotMode = 'salon') {
    const others = (existingBookings || []).filter(
      (b) => b && b.status === 'approved' && b.id !== candidate.id && b.date === candidate.date
    );
    const dur = Math.max(1, Number(candidate.durationHours) || 1);
    for (let h = Number(candidate.startHour); h < Number(candidate.startHour) + dur; h++) {
      if (
        isHourOccupied(candidate.date, h, {
          stylistId: candidate.stylistId,
          teamIds,
          approvedBookings: others,
          slotMode,
        })
      ) {
        return true;
      }
    }
    return false;
  }

  function validateBookingForm({
    fullName,
    phone,
    date,
    startHour,
    durationHours,
    requireTrMobile = false,
    minHour = 10,
    maxHour = 19,
  } = {}) {
    const cleanName = String(fullName || '').trim();
    const digits = String(phone || '').replace(/\D+/g, '');
    if (cleanName.length < 2) {
      return { ok: false, error: 'Lütfen adınızı ve soyadınızı girin.' };
    }
    if (requireTrMobile) {
      const mobileDigits = formatTrMobileInput(phone).replace(/\D+/g, '');
      if (mobileDigits.length !== 10 || !mobileDigits.startsWith('5')) {
        return { ok: false, error: 'Lütfen 5 ile başlayan 10 haneli telefon numaranızı girin.' };
      }
    } else if (digits.length < 10 || digits.length > 13) {
      return { ok: false, error: 'Lütfen geçerli bir telefon numarası girin.' };
    }
    if (!date || !parseIsoDate(date)) {
      return { ok: false, error: 'Lütfen geçerli bir tarih seçin.' };
    }
    const hourNum = Number(startHour);
    const durNum = Number(durationHours);
    const closingHour = maxHour + 1;
    if (
      Number.isNaN(hourNum) ||
      hourNum < minHour ||
      hourNum > maxHour ||
      Number.isNaN(durNum) ||
      durNum < 1 ||
      hourNum + durNum > closingHour
    ) {
      return {
        ok: false,
        error: `Randevu saatleri ${formatHour(minHour)} – ${formatHour(closingHour)} aralığını aşamaz.`,
      };
    }
    return { ok: true, error: '' };
  }

  function buildClientWhatsAppUrl(appointment, salonLabel) {
    if (!appointment) return '';
    const phone = normalizeWhatsAppPhone(appointment.clientPhone);
    if (!phone) return '';

    const salon = String(salonLabel || 'Salonumuz').trim();
    const client = String(appointment.clientName || '').trim();
    const greeting = client ? `Merhaba ${client},` : 'Merhaba,';
    const when = `${formatDateTr(appointment.date)} saat ${formatTimeRange(
      appointment.startHour,
      appointment.durationHours
    )}`;

    let body;
    if (appointment.status === 'approved') {
      body = `${greeting} ${when} için ${salon} randevunuz onaylanmıştır. Görüşmek üzere!`;
    } else if (appointment.status === 'cancelled') {
      body = `${greeting} ${when} için ${salon} randevunuz iptal edilmiştir. Yeni bir gün planlamak isterseniz buradan yazabilirsiniz.`;
    } else {
      body = `${greeting} ${when} için ${salon} randevu talebinizi aldık. Onaylamak için müsaitliğinizi teyit eder misiniz?`;
    }

    return `https://wa.me/${phone}?text=${encodeURIComponent(body)}`;
  }

  return {
    DAY_NAMES_TR,
    MONTH_NAMES_TR,
    toIsoDate,
    parseIsoDate,
    formatDateTr,
    formatHour,
    formatTimeRange,
    turkishTimeLocative,
    formatTrMobileInput,
    formatFullTrPhone,
    normalizeWhatsAppPhone,
    buildClientWhatsAppUrl,
    parsePriceAmount,
    formatTry,
    formatDuration,
    getRequiredHours,
    summarizeSelection,
    getOpenStatus,
    isHourOccupied,
    getDaySlots,
    getDayStatus,
    hasBookingConflict,
    validateBookingForm,
  };
});
