/**
 * Unified Appointment Data Store
 * - Uses Supabase REST/Auth API directly when SALON_CONFIG.supabase.url & anonKey are set.
 * - Falls back to local browser demo mode (localStorage) for offline previewing.
 */
(function (root) {
  const STORAGE_KEY = 'hair_salon_appointments_v1';
  const SESSION_KEY = 'hair_salon_admin_session_v1';

  function getSupabaseConfig() {
    const sb = root.SALON_CONFIG && root.SALON_CONFIG.supabase;
    if (sb && sb.url && sb.anonKey) {
      return {
        url: String(sb.url).trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, ''),
        anonKey: String(sb.anonKey).trim(),
      };
    }
    return null;
  }

  function isSupabaseMode() {
    return Boolean(getSupabaseConfig());
  }

  // --------------------------------------------------------------------------
  // Local Demo Seed & Storage Helpers
  // --------------------------------------------------------------------------
  function nextOpenIsoDate(offsetDays) {
    const booking = root.SalonBooking;
    const schedule = (root.SALON_CONFIG && root.SALON_CONFIG.schedule) || {};
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    let tries = 0;
    while (schedule[d.getDay()] === null && tries < 7) {
      d.setDate(d.getDate() + 1);
      tries += 1;
    }
    return booking ? booking.toIsoDate(d) : d.toISOString().slice(0, 10);
  }

  function createSeedBookings() {
    const daySoon = nextOpenIsoDate(1);
    const dayFull = nextOpenIsoDate(3);
    const dayPending = nextOpenIsoDate(2);
    return [
      {
        id: 'demo-approved-1',
        date: daySoon,
        startHour: 11,
        durationHours: 1,
        stylistId: 'all',
        stylistName: 'Tüm Salon',
        services: [{ name: 'Hizmet 1', price: '2.200 ₺', durationMin: 60 }],
        totalPrice: '2.200 ₺',
        totalMinutes: 60,
        clientName: 'Müşteri 1',
        clientPhone: '+90 532 000 00 01',
        note: 'Örnek onaylı randevu (11:00–12:00 dolu görünür)',
        status: 'approved',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'demo-approved-2',
        date: daySoon,
        startHour: 14,
        durationHours: 2,
        stylistId: 'x',
        stylistName: 'X',
        services: [
          { name: 'Hizmet 1', price: '2.200 ₺', durationMin: 60 },
          { name: 'Hizmet 6', price: '2.400 ₺', durationMin: 50 },
        ],
        totalPrice: '4.600 ₺',
        totalMinutes: 110,
        clientName: 'Müşteri 2',
        clientPhone: '+90 532 000 00 02',
        note: 'Uzman X 14:00–16:00 dolu örneği',
        status: 'approved',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'demo-full-day',
        date: dayFull,
        startHour: 10,
        durationHours: 10,
        stylistId: 'all',
        stylistName: 'Tüm Salon',
        services: [{ name: 'Özel Gün Kapatma', price: '—', durationMin: 600 }],
        totalPrice: '—',
        totalMinutes: 600,
        clientName: 'Tam Gün Kapalı',
        clientPhone: '+90 532 000 00 03',
        note: 'Tam gün dolu takvim örneği (kırmızı görünür)',
        status: 'approved',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'demo-pending-1',
        date: dayPending,
        startHour: 15,
        durationHours: 2,
        stylistId: 'y',
        stylistName: 'Y',
        services: [{ name: 'Hizmet 5', price: '2.600 ₺', durationMin: 75 }],
        totalPrice: '2.600 ₺',
        totalMinutes: 75,
        clientName: 'Müşteri 3',
        clientPhone: '+90 532 000 00 04',
        note: 'Onay bekleyen örnek talep',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ];
  }

  function readLocalBookings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createSeedBookings();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return createSeedBookings();
    }
  }

  function writeLocalBookings(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {
      // ignore quota errors in private browsing
    }
  }

  function mapDbRowToAppointment(row) {
    return {
      id: row.id,
      date: row.appointment_date,
      startHour: Number(row.start_hour),
      durationHours: Number(row.duration_hours) || 1,
      stylistId: row.stylist_id || 'any',
      stylistName: row.stylist_name || 'Fark etmez',
      services: Array.isArray(row.services_json) ? row.services_json : [],
      totalPrice: row.total_price || '',
      totalMinutes: Number(row.total_minutes) || 60,
      clientName: row.client_name || '',
      clientPhone: row.client_phone || '',
      note: row.note || '',
      status: row.status || 'pending',
      createdAt: row.created_at || '',
    };
  }

  // --------------------------------------------------------------------------
  // Session Storage & Automatic Refresh (Supabase JWT + Demo flag)
  // --------------------------------------------------------------------------
  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const expectedMode = isSupabaseMode() ? 'supabase' : 'demo';
      if (!parsed || parsed.mode !== expectedMode) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function setSession(session) {
    try {
      if (!session) {
        sessionStorage.removeItem(SESSION_KEY);
      } else {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      }
    } catch (_) {
      // ignore
    }
  }

  async function sbFetch(path, { method = 'GET', body, token, prefer, keepalive } = {}) {
    const sb = getSupabaseConfig();
    const headers = {
      apikey: sb.anonKey,
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    } else if (sb.anonKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${sb.anonKey}`;
    }
    if (prefer) headers.Prefer = prefer;

    const res = await fetch(`${sb.url}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive: Boolean(keepalive),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = text;
    }

    if (!res.ok) {
      const msg = (data && (data.message || data.error_description || data.error)) || 'İşlem tamamlanamadı.';
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function refreshAdminSession() {
    const current = getSession();
    if (!current || current.mode !== 'supabase' || !current.refreshToken) {
      setSession(null);
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }

    try {
      const data = await sbFetch('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: current.refreshToken },
      });
      const refreshed = {
        mode: 'supabase',
        accessToken: data.access_token,
        refreshToken: data.refresh_token || current.refreshToken,
        expiresAt: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000,
        email: (data.user && data.user.email) || current.email,
      };
      setSession(refreshed);
      return refreshed;
    } catch (_) {
      setSession(null);
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }
  }

  /**
   * Authenticated Supabase request with proactive token refresh and single 401 retry.
   */
  async function authedSbFetch(path, options = {}) {
    let session = getSession();
    if (!session || session.mode !== 'supabase' || !session.accessToken) {
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }

    // Proactively refresh if token expires within 60 seconds
    if (session.expiresAt && Date.now() >= session.expiresAt - 60000) {
      session = await refreshAdminSession();
    }

    try {
      return await sbFetch(path, { ...options, token: session.accessToken });
    } catch (err) {
      if (err && err.status === 401) {
        const refreshed = await refreshAdminSession();
        return sbFetch(path, { ...options, token: refreshed.accessToken });
      }
      throw err;
    }
  }

  // --------------------------------------------------------------------------
  // Public Visitor API (NEVER exposes PII!)
  // --------------------------------------------------------------------------
  async function getBusySlots(fromDate, toDate) {
    if (isSupabaseMode()) {
      const rows = await sbFetch('/rest/v1/rpc/get_busy_slots', {
        method: 'POST',
        body: { p_from: fromDate, p_to: toDate },
      });
      return (rows || []).map((r) => ({
        date: r.appointment_date,
        startHour: Number(r.start_hour),
        durationHours: Number(r.duration_hours) || 1,
        stylistId: r.stylist_id || 'any',
        status: 'approved',
      }));
    }

    return readLocalBookings()
      .filter((b) => b.status === 'approved' && b.date >= fromDate && b.date <= toDate)
      .map((b) => ({
        date: b.date,
        startHour: Number(b.startHour),
        durationHours: Number(b.durationHours) || 1,
        stylistId: b.stylistId || 'any',
        status: 'approved',
      }));
  }

  async function createAppointmentRequest(payload) {
    if (isSupabaseMode()) {
      return sbFetch('/rest/v1/rpc/create_appointment_request', {
        method: 'POST',
        body: {
          p_date: payload.date,
          p_start_hour: Number(payload.startHour),
          p_duration_hours: Number(payload.durationHours) || 1,
          p_stylist_id: payload.stylistId || 'any',
          p_stylist_name: payload.stylistName || 'Fark etmez',
          p_services: payload.services || [],
          p_total_price: payload.totalPrice || '',
          p_total_minutes: Number(payload.totalMinutes) || 60,
          p_client_name: payload.clientName,
          p_client_phone: payload.clientPhone,
          p_note: payload.note || '',
        },
      });
    }

    const list = readLocalBookings();
    const record = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: payload.date,
      startHour: Number(payload.startHour),
      durationHours: Number(payload.durationHours) || 1,
      stylistId: payload.stylistId || 'any',
      stylistName: payload.stylistName || 'Fark etmez',
      services: payload.services || [],
      totalPrice: payload.totalPrice || '',
      totalMinutes: Number(payload.totalMinutes) || 60,
      clientName: payload.clientName,
      clientPhone: payload.clientPhone,
      note: payload.note || '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    list.unshift(record);
    writeLocalBookings(list);
    return { id: record.id, status: 'pending' };
  }

  // --------------------------------------------------------------------------
  // Owner Admin API (Authenticated Only)
  // --------------------------------------------------------------------------
  async function adminLogin(email, password) {
    if (isSupabaseMode()) {
      const data = await sbFetch('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: { email, password },
      });
      const session = {
        mode: 'supabase',
        accessToken: data.access_token,
        refreshToken: data.refresh_token || '',
        expiresAt: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000,
        email: (data.user && data.user.email) || email,
      };
      setSession(session);
      return session;
    }

    // shortcut: local demo preview login only; real auth enforced by Supabase Auth + RLS in production
    if (!String(email || '').trim() || !String(password || '').trim()) {
      throw new Error('E-posta ve şifre girin.');
    }
    const session = { mode: 'demo', email: String(email).trim() };
    setSession(session);
    return session;
  }

  async function adminLogout() {
    const current = getSession();
    setSession(null);
    if (isSupabaseMode() && current && current.accessToken) {
      try {
        await sbFetch('/auth/v1/logout', {
          method: 'POST',
          token: current.accessToken,
          keepalive: true,
        });
      } catch (_) {
        // local session already cleared even if token was already expired
      }
    }
  }

  async function adminListAppointments() {
    const session = getSession();
    if (!session) {
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }

    if (isSupabaseMode()) {
      const rows = await authedSbFetch(
        '/rest/v1/appointments?select=*&order=appointment_date.asc,start_hour.asc'
      );
      return (rows || []).map(mapDbRowToAppointment);
    }

    return readLocalBookings().sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return Number(a.startHour) - Number(b.startHour);
    });
  }

  async function adminUpdateAppointment(id, patch) {
    const session = getSession();
    if (!session) {
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }

    if (isSupabaseMode()) {
      const dbPatch = {};
      if (patch.date !== undefined) dbPatch.appointment_date = patch.date;
      if (patch.startHour !== undefined) dbPatch.start_hour = Number(patch.startHour);
      if (patch.durationHours !== undefined) dbPatch.duration_hours = Number(patch.durationHours);
      if (patch.stylistId !== undefined) dbPatch.stylist_id = patch.stylistId;
      if (patch.stylistName !== undefined) dbPatch.stylist_name = patch.stylistName;
      if (patch.clientName !== undefined) dbPatch.client_name = patch.clientName;
      if (patch.clientPhone !== undefined) dbPatch.client_phone = patch.clientPhone;
      if (patch.note !== undefined) dbPatch.note = patch.note;
      if (patch.status !== undefined) dbPatch.status = patch.status;

      const rows = await authedSbFetch(`/rest/v1/appointments?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: dbPatch,
      });
      return rows && rows[0] ? mapDbRowToAppointment(rows[0]) : null;
    }

    const list = readLocalBookings();
    const idx = list.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('Randevu bulunamadı.');
    list[idx] = { ...list[idx], ...patch };
    writeLocalBookings(list);
    return list[idx];
  }

  async function adminCreateAppointment(payload) {
    const session = getSession();
    if (!session) {
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }

    if (isSupabaseMode()) {
      const rows = await authedSbFetch('/rest/v1/appointments', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          appointment_date: payload.date,
          start_hour: Number(payload.startHour),
          duration_hours: Number(payload.durationHours) || 1,
          stylist_id: payload.stylistId || 'any',
          stylist_name: payload.stylistName || 'Fark etmez',
          services_json: payload.services || [],
          total_price: payload.totalPrice || '',
          total_minutes: Number(payload.totalMinutes) || (Number(payload.durationHours) || 1) * 60,
          client_name: payload.clientName,
          client_phone: payload.clientPhone,
          note: payload.note || '',
          status: payload.status || 'approved',
        },
      });
      return rows && rows[0] ? mapDbRowToAppointment(rows[0]) : null;
    }

    const list = readLocalBookings();
    const record = {
      id: `adm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: payload.date,
      startHour: Number(payload.startHour),
      durationHours: Number(payload.durationHours) || 1,
      stylistId: payload.stylistId || 'any',
      stylistName: payload.stylistName || 'Fark etmez',
      services: payload.services || [],
      totalPrice: payload.totalPrice || '',
      totalMinutes: Number(payload.totalMinutes) || (Number(payload.durationHours) || 1) * 60,
      clientName: payload.clientName,
      clientPhone: payload.clientPhone,
      note: payload.note || '',
      status: payload.status || 'approved',
      createdAt: new Date().toISOString(),
    };
    list.unshift(record);
    writeLocalBookings(list);
    return record;
  }

  async function adminDeleteAppointment(id) {
    const session = getSession();
    if (!session) {
      const err = new Error('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
      err.status = 401;
      err.isAuthExpired = true;
      throw err;
    }

    if (isSupabaseMode()) {
      await authedSbFetch(`/rest/v1/appointments?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return true;
    }

    const list = readLocalBookings().filter((b) => b.id !== id);
    writeLocalBookings(list);
    return true;
  }

  root.SalonStore = {
    isSupabaseMode,
    getSession,
    getBusySlots,
    createAppointmentRequest,
    adminLogin,
    adminLogout,
    adminListAppointments,
    adminUpdateAppointment,
    adminCreateAppointment,
    adminDeleteAppointment,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
