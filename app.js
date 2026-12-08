(function () {
  const cfg = window.SALON_CONFIG;
  const booking = window.SalonBooking;
  const store = window.SalonStore;
  if (!cfg || !booking || !store) return;

  const settings = cfg.bookingSettings || { startHour: 10, endHour: 19, maxDaysAhead: 30, slotMode: 'stylist' };
  const maxDailyHours = settings.endHour - settings.startHour + 1;
  const allServices = Array.isArray(cfg.services) ? cfg.services : [];
  const team = Array.isArray(cfg.team) ? cfg.team : [];
  const teamIds = team.map((m) => m.id);

  const state = {
    activeCategory: 'tumu',
    selectedServiceIds: [],
    expandedServiceIds: new Set(),
    selectedStylistId: null,
    lightboxIndex: 0,
    // Modal booking state
    modalOpen: false,
    modalStep: 1,
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    selectedDate: null,
    selectedStartHour: null,
    approvedBookings: [],
    loadingSlots: false,
    slotsLoadError: '',
  };

  const $ = (id) => document.getElementById(id);

  // 1) Static Brand & Contact Hydration
  const locationLabel = cfg.brand.locationLabel || `${cfg.brand.district}, ${cfg.brand.city}`;
  document.title = `${cfg.brand.name} ${cfg.brand.district} — ${cfg.brand.tagline}`;
  $('topbar-loc').textContent = locationLabel;
  $('topbar-phone').textContent = cfg.contact.phoneDisplay;
  $('topbar-phone').href = `tel:${cfg.contact.phoneTel}`;

  $('brand-name').textContent = cfg.brand.name;
  $('brand-district').textContent = cfg.brand.district;

  $('card-brand-name').textContent = cfg.brand.name;
  $('card-brand-district').textContent = cfg.brand.district;

  $('loc-addr-1').textContent = cfg.contact.addressLine1;
  $('loc-addr-2').textContent = cfg.contact.addressLine2;
  $('loc-maps-link').href = cfg.contact.mapsUrl;

  $('side-address').textContent = `${cfg.contact.addressLine1}, ${cfg.contact.addressLine2}`;
  $('side-phone-link').href = `tel:${cfg.contact.phoneTel}`;
  $('side-phone-text').textContent = cfg.contact.phoneDisplay;
  $('side-ig-link').href = cfg.contact.instagramUrl;
  $('side-ig-text').textContent = `${cfg.contact.instagramHandle} ↗`;
  $('side-maps-link').href = cfg.contact.mapsUrl;

  $('footer-copy').textContent = cfg.brand.footerCopy || `© ${new Date().getFullYear()} ${cfg.brand.name}`;
  $('footer-loc').textContent = locationLabel;

  // 2) Live Open/Closed Status
  const status = booking.getOpenStatus(cfg.schedule, new Date());
  ['main-open-status', 'card-open-status', 'hours-open-status'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.classList.toggle('is-closed', !status.isOpen);
    const txt = el.querySelector('.status-text');
    if (txt) {
      txt.textContent =
        id === 'hours-open-status' ? (status.isOpen ? 'Şu an açık' : status.label) : status.label;
    }
  });

  // 3) Compact 3-Frame Gallery Strip + Lightbox
  const gallery = Array.isArray(cfg.gallery) ? cfg.gallery : [];
  const galleryStrip = $('gallery-strip');
  const lightbox = $('lightbox');
  const lightboxImg = $('lightbox-img');
  const lightboxCaption = $('lightbox-caption');

  function openLightbox(index) {
    if (!gallery.length || !lightbox) return;
    state.lightboxIndex = (index + gallery.length) % gallery.length;
    const item = gallery[state.lightboxIndex];
    lightboxImg.src = item.src;
    lightboxImg.alt = item.alt || item.caption || '';
    lightboxCaption.textContent = `${state.lightboxIndex + 1} / ${gallery.length} — ${item.caption || ''}`;
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    lightboxImg.removeAttribute('src');
    if (!state.modalOpen) document.body.style.overflow = '';
  }

  if (galleryStrip && gallery.length) {
    galleryStrip.innerHTML = '';
    const previewCount = Math.min(3, gallery.length);
    const remaining = gallery.length - previewCount;

    for (let i = 0; i < previewCount; i++) {
      const photo = gallery[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-tile';
      btn.setAttribute('aria-label', `${photo.caption || 'Fotoğrafı büyüt'}`);

      const img = document.createElement('img');
      img.src = photo.src;
      img.alt = photo.alt || '';
      if (i > 0) img.loading = 'lazy';
      btn.appendChild(img);

      if (i === previewCount - 1 && remaining > 0) {
        const badge = document.createElement('span');
        badge.className = 'gallery-more-badge';
        badge.textContent = `+${remaining} fotoğraf`;
        btn.appendChild(badge);
      }

      btn.addEventListener('click', () => openLightbox(i));
      galleryStrip.appendChild(btn);
    }
  }

  if (lightbox) {
    $('lightbox-close').addEventListener('click', closeLightbox);
    $('lightbox-prev').addEventListener('click', () => openLightbox(state.lightboxIndex - 1));
    $('lightbox-next').addEventListener('click', () => openLightbox(state.lightboxIndex + 1));
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }

  // 4) Services Selection (preserving Detay expand state across re-renders)
  const filtersEl = $('category-filters');
  const servicesEl = $('service-items');

  function getSelectedServices() {
    return state.selectedServiceIds
      .map((id) => allServices.find((s) => s.id === id))
      .filter(Boolean);
  }

  function getSelectedStylist() {
    return team.find((m) => m.id === state.selectedStylistId) || null;
  }

  function toggleService(serviceId) {
    const idx = state.selectedServiceIds.indexOf(serviceId);
    if (idx >= 0) {
      state.selectedServiceIds.splice(idx, 1);
    } else {
      state.selectedServiceIds.push(serviceId);
    }
    renderServices();
    renderSidebarSummary();
  }

  function renderCategoryFilters() {
    if (!filtersEl || !Array.isArray(cfg.categories)) return;
    filtersEl.innerHTML = '';
    cfg.categories.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-pill';
      btn.role = 'tab';
      btn.setAttribute('aria-selected', state.activeCategory === cat.id ? 'true' : 'false');
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        state.activeCategory = cat.id;
        renderCategoryFilters();
        renderServices();
      });
      filtersEl.appendChild(btn);
    });
  }

  function renderServices() {
    if (!servicesEl) return;
    servicesEl.innerHTML = '';
    const filtered =
      state.activeCategory === 'tumu'
        ? allServices
        : allServices.filter((s) => s.category === state.activeCategory);

    filtered.forEach((svc) => {
      const isSelected = state.selectedServiceIds.includes(svc.id);
      const isExpanded = state.expandedServiceIds.has(svc.id);
      const row = document.createElement('article');
      row.className = `service-row${isSelected ? ' is-selected' : ''}`;

      const left = document.createElement('div');
      const title = document.createElement('h3');
      title.className = 'service-title';
      title.textContent = svc.name;

      const meta = document.createElement('div');
      meta.className = 'service-meta';
      meta.textContent = booking.formatDuration(svc.durationMin);

      const desc = document.createElement('p');
      desc.className = 'service-desc';
      desc.textContent = isExpanded && svc.fullDesc ? `${svc.shortDesc} ${svc.fullDesc}` : svc.shortDesc;

      left.append(title, meta, desc);

      if (svc.fullDesc) {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'service-detail-toggle';
        toggleBtn.textContent = isExpanded ? 'Daha az' : 'Detay';
        toggleBtn.addEventListener('click', () => {
          if (state.expandedServiceIds.has(svc.id)) {
            state.expandedServiceIds.delete(svc.id);
          } else {
            state.expandedServiceIds.add(svc.id);
          }
          renderServices();
        });
        left.appendChild(toggleBtn);
      }

      const right = document.createElement('div');
      right.className = 'service-right';

      const price = document.createElement('span');
      price.className = 'service-price';
      price.textContent = svc.price;

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'add-btn';
      addBtn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      addBtn.setAttribute(
        'aria-label',
        isSelected ? `${svc.name} işlemini çıkar` : `${svc.name} işlemini ekle`
      );
      addBtn.textContent = isSelected ? '✓' : '+';
      addBtn.addEventListener('click', () => toggleService(svc.id));

      right.append(price, addBtn);
      row.append(left, right);
      servicesEl.appendChild(row);
    });
  }

  // 5) Team / Stylist Picker
  const teamGrid = $('team-grid');

  function renderTeam() {
    if (!teamGrid) return;
    teamGrid.innerHTML = '';
    team.forEach((member) => {
      const isSelected = state.selectedStylistId === member.id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'stylist-card';
      card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

      const top = document.createElement('div');
      top.className = 'stylist-top';

      const mono = document.createElement('span');
      mono.className = 'monogram';
      mono.textContent = member.initials;

      const badge = document.createElement('span');
      badge.className = 'stylist-badge';
      badge.textContent = isSelected ? 'Seçildi ✓' : 'Seç';

      top.append(mono, badge);

      const name = document.createElement('span');
      name.className = 'stylist-name';
      name.textContent = member.name;

      const role = document.createElement('span');
      role.className = 'stylist-role';
      role.textContent = member.role;

      const spec = document.createElement('span');
      spec.className = 'stylist-spec';
      spec.textContent = member.specialty;

      card.append(top, name, role, spec);
      card.addEventListener('click', () => {
        setSelectedStylist(isSelected ? null : member.id);
      });

      teamGrid.appendChild(card);
    });
  }

  // 6) Hours Table
  const hoursTable = $('hours-table');
  const todayDayIdx = new Date().getDay();
  if (hoursTable && Array.isArray(cfg.hoursDisplay)) {
    hoursTable.innerHTML = '';
    cfg.hoursDisplay.forEach((row) => {
      const isToday = Array.isArray(row.dayIndexes) && row.dayIndexes.includes(todayDayIdx);
      const wrap = document.createElement('div');
      wrap.className = `hours-row${isToday ? ' is-today' : ''}${row.closed ? ' is-closed-day' : ''}`;

      const dt = document.createElement('dt');
      dt.textContent = row.days;
      const dd = document.createElement('dd');
      dd.textContent = row.time;

      wrap.append(dt, dd);
      hoursTable.appendChild(wrap);
    });
  }

  // 7) Sidebar Summary, Stylist Dropdowns & Mobile Bottom Bar
  const selectionBox = $('selection-box');
  const sidebarStylistSelect = $('sidebar-stylist-select');
  const modalStylistSelect = $('modal-stylist-select');
  const mobileBarTitle = $('mobile-bar-title');
  const mobileBarSub = $('mobile-bar-sub');

  function populateStylistSelect(selectEl) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    const anyOpt = document.createElement('option');
    anyOpt.value = '';
    anyOpt.textContent = 'Fark etmez';
    selectEl.appendChild(anyOpt);

    team.forEach((member) => {
      const opt = document.createElement('option');
      opt.value = member.id;
      opt.textContent = member.name;
      selectEl.appendChild(opt);
    });
  }

  function setSelectedStylist(stylistId) {
    state.selectedStylistId = stylistId || null;
    renderTeam();
    renderSidebarSummary();
    if (state.modalOpen && state.modalStep === 1) {
      state.selectedStartHour = null;
      // Clear selectedDate if the previously chosen date is now full/unavailable for the new stylist
      if (state.selectedDate) {
        const info = booking.getDayStatus(state.selectedDate, getSlotOptions(new Date()));
        if (info.status !== 'available') {
          state.selectedDate = null;
        }
      }
      renderStep1Context();
      renderCalendar();
      renderSlots();
    }
  }

  populateStylistSelect(sidebarStylistSelect);
  populateStylistSelect(modalStylistSelect);

  if (sidebarStylistSelect) {
    sidebarStylistSelect.addEventListener('change', (e) => {
      setSelectedStylist(e.target.value);
    });
  }

  if (modalStylistSelect) {
    modalStylistSelect.addEventListener('change', (e) => {
      setSelectedStylist(e.target.value);
    });
  }

  function renderSidebarSummary() {
    const selected = getSelectedServices();
    const summary = booking.summarizeSelection(selected);
    const stylist = getSelectedStylist();

    if (selectionBox) {
      selectionBox.innerHTML = '';
      if (!selected.length) {
        const empty = document.createElement('p');
        empty.className = 'selection-empty';
        empty.textContent = 'Soldaki listeden işlem seçebilir veya doğrudan randevu oluşturabilirsiniz.';
        selectionBox.appendChild(empty);
      } else {
        const ul = document.createElement('ul');
        ul.className = 'selected-list';
        selected.forEach((svc) => {
          const li = document.createElement('li');
          li.className = 'selected-item';

          const name = document.createElement('span');
          name.className = 'selected-item-name';
          name.textContent = svc.name;

          const right = document.createElement('span');
          right.className = 'selected-item-right';

          const price = document.createElement('span');
          price.textContent = svc.price;

          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'remove-item-btn';
          removeBtn.textContent = '×';
          removeBtn.setAttribute('aria-label', `${svc.name} işlemini kaldır`);
          removeBtn.addEventListener('click', () => toggleService(svc.id));

          right.append(price, removeBtn);
          li.append(name, right);
          ul.appendChild(li);
        });

        const totalRow = document.createElement('div');
        totalRow.className = 'selection-total';
        const leftTxt = document.createElement('span');
        leftTxt.textContent = `Toplam · ${summary.formattedDuration}`;
        const rightTxt = document.createElement('strong');
        rightTxt.textContent = summary.formattedTotal;
        totalRow.append(leftTxt, rightTxt);

        selectionBox.append(ul, totalRow);
      }
    }

    if (sidebarStylistSelect) {
      sidebarStylistSelect.value = state.selectedStylistId || '';
    }
    if (modalStylistSelect) {
      modalStylistSelect.value = state.selectedStylistId || '';
    }

    if (mobileBarTitle && mobileBarSub) {
      if (summary.count) {
        mobileBarTitle.textContent = `${summary.count} işlem · ${summary.formattedTotal}`;
        mobileBarSub.textContent = stylist
          ? `${summary.formattedDuration} · ${stylist.name}`
          : `Tahmini süre: ${summary.formattedDuration}`;
      } else {
        mobileBarTitle.textContent = `${cfg.brand.name} ${cfg.brand.district}`;
        mobileBarSub.textContent = status.label;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8) 1-MONTH CALENDAR & TWO-STEP BOOKING MODAL
  // --------------------------------------------------------------------------
  const modal = $('booking-modal');
  const step1El = $('booking-step-1');
  const step2El = $('booking-step-2');
  const step3El = $('booking-step-3');
  const modalStepKicker = $('modal-step-kicker');
  const modalTitle = $('modal-title');
  const modalNotice = $('modal-notice');
  const modalNoticeText = $('modal-notice-text');
  const modalRetryBtn = $('modal-retry-btn');
  const calendarCard = $('calendar-card');
  const calMonthLabel = $('cal-month-label');
  const calGrid = $('cal-grid');
  const calPrevBtn = $('cal-prev-btn');
  const calNextBtn = $('cal-next-btn');
  const slotsGrid = $('slots-grid');
  const slotsPlaceholder = $('slots-placeholder');
  const slotsDateLabel = $('slots-date-label');
  const slotsRangePill = $('slots-range-pill');
  const confirmDatetimeBtn = $('confirm-datetime-btn');
  const bookingFormError = $('booking-form-error');

  function getSlotOptions(now) {
    const summary = booking.summarizeSelection(getSelectedServices());
    return {
      startHour: settings.startHour,
      endHour: settings.endHour,
      maxDaysAhead: settings.maxDaysAhead,
      slotMode: settings.slotMode || 'stylist',
      neededHours: summary.requiredHours,
      stylistId: state.selectedStylistId,
      teamIds,
      approvedBookings: state.approvedBookings,
      schedule: cfg.schedule,
      now: now || new Date(),
    };
  }

  function isDurationTooLong() {
    const summary = booking.summarizeSelection(getSelectedServices());
    return summary.requiredHours > maxDailyHours;
  }

  function renderModalNotice() {
    if (isDurationTooLong()) {
      modalNotice.hidden = false;
      modalNotice.classList.add('is-error');
      modalNoticeText.textContent = `Seçilen işlemlerin toplam süresi tek güne (${maxDailyHours} saat) sığmıyor. Lütfen işlemleri bölerek ayrı randevular oluşturun.`;
      modalRetryBtn.hidden = true;
      calendarCard.classList.add('is-loading');
      return;
    }

    if (state.loadingSlots) {
      modalNotice.hidden = false;
      modalNotice.classList.remove('is-error');
      modalNoticeText.textContent = 'Müsaitlik bilgileri kontrol ediliyor...';
      modalRetryBtn.hidden = true;
      calendarCard.classList.add('is-loading');
      return;
    }

    if (state.slotsLoadError) {
      modalNotice.hidden = false;
      modalNotice.classList.add('is-error');
      modalNoticeText.textContent = state.slotsLoadError;
      modalRetryBtn.hidden = false;
      calendarCard.classList.add('is-loading');
      return;
    }

    modalNotice.hidden = true;
    modalNotice.classList.remove('is-error');
    modalRetryBtn.hidden = true;
    calendarCard.classList.remove('is-loading');
  }

  function setModalStep(step) {
    state.modalStep = step;
    step1El.hidden = step !== 1;
    step2El.hidden = step !== 2;
    step3El.hidden = step !== 3;

    if (step === 1) {
      modalStepKicker.textContent = 'Adım 1 / 2 · Tarih ve Saat';
      modalTitle.textContent = 'Uygun gün ve saati seçin';
    } else if (step === 2) {
      modalStepKicker.textContent = 'Adım 2 / 2 · Bilgileriniz';
      modalTitle.textContent = 'Randevu bilgilerini tamamlayın';
      populateStep2Summary();
    } else {
      modalStepKicker.textContent = 'Onay Bekliyor';
      modalTitle.textContent = 'Talebiniz oluşturuldu';
    }
  }

  async function loadModalAvailability() {
    const now = new Date();
    const fromDate = booking.toIsoDate(now);
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + settings.maxDaysAhead);
    const toDate = booking.toIsoDate(endDate);

    state.loadingSlots = true;
    state.slotsLoadError = '';
    renderModalNotice();
    renderCalendar();
    renderSlots();

    try {
      state.approvedBookings = await store.getBusySlots(fromDate, toDate);
      state.slotsLoadError = '';
    } catch (_) {
      state.approvedBookings = [];
      state.slotsLoadError = 'Müsaitlik bilgisi yüklenemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.';
    } finally {
      state.loadingSlots = false;
      renderModalNotice();
      renderCalendar();
      renderSlots();
    }
  }

  async function openBookingModal() {
    const now = new Date();
    state.modalOpen = true;
    state.calYear = now.getFullYear();
    state.calMonth = now.getMonth();
    state.selectedDate = null;
    state.selectedStartHour = null;
    state.slotsLoadError = '';
    bookingFormError.hidden = true;

    setModalStep(1);
    renderStep1Context();
    calMonthLabel.textContent = `${booking.MONTH_NAMES_TR[state.calMonth]} ${state.calYear}`;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    if (isDurationTooLong()) {
      state.loadingSlots = false;
      renderModalNotice();
      renderCalendar();
      renderSlots();
      return;
    }

    await loadModalAvailability();
  }

  function closeBookingModal() {
    state.modalOpen = false;
    modal.hidden = true;
    document.body.style.overflow = '';
  }

  function renderStep1Context() {
    const selected = getSelectedServices();
    const summary = booking.summarizeSelection(selected);
    const svcText = selected.length ? selected.map((s) => s.name).join(', ') : 'Genel Danışmanlık';

    const svcSummaryEl = $('step1-service-summary');
    if (svcSummaryEl) {
      svcSummaryEl.innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = svcText;
      svcSummaryEl.append(strong, ` · ${summary.requiredHours} saatlik aralık`);
    }
    if (modalStylistSelect) {
      modalStylistSelect.value = state.selectedStylistId || '';
    }
  }

  function renderCalendar() {
    const now = new Date();
    const minMonthIdx = now.getFullYear() * 12 + now.getMonth();
    const maxDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + settings.maxDaysAhead);
    const maxMonthIdx = maxDate.getFullYear() * 12 + maxDate.getMonth();
    const curMonthIdx = state.calYear * 12 + state.calMonth;

    calMonthLabel.textContent = `${booking.MONTH_NAMES_TR[state.calMonth]} ${state.calYear}`;
    const blocked = state.loadingSlots || Boolean(state.slotsLoadError) || isDurationTooLong();
    calPrevBtn.disabled = blocked || curMonthIdx <= minMonthIdx;
    calNextBtn.disabled = blocked || curMonthIdx >= maxMonthIdx;

    const firstDay = new Date(state.calYear, state.calMonth, 1);
    const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const opts = getSlotOptions(now);
    calGrid.innerHTML = '';

    for (let i = 0; i < startOffset; i++) {
      const blank = document.createElement('span');
      blank.className = 'cal-cell is-empty';
      calGrid.appendChild(blank);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(state.calYear, state.calMonth, day);
      const iso = booking.toIsoDate(dateObj);
      const info = blocked ? { status: 'past', bookedCount: 0 } : booking.getDayStatus(iso, opts);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-cell';
      btn.textContent = String(day);
      btn.dataset.date = iso;

      if (info.status === 'full') {
        btn.classList.add('is-full');
        btn.disabled = true;
        btn.title = 'Bu gün dolu';
        btn.setAttribute('aria-label', `${booking.formatDateTr(iso)} — Dolu`);
      } else if (info.status === 'closed') {
        btn.classList.add('is-closed');
        btn.disabled = true;
        btn.title = 'Kapalı';
        btn.setAttribute('aria-label', `${booking.formatDateTr(iso)} — Kapalı`);
      } else if (info.status === 'past' || info.status === 'out-of-range') {
        btn.classList.add('is-muted');
        btn.disabled = true;
        btn.setAttribute('aria-label', `${booking.formatDateTr(iso)} — Seçilemez`);
      } else {
        if (info.bookedCount > 0) btn.classList.add('has-partial');
        if (state.selectedDate === iso) btn.classList.add('is-selected');
        btn.setAttribute('aria-label', `${booking.formatDateTr(iso)} — Müsait`);
        btn.addEventListener('click', () => {
          state.selectedDate = iso;
          state.selectedStartHour = null;
          renderCalendar();
          renderSlots();
        });
      }

      calGrid.appendChild(btn);
    }
  }

  function renderSlots() {
    const summary = booking.summarizeSelection(getSelectedServices());
    const needed = summary.requiredHours;
    const blocked = state.loadingSlots || Boolean(state.slotsLoadError) || isDurationTooLong();

    if (blocked || !state.selectedDate) {
      slotsDateLabel.textContent = 'Saat Seçimi (10:00 – 19:00)';
      slotsRangePill.hidden = true;
      slotsPlaceholder.hidden = false;
      slotsPlaceholder.textContent = state.loadingSlots
        ? 'Müsait saatler yükleniyor...'
        : state.slotsLoadError || isDurationTooLong()
        ? 'Saat seçimi şu an kullanılamıyor.'
        : 'Saatleri görmek için yukarıdaki takvimden müsait bir gün seçin.';
      slotsGrid.hidden = true;
      confirmDatetimeBtn.disabled = true;
      return;
    }

    slotsPlaceholder.hidden = true;
    slotsGrid.hidden = false;
    slotsDateLabel.textContent = `${booking.formatDateTr(state.selectedDate)} · ${needed} saat`;

    const slots = booking.getDaySlots(state.selectedDate, getSlotOptions(new Date()));
    slotsGrid.innerHTML = '';

    slots.forEach((slot) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-btn';

      const inSelectedRange =
        state.selectedStartHour !== null &&
        slot.hour >= state.selectedStartHour &&
        slot.hour < state.selectedStartHour + needed;

      const timeSpan = document.createElement('span');
      timeSpan.textContent = slot.label;
      const sub = document.createElement('small');

      if (slot.status === 'booked') {
        btn.classList.add('is-booked');
        btn.disabled = true;
        sub.textContent = 'Dolu';
      } else if (slot.status === 'past') {
        btn.classList.add('is-past');
        btn.disabled = true;
        sub.textContent = 'Geçti';
      } else if (slot.status === 'insufficient') {
        btn.disabled = true;
        if (inSelectedRange) {
          btn.classList.add('is-selected');
          sub.textContent = 'Seçili';
        } else {
          btn.classList.add('is-insufficient');
          sub.textContent = `${needed} sa sığmaz`;
        }
      } else {
        if (inSelectedRange) {
          btn.classList.add('is-selected');
          sub.textContent = slot.hour === state.selectedStartHour ? 'Başlangıç' : 'Seçili';
        } else {
          sub.textContent = 'Müsait';
        }
        btn.addEventListener('click', () => {
          state.selectedStartHour = slot.hour;
          renderSlots();
        });
      }

      btn.append(timeSpan, sub);
      slotsGrid.appendChild(btn);
    });

    if (state.selectedStartHour !== null) {
      slotsRangePill.hidden = false;
      slotsRangePill.textContent = `${booking.formatTimeRange(state.selectedStartHour, needed)} (${needed} saat)`;
      confirmDatetimeBtn.disabled = false;
    } else {
      slotsRangePill.hidden = true;
      confirmDatetimeBtn.disabled = true;
    }
  }

  function populateStep2Summary() {
    const selected = getSelectedServices();
    const summary = booking.summarizeSelection(selected);
    const stylist = getSelectedStylist();

    const svcStr = selected.length
      ? `${selected.map((s) => s.name).join(', ')} (${summary.formattedTotal})`
      : 'Genel Danışmanlık';

    $('summary-services-val').textContent = svcStr;
    $('summary-stylist-val').textContent = stylist ? stylist.name : 'Fark etmez';
    $('summary-datetime-val').textContent = `${booking.formatDateTr(state.selectedDate)} · ${booking.formatTimeRange(
      state.selectedStartHour,
      summary.requiredHours
    )} (${summary.requiredHours} saat)`;
  }

  calPrevBtn.addEventListener('click', () => {
    if (state.calMonth === 0) {
      state.calMonth = 11;
      state.calYear -= 1;
    } else {
      state.calMonth -= 1;
    }
    renderCalendar();
  });

  calNextBtn.addEventListener('click', () => {
    if (state.calMonth === 11) {
      state.calMonth = 0;
      state.calYear += 1;
    } else {
      state.calMonth += 1;
    }
    renderCalendar();
  });

  modalRetryBtn.addEventListener('click', loadModalAvailability);

  confirmDatetimeBtn.addEventListener('click', () => {
    if (!state.selectedDate || state.selectedStartHour === null) return;
    bookingFormError.hidden = true;
    setModalStep(2);
    setTimeout(() => $('booking-fullname').focus(), 60);
  });

  $('back-to-step1-btn').addEventListener('click', () => setModalStep(1));
  $('step2-back-btn').addEventListener('click', () => setModalStep(1));

  const bookingPhoneInput = $('booking-phone');
  if (bookingPhoneInput) {
    bookingPhoneInput.addEventListener('input', () => {
      const formatted = booking.formatTrMobileInput(bookingPhoneInput.value);
      if (bookingPhoneInput.value !== formatted) {
        bookingPhoneInput.value = formatted;
      }
    });
  }

  step2El.addEventListener('submit', async (e) => {
    e.preventDefault();
    bookingFormError.hidden = true;

    const selected = getSelectedServices();
    const summary = booking.summarizeSelection(selected);
    const stylist = getSelectedStylist();

    const fullName = $('booking-fullname').value;
    const rawPhone = $('booking-phone').value;
    const note = $('booking-note').value;

    const check = booking.validateBookingForm({
      fullName,
      phone: rawPhone,
      date: state.selectedDate,
      startHour: state.selectedStartHour,
      durationHours: summary.requiredHours,
      requireTrMobile: true,
      minHour: settings.startHour,
      maxHour: settings.endHour,
    });

    if (!check.ok) {
      bookingFormError.textContent = check.error;
      bookingFormError.hidden = false;
      return;
    }

    const formattedFullPhone = booking.formatFullTrPhone(rawPhone);

    const submitBtn = $('submit-booking-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Gönderiliyor...';

    try {
      await store.createAppointmentRequest({
        date: state.selectedDate,
        startHour: state.selectedStartHour,
        durationHours: summary.requiredHours,
        stylistId: stylist ? stylist.id : 'any',
        stylistName: stylist ? stylist.name : 'Fark etmez',
        services: selected.length
          ? selected.map((s) => ({ name: s.name, price: s.price, durationMin: s.durationMin }))
          : [{ name: 'Genel Danışmanlık', price: '', durationMin: 60 }],
        totalPrice: summary.formattedTotal || '—',
        totalMinutes: summary.totalMinutes || 60,
        clientName: fullName.trim(),
        clientPhone: formattedFullPhone,
        note: note.trim(),
      });

      const box = $('success-summary-box');
      box.innerHTML = '';
      const dl = document.createElement('dl');
      dl.className = 'summary-dl';

      const rows = [
        ['Hizmetler', $('summary-services-val').textContent],
        ['Uzman', $('summary-stylist-val').textContent],
        ['Tarih & Saat', $('summary-datetime-val').textContent],
        ['İsim Soyisim', fullName.trim()],
      ];
      rows.forEach(([k, v]) => {
        const div = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = k;
        const dd = document.createElement('dd');
        dd.textContent = v;
        div.append(dt, dd);
        dl.appendChild(div);
      });
      box.appendChild(dl);

      step2El.reset();
      setModalStep(3);
    } catch (err) {
      bookingFormError.textContent = (err && err.message) || 'Randevu gönderilemedi, lütfen tekrar deneyin.';
      bookingFormError.hidden = false;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Randevu Talebini Gönder';
    }
  });

  $('open-booking-btn').addEventListener('click', openBookingModal);
  $('mobile-bar-btn').addEventListener('click', openBookingModal);
  $('modal-close-btn').addEventListener('click', closeBookingModal);
  $('success-close-btn').addEventListener('click', closeBookingModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeBookingModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!lightbox.hidden) closeLightbox();
      else if (state.modalOpen) closeBookingModal();
    }
    if (!lightbox.hidden) {
      if (e.key === 'ArrowLeft') openLightbox(state.lightboxIndex - 1);
      if (e.key === 'ArrowRight') openLightbox(state.lightboxIndex + 1);
    }
  });

  // Initial Render
  renderCategoryFilters();
  renderServices();
  renderTeam();
  renderSidebarSummary();
})();
