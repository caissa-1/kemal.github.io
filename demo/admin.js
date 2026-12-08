(function () {
  const cfg = window.SALON_CONFIG;
  const booking = window.SalonBooking;
  const store = window.SalonStore;
  if (!cfg || !booking || !store) return;

  const settings = cfg.bookingSettings || { startHour: 10, endHour: 19, slotMode: 'stylist' };
  const closingHour = settings.endHour + 1;
  const team = Array.isArray(cfg.team) ? cfg.team : [];
  const teamIds = team.map((m) => m.id);

  const $ = (id) => document.getElementById(id);

  const state = {
    activeFilter: 'pending',
    appointments: [],
  };

  const STATUS_LABELS = {
    pending: 'Onay Bekliyor',
    approved: 'Onaylandı',
    cancelled: 'İptal Edildi',
  };

  $('auth-brand-title').textContent = `${cfg.brand.name} ${cfg.brand.district}`;
  $('dash-brand-name').textContent = `${cfg.brand.name} · Yönetim`;

  const isLive = store.isSupabaseMode();
  const modeBanner = $('auth-mode-banner');
  const modePill = $('dash-mode-pill');

  if (!isLive) {
    modeBanner.hidden = false;
    modeBanner.textContent =
      'Yerel Demo Modu aktif: Test etmek için herhangi bir e-posta ve şifre yazarak giriş yapabilirsiniz. Canlı yayında salon.config.js içine Supabase bilgilerini girince yalnızca gerçek işletme sahibi hesabıyla açılır.';
    modePill.textContent = 'Yerel Demo Modu';
  } else {
    modePill.textContent = 'Supabase Canlı';
    modePill.classList.add('is-live');
  }

  // Populate Edit Modal Selects (with dynamic duration cap preventing invalid end hours like 28:00)
  const hourSelect = $('edit-hour');
  const durSelect = $('edit-duration');

  for (let h = settings.startHour; h <= settings.endHour; h++) {
    const opt = document.createElement('option');
    opt.value = String(h);
    opt.textContent = booking.formatHour(h);
    hourSelect.appendChild(opt);
  }

  function populateDurationOptions(selectedStartHour, preferredDuration) {
    const startH = Number(selectedStartHour) || settings.startHour;
    const maxDur = Math.max(1, closingHour - startH);
    const chosen = Math.min(maxDur, Math.max(1, Number(preferredDuration) || 1));

    durSelect.innerHTML = '';
    for (let d = 1; d <= maxDur; d++) {
      const opt = document.createElement('option');
      opt.value = String(d);
      const endLabel = booking.formatHour(startH + d);
      opt.textContent =
        startH === settings.startHour && d === maxDur
          ? `${d} saat (Tüm Gün · ${endLabel})`
          : `${d} saat (${endLabel} bitiş)`;
      durSelect.appendChild(opt);
    }
    durSelect.value = String(chosen);
  }

  hourSelect.addEventListener('change', () => {
    populateDurationOptions(hourSelect.value, durSelect.value);
  });
  populateDurationOptions(settings.startHour, 1);

  const stylistSelect = $('edit-stylist');
  [
    { id: 'any', name: 'Fark etmez' },
    { id: 'all', name: 'Tüm Salon (Günü/Saati Kapat)' },
    ...team.map((m) => ({ id: m.id, name: m.name })),
  ].forEach((item) => {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.name;
    stylistSelect.appendChild(opt);
  });

  function resolveStylistName(stylistId) {
    if (stylistId === 'all') return 'Tüm Salon';
    const found = team.find((m) => m.id === stylistId);
    return found ? found.name : 'Fark etmez';
  }

  function showView(authenticated) {
    $('auth-view').hidden = authenticated;
    $('dashboard-view').hidden = !authenticated;
  }

  function handleActionError(err, errorEl, fallbackMsg) {
    if (err && (err.isAuthExpired || err.status === 401)) {
      closeEditModal();
      showView(false);
      $('login-error').textContent = 'Oturum süreniz doldu, lütfen tekrar giriş yapın.';
      $('login-error').hidden = false;
      return;
    }
    errorEl.textContent = (err && err.message) || fallbackMsg;
    errorEl.hidden = false;
  }

  async function loadAppointments() {
    $('dash-error').hidden = true;
    try {
      state.appointments = await store.adminListAppointments();
      renderTabs();
      renderList();
    } catch (err) {
      handleActionError(err, $('dash-error'), 'Randevular yüklenemedi.');
    }
  }

  function renderTabs() {
    const counts = {
      pending: state.appointments.filter((a) => a.status === 'pending').length,
      approved: state.appointments.filter((a) => a.status === 'approved').length,
      cancelled: state.appointments.filter((a) => a.status === 'cancelled').length,
      all: state.appointments.length,
    };

    const tabs = [
      { id: 'pending', label: `Onay Bekleyenler (${counts.pending})` },
      { id: 'approved', label: `Onaylananlar (${counts.approved})` },
      { id: 'cancelled', label: `İptal Edilenler (${counts.cancelled})` },
      { id: 'all', label: `Tümü (${counts.all})` },
    ];

    const container = $('status-tabs');
    container.innerHTML = '';
    tabs.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-pill';
      btn.role = 'tab';
      btn.setAttribute('aria-selected', state.activeFilter === t.id ? 'true' : 'false');
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        state.activeFilter = t.id;
        renderTabs();
        renderList();
      });
      container.appendChild(btn);
    });
  }

  function renderList() {
    const listEl = $('appt-list');
    listEl.innerHTML = '';

    const items =
      state.activeFilter === 'all'
        ? state.appointments
        : state.appointments.filter((a) => a.status === state.activeFilter);

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'appt-empty';
      empty.textContent = 'Bu sekmede görüntülenecek randevu bulunmuyor.';
      listEl.appendChild(empty);
      return;
    }

    items.forEach((appt) => {
      const card = document.createElement('article');
      card.className = 'appt-card';

      const info = document.createElement('div');

      const top = document.createElement('div');
      top.className = 'appt-top';

      const badge = document.createElement('span');
      badge.className = `status-badge status-${appt.status}`;
      badge.textContent = STATUS_LABELS[appt.status] || appt.status;

      const dt = document.createElement('span');
      dt.className = 'appt-datetime';
      dt.textContent = `${booking.formatDateTr(appt.date)} · ${booking.formatTimeRange(
        appt.startHour,
        appt.durationHours
      )} (${appt.durationHours} saat)`;

      top.append(badge, dt);

      const client = document.createElement('div');
      client.className = 'appt-client';
      client.textContent = appt.clientName;
      if (appt.clientPhone) {
        const phoneLink = document.createElement('a');
        phoneLink.href = `tel:${appt.clientPhone.replace(/\s+/g, '')}`;
        phoneLink.textContent = appt.clientPhone;
        client.appendChild(phoneLink);
      }

      const svcNames =
        Array.isArray(appt.services) && appt.services.length
          ? appt.services.map((s) => s.name).join(', ')
          : 'Genel Randevu';

      const meta = document.createElement('div');
      meta.className = 'appt-meta';
      meta.textContent = `${svcNames}${appt.totalPrice ? ` (${appt.totalPrice})` : ''} · Uzman: ${
        appt.stylistName || resolveStylistName(appt.stylistId)
      }`;

      info.append(top, client, meta);

      if (appt.note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'appt-note';
        noteEl.textContent = `Not: ${appt.note}`;
        info.appendChild(noteEl);
      }

      const actions = document.createElement('div');
      actions.className = 'appt-actions';

      const waUrl = booking.buildClientWhatsAppUrl(appt, `${cfg.brand.name} ${cfg.brand.district}`);
      if (waUrl) {
        const waLink = document.createElement('a');
        waLink.className = 'act-btn act-wa';
        waLink.href = waUrl;
        waLink.target = '_blank';
        waLink.rel = 'noopener noreferrer';
        waLink.textContent =
          appt.status === 'approved'
            ? 'Onay Bildir (WA) ↗'
            : appt.status === 'cancelled'
            ? 'İptal Bildir (WA) ↗'
            : 'WhatsApp Teyit ↗';
        actions.appendChild(waLink);
      }

      if (appt.status !== 'approved') {
        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'act-btn act-approve';
        approveBtn.textContent = 'Onayla';
        approveBtn.addEventListener('click', () => handleApprove(appt));
        actions.appendChild(approveBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'act-btn';
      editBtn.textContent = 'Düzenle';
      editBtn.addEventListener('click', () => openEditModal(appt));
      actions.appendChild(editBtn);

      if (appt.status !== 'cancelled') {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'act-btn act-cancel';
        cancelBtn.textContent = 'İptal Et';
        cancelBtn.addEventListener('click', () => handleCancel(appt));
        actions.appendChild(cancelBtn);
      } else {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'act-btn';
        delBtn.textContent = 'Sil';
        delBtn.addEventListener('click', () => handleDelete(appt));
        actions.appendChild(delBtn);
      }

      card.append(info, actions);
      listEl.appendChild(card);
    });
  }

  async function handleApprove(appt) {
    $('dash-error').hidden = true;
    const conflict = booking.hasBookingConflict(appt, state.appointments, teamIds, settings.slotMode || 'stylist');
    if (conflict) {
      $('dash-error').textContent =
        'Bu tarih ve saatte seçili uzman için başka bir onaylı randevu görünüyor. Önce "Düzenle" ile saati veya uzmanı değiştirin.';
      $('dash-error').hidden = false;
      return;
    }

    try {
      await store.adminUpdateAppointment(appt.id, { status: 'approved' });
      await loadAppointments();
    } catch (err) {
      handleActionError(err, $('dash-error'), 'Onaylanamadı.');
    }
  }

  async function handleCancel(appt) {
    $('dash-error').hidden = true;
    try {
      await store.adminUpdateAppointment(appt.id, { status: 'cancelled' });
      await loadAppointments();
    } catch (err) {
      handleActionError(err, $('dash-error'), 'İptal edilemedi.');
    }
  }

  async function handleDelete(appt) {
    $('dash-error').hidden = true;
    try {
      await store.adminDeleteAppointment(appt.id);
      await loadAppointments();
    } catch (err) {
      handleActionError(err, $('dash-error'), 'Silinemedi.');
    }
  }

  // Edit / Manual Create Modal
  const editModal = $('edit-modal');
  const editForm = $('edit-form');
  const editError = $('edit-error');

  function openEditModal(appt) {
    editError.hidden = true;
    const isNew = !appt;
    const startH = isNew ? settings.startHour : appt.startHour;
    const durH = isNew ? 1 : appt.durationHours;

    $('edit-modal-title').textContent = isNew ? 'Yeni Manuel Randevu' : 'Randevuyu Düzenle';
    $('edit-id').value = isNew ? '' : appt.id;
    $('edit-date').value = isNew ? booking.toIsoDate(new Date()) : appt.date;
    $('edit-hour').value = String(startH);
    populateDurationOptions(startH, durH);
    $('edit-stylist').value = isNew ? 'any' : appt.stylistId || 'any';
    $('edit-client-name').value = isNew ? '' : appt.clientName || '';
    $('edit-client-phone').value = isNew ? '' : appt.clientPhone || '';
    $('edit-status').value = isNew ? 'approved' : appt.status || 'pending';
    $('edit-note').value = isNew ? '' : appt.note || '';
    editModal.hidden = false;
  }

  function closeEditModal() {
    editModal.hidden = true;
  }

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    editError.hidden = true;

    const id = $('edit-id').value;
    const payload = {
      id: id || 'new-temp',
      date: $('edit-date').value,
      startHour: Number($('edit-hour').value),
      durationHours: Number($('edit-duration').value),
      stylistId: $('edit-stylist').value,
      stylistName: resolveStylistName($('edit-stylist').value),
      clientName: $('edit-client-name').value.trim(),
      clientPhone: $('edit-client-phone').value.trim(),
      status: $('edit-status').value,
      note: $('edit-note').value.trim(),
    };

    const check = booking.validateBookingForm({
      fullName: payload.clientName,
      phone: payload.clientPhone,
      date: payload.date,
      startHour: payload.startHour,
      durationHours: payload.durationHours,
      minHour: settings.startHour,
      maxHour: settings.endHour,
    });
    if (!check.ok) {
      editError.textContent = check.error;
      editError.hidden = false;
      return;
    }

    if (
      payload.status === 'approved' &&
      booking.hasBookingConflict(payload, state.appointments, teamIds, settings.slotMode || 'stylist')
    ) {
      editError.textContent = 'Seçilen tarih ve saatte onaylı başka bir randevuyla çakışma var.';
      editError.hidden = false;
      return;
    }

    try {
      if (id) {
        await store.adminUpdateAppointment(id, payload);
      } else {
        await store.adminCreateAppointment(payload);
      }
      closeEditModal();
      await loadAppointments();
    } catch (err) {
      handleActionError(err, editError, 'Kaydedilemedi.');
    }
  });

  $('new-manual-btn').addEventListener('click', () => openEditModal(null));
  $('edit-close-btn').addEventListener('click', closeEditModal);
  $('edit-cancel-btn').addEventListener('click', closeEditModal);
  editModal.addEventListener('click', (e) => {
    if (e.target === editModal) closeEditModal();
  });

  // Auth Listeners
  $('admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('login-error').hidden = true;
    const btn = $('login-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Giriş yapılıyor...';

    try {
      await store.adminLogin($('admin-email').value, $('admin-password').value);
      showView(true);
      await loadAppointments();
    } catch (err) {
      $('login-error').textContent = (err && err.message) || 'Giriş başarısız.';
      $('login-error').hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Giriş Yap';
    }
  });

  $('logout-btn').addEventListener('click', async () => {
    await store.adminLogout();
    showView(false);
  });

  $('refresh-btn').addEventListener('click', loadAppointments);

  // Boot
  if (store.getSession()) {
    showView(true);
    loadAppointments();
  } else {
    showView(false);
  }
})();
