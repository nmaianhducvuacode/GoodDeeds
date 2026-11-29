/**
 * GoodDeeds — Logic ứng dụng kết nối hoạt động tình nguyện (Lưu trữ localStorage)
 */
(function () {
  const STORAGE_KEY = 'gooddeeds_storage_v1';

  let state = {
    activities: [],
    registrations: [],
    loading: false,
    error: null
  };

  let currentPage = 'home';
  let currentManageTab = 'participants';
  let selectedActivityCategory = 'Tất cả';

  const AVATAR_COLORS = ['#10B981', '#0EA5E9', '#F59E0B', '#8B5CF6'];

  // ==================== Helpers ====================
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateVN(isoDate) {
    if (!isoDate) return '';
    const parts = String(isoDate).slice(0, 10).split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function formatHours(num) {
    const val = Number(num) || 0;
    return Number.isInteger(val) ? `${val}` : val.toFixed(1).replace(/\.0$/, '');
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'TV';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getCategoryMeta(category) {
    return GoodDeedsStore.CATEGORY_META[category] || { badgeClass: 'badge-gray', color: '#64748b' };
  }

  function getActivityRegistrations(activityId) {
    return state.registrations.filter((r) => r.activityId === activityId);
  }

  function getActiveRegistrationsCount(activityId) {
    return state.registrations.filter(
      (r) => r.activityId === activityId && r.status !== 'absent'
    ).length;
  }

  function getActivityStatus(activity) {
    if (activity.isClosed) {
      return { key: 'closed', label: 'Đã kết thúc', badgeClass: 'badge-gray' };
    }
    const count = getActiveRegistrationsCount(activity.id);
    if (count >= Number(activity.capacity)) {
      return { key: 'full', label: 'Đã đủ người', badgeClass: 'badge-amber' };
    }
    return { key: 'open', label: 'Đang mở', badgeClass: 'badge-green' };
  }

  function getPersonBadge(hours) {
    if (hours >= 12) return { label: 'Đại sứ Thiện nguyện', badgeClass: 'badge-amber' };
    if (hours >= 6) return { label: 'Nhiệt huyết', badgeClass: 'badge-green' };
    if (hours > 0) return { label: 'Tích cực', badgeClass: 'badge-sky' };
    return { label: 'Tân binh', badgeClass: 'badge-gray' };
  }

  function renderLoadingHtml(message = 'Đang tải dữ liệu...') {
    return `
      <div class="loading-state" role="status" aria-live="polite">
        <div class="spinner" aria-hidden="true"></div>
        <span>${escapeHtml(message)}</span>
      </div>
    `;
  }

  function renderErrorHtml(errorMessage) {
    return `
      <div class="error-state" role="alert">
        <p><strong>Lỗi tải dữ liệu:</strong> ${escapeHtml(errorMessage || 'Không thể kết nối tới máy chủ API.')}</p>
        <button type="button" class="btn btn-outline btn-sm" data-retry-load>Thử tải lại</button>
      </div>
    `;
  }

  function computeSummaryStats() {
    const totalActivities = state.activities.length;
    const openActivities = state.activities.filter((a) => getActivityStatus(a).key === 'open').length;
    const closedActivities = state.activities.filter((a) => a.isClosed).length;

    const activityMap = new Map(state.activities.map((a) => [a.id, a]));
    const activeRegs = state.registrations.filter((r) => r.status !== 'absent');
    const uniqueIds = new Set(
      activeRegs
        .map((r) => (r.studentId || r.email || r.fullName || '').trim().toUpperCase())
        .filter(Boolean)
    );

    let completedHours = 0;
    let projectedHours = 0;
    let completedCount = 0;

    for (const reg of state.registrations) {
      const act = activityMap.get(reg.activityId);
      if (reg.status === 'completed') {
        completedHours += Number(reg.hoursRecorded) || 0;
        completedCount += 1;
      } else if (reg.status === 'registered' && act) {
        projectedHours += Number(act.volunteerHours) || 0;
      }
    }

    const totalCapacity = state.activities.reduce((sum, a) => sum + (Number(a.capacity) || 0), 0);
    const fillRate =
      totalCapacity > 0 ? Math.min(100, Math.round((activeRegs.length / totalCapacity) * 100)) : 0;

    return {
      totalActivities,
      openActivities,
      closedActivities,
      totalRegistrations: activeRegs.length,
      uniqueVolunteers: uniqueIds.size,
      completedHours,
      projectedHours,
      totalHoursAll: completedHours + projectedHours,
      completedCount,
      fillRate
    };
  }

  function computeVolunteerHoursList() {
    const activityMap = new Map(state.activities.map((a) => [a.id, a]));
    const people = new Map();

    for (const reg of state.registrations) {
      const key = (reg.studentId || reg.email || reg.fullName || reg.id).trim().toUpperCase();
      if (!people.has(key)) {
        people.set(key, {
          key,
          fullName: reg.fullName,
          studentId: (reg.studentId || '').trim().toUpperCase(),
          className: reg.className,
          email: reg.email,
          phone: reg.phone,
          activitiesCount: 0,
          completedCount: 0,
          completedHours: 0,
          projectedHours: 0,
          entries: []
        });
      }
      const p = people.get(key);
      p.fullName = reg.fullName || p.fullName;
      p.className = reg.className || p.className;

      const act = activityMap.get(reg.activityId);
      if (reg.status !== 'absent') {
        p.activitiesCount += 1;
      }
      if (reg.status === 'completed') {
        p.completedCount += 1;
        p.completedHours += Number(reg.hoursRecorded) || 0;
      } else if (reg.status === 'registered' && act) {
        p.projectedHours += Number(act.volunteerHours) || 0;
      }
      p.entries.push({
        registration: reg,
        activity: act
      });
    }

    return Array.from(people.values()).sort((a, b) => {
      if (b.completedHours !== a.completedHours) return b.completedHours - a.completedHours;
      if (b.projectedHours !== a.projectedHours) return b.projectedHours - a.projectedHours;
      return b.activitiesCount - a.activitiesCount;
    });
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  function readFromStorage() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { activities: [], registrations: [] };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.activities) || !Array.isArray(parsed.registrations)) {
      throw new Error('Dữ liệu lưu trong localStorage không hợp lệ.');
    }
    return {
      activities: parsed.activities,
      registrations: parsed.registrations
    };
  }

  function saveToStorage() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        activities: state.activities,
        registrations: state.registrations
      })
    );
  }

  function loadData() {
    try {
      const data = readFromStorage();
      state.activities = data.activities;
      state.registrations = data.registrations;
      state.loading = false;
      state.error = null;
    } catch (err) {
      state.activities = [];
      state.registrations = [];
      state.loading = false;
      state.error = err && err.message ? err.message : 'Không thể đọc dữ liệu từ localStorage.';
    }

    renderAll();
  }

  // ==================== Navigation & Modals ====================
  function navigateTo(page, options = {}) {
    const validPages = ['home', 'activities', 'register', 'manage'];
    if (!validPages.includes(page)) page = 'home';
    currentPage = page;

    document.querySelectorAll('.page').forEach((el) => {
      el.classList.toggle('active', el.id === `page-${page}`);
    });
    document.querySelectorAll('[data-nav]').forEach((el) => {
      if (el.classList.contains('nav-link') || el.classList.contains('mobile-nav-item')) {
        el.classList.toggle('active', el.dataset.nav === page);
      }
    });

    if (options.manageTab) {
      switchManageTab(options.manageTab);
    }
    if (options.preselectActivityId) {
      renderRegisterOptions(options.preselectActivityId);
      renderRegisterPreview();
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function switchManageTab(tabKey) {
    currentManageTab = tabKey;
    document.querySelectorAll('.subtab').forEach((btn) => {
      const isActive = btn.dataset.manageTab === tabKey;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    document.querySelectorAll('.manage-tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabKey}`);
    });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  // ==================== Render: Home ====================
  function renderHome() {
    const badgeEl = document.getElementById('hero-connection-badge');
    const heroStatsGrid = document.getElementById('hero-stats-grid');
    const avatarStack = document.getElementById('hero-avatar-stack');
    const trustText = document.getElementById('home-trust-text');
    const nextWrap = document.getElementById('hero-next-activity');
    const featuredEl = document.getElementById('home-featured-activities');
    const topEl = document.getElementById('home-top-volunteers');

    if (state.loading) {
      badgeEl.className = 'badge badge-gray';
      badgeEl.textContent = 'Đang tải...';
      heroStatsGrid.innerHTML = `
        <div class="hero-stat-box"><strong>--</strong><span>Hoạt động</span></div>
        <div class="hero-stat-box"><strong>--</strong><span>Tình nguyện viên</span></div>
        <div class="hero-stat-box"><strong>--</strong><span>Giờ đã đóng góp</span></div>
      `;
      avatarStack.classList.add('hidden');
      avatarStack.innerHTML = '';
      trustText.textContent = 'Đang tải dữ liệu từ hệ thống...';
      nextWrap.innerHTML = renderLoadingHtml('Đang tải hoạt động sắp tới...');
      featuredEl.innerHTML = renderLoadingHtml('Đang tải danh sách hoạt động...');
      topEl.innerHTML = renderLoadingHtml('Đang tải danh sách tình nguyện viên...');
      return;
    }

    if (state.error) {
      badgeEl.className = 'badge badge-rose';
      badgeEl.textContent = 'Lỗi kết nối';
      heroStatsGrid.innerHTML = `
        <div class="hero-stat-box"><strong>--</strong><span>Hoạt động</span></div>
        <div class="hero-stat-box"><strong>--</strong><span>Tình nguyện viên</span></div>
        <div class="hero-stat-box"><strong>--</strong><span>Giờ đã đóng góp</span></div>
      `;
      avatarStack.classList.add('hidden');
      avatarStack.innerHTML = '';
      trustText.textContent = 'Không thể tải dữ liệu thống kê do lỗi kết nối API.';
      nextWrap.innerHTML = renderErrorHtml(state.error);
      featuredEl.innerHTML = renderErrorHtml(state.error);
      topEl.innerHTML = renderErrorHtml(state.error);
      return;
    }

    badgeEl.className = 'badge badge-green';
    badgeEl.textContent = 'Lưu cục bộ';

    const stats = computeSummaryStats();
    heroStatsGrid.innerHTML = `
      <div class="hero-stat-box">
        <strong>${stats.totalActivities}</strong>
        <span>Hoạt động</span>
      </div>
      <div class="hero-stat-box">
        <strong>${stats.uniqueVolunteers}</strong>
        <span>Tình nguyện viên</span>
      </div>
      <div class="hero-stat-box">
        <strong>${formatHours(stats.completedHours)}h</strong>
        <span>Giờ đã đóng góp</span>
      </div>
    `;

    const volunteers = computeVolunteerHoursList().slice(0, 4);
    if (volunteers.length > 0) {
      avatarStack.classList.remove('hidden');
      avatarStack.innerHTML = volunteers
        .map(
          (v, idx) =>
            `<span style="background:${AVATAR_COLORS[idx % AVATAR_COLORS.length]}">${escapeHtml(getInitials(v.fullName))}</span>`
        )
        .join('');
    } else {
      avatarStack.classList.add('hidden');
      avatarStack.innerHTML = '';
    }

    if (stats.completedHours > 0 || stats.projectedHours > 0) {
      trustText.textContent = `${formatHours(stats.completedHours)} giờ tình nguyện đã được xác nhận và ${formatHours(stats.projectedHours)} giờ đang chờ thực hiện.`;
    } else {
      trustText.textContent = 'Chưa có giờ tình nguyện nào được ghi nhận.';
    }

    const nextOpen = state.activities
      .filter((a) => getActivityStatus(a).key === 'open')
      .sort((a, b) => a.date.localeCompare(b.date))[0];

    if (nextOpen) {
      const count = getActiveRegistrationsCount(nextOpen.id);
      const remain = Math.max(0, nextOpen.capacity - count);
      nextWrap.innerHTML = `
        <div class="next-label">Sắp diễn ra • Còn ${remain} chỗ</div>
        <h4>${escapeHtml(nextOpen.title)}</h4>
        <div class="hero-next-meta">
          <span>📅 ${formatDateVN(nextOpen.date)} (${escapeHtml(nextOpen.startTime)}–${escapeHtml(nextOpen.endTime)})</span>
          <span>📍 ${escapeHtml(nextOpen.location)}</span>
          <span>⏱ +${formatHours(nextOpen.volunteerHours)} giờ</span>
        </div>
        <button class="btn btn-primary btn-sm btn-block" data-register-activity="${escapeHtml(nextOpen.id)}">
          Đăng ký tham gia ngay
        </button>
      `;
    } else {
      const emptyMsg =
        state.activities.length === 0
          ? 'Hiện chưa có hoạt động tình nguyện nào.'
          : 'Hiện chưa có hoạt động mới đang mở đăng ký.';
      nextWrap.innerHTML = `
        <div class="next-label">Thông báo</div>
        <h4>${emptyMsg}</h4>
        <p class="muted-text" style="margin-bottom:10px;">Hãy đăng hoạt động mới để bắt đầu kết nối tình nguyện viên.</p>
        <button class="btn btn-primary btn-sm" id="hero-empty-create">Đăng hoạt động mới</button>
      `;
      const btn = document.getElementById('hero-empty-create');
      if (btn) btn.addEventListener('click', () => openActivityFormModal());
    }

    const featured = [...state.activities]
      .sort((a, b) => {
        const sa = getActivityStatus(a).key === 'open' ? 0 : 1;
        const sb = getActivityStatus(b).key === 'open' ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return a.date.localeCompare(b.date);
      })
      .slice(0, 3);

    featuredEl.innerHTML = featured.length
      ? featured.map(renderActivityCardHtml).join('')
      : `<div class="empty-state">Hiện chưa có hoạt động tình nguyện nào.</div>`;

    topEl.innerHTML = volunteers.length
      ? volunteers
          .map((v) => {
            const badge = getPersonBadge(v.completedHours);
            return `
              <div class="volunteer-mini-card clickable-row" data-person-key="${escapeHtml(v.key)}">
                <div class="avatar-circle">${escapeHtml(getInitials(v.fullName))}</div>
                <div class="volunteer-mini-info">
                  <strong>${escapeHtml(v.fullName)}</strong>
                  <span>${escapeHtml(v.className)} • ${formatHours(v.completedHours)} giờ</span>
                  <div style="margin-top:4px;"><span class="badge ${badge.badgeClass}">${badge.label}</span></div>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state">Chưa có dữ liệu tình nguyện viên.</div>`;
  }

  // ==================== Render: Activities ====================
  function renderActivityCardHtml(activity) {
    const catMeta = getCategoryMeta(activity.category);
    const status = getActivityStatus(activity);
    const count = getActiveRegistrationsCount(activity.id);
    const capacity = Math.max(0, Number(activity.capacity) || 0);
    const pct = capacity > 0 ? Math.min(100, Math.round((count / capacity) * 100)) : 0;
    const canRegister = status.key === 'open';

    return `
      <article class="activity-card">
        <div class="activity-card-top">
          <span class="badge ${catMeta.badgeClass}">${escapeHtml(activity.category)}</span>
          <span class="badge ${status.badgeClass}">${status.label}</span>
        </div>
        <h3 class="activity-title">${escapeHtml(activity.title)}</h3>
        <p class="activity-desc">${escapeHtml(activity.description)}</p>

        <div class="activity-meta">
          <div class="meta-item">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            <span>${formatDateVN(activity.date)} • ${escapeHtml(activity.startTime)}–${escapeHtml(activity.endTime)}</span>
          </div>
          <div class="meta-item">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            <span>${escapeHtml(activity.location)}</span>
          </div>
          <div class="meta-item">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <span><strong>+${formatHours(activity.volunteerHours)} giờ</strong> tình nguyện • ${escapeHtml(activity.organizer)}</span>
          </div>
        </div>

        <div class="progress-wrap">
          <div class="progress-label">
            <span>Đã đăng ký: <strong>${count}/${capacity}</strong> người</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${pct >= 100 ? 'full' : ''}" style="width: ${pct}%"></div>
          </div>
        </div>

        <div class="activity-actions">
          <button class="btn btn-outline btn-sm" data-view-activity="${escapeHtml(activity.id)}">Chi tiết</button>
          ${
            canRegister
              ? `<button class="btn btn-primary btn-sm" data-register-activity="${escapeHtml(activity.id)}">Đăng ký</button>`
              : `<button class="btn btn-ghost btn-sm" disabled>${status.label}</button>`
          }
        </div>
      </article>
    `;
  }

  function renderActivitiesPage() {
    const categories = ['Tất cả', ...Object.keys(GoodDeedsStore.CATEGORY_META)];
    const chipsWrap = document.getElementById('activity-category-chips');
    chipsWrap.innerHTML = categories
      .map(
        (cat) =>
          `<button class="chip ${selectedActivityCategory === cat ? 'active' : ''}" data-category-chip="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
      )
      .join('');

    const countLabel = document.getElementById('activities-count-label');
    const listEl = document.getElementById('activities-list');

    if (state.loading) {
      countLabel.textContent = 'Đang tải danh sách hoạt động...';
      listEl.innerHTML = renderLoadingHtml('Đang tải danh sách hoạt động tình nguyện...');
      return;
    }

    if (state.error) {
      countLabel.textContent = 'Không thể tải dữ liệu hoạt động';
      listEl.innerHTML = renderErrorHtml(state.error);
      return;
    }

    const search = (document.getElementById('activity-search').value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('activity-status-filter').value;

    const filtered = state.activities.filter((act) => {
      if (selectedActivityCategory !== 'Tất cả' && act.category !== selectedActivityCategory) {
        return false;
      }
      const st = getActivityStatus(act).key;
      if (statusFilter !== 'all' && st !== statusFilter) {
        return false;
      }
      if (search) {
        const hay = `${act.title} ${act.description} ${act.location} ${act.organizer} ${act.category}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    countLabel.textContent = `Hiển thị ${filtered.length} / ${state.activities.length} hoạt động`;

    if (state.activities.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Hiện chưa có hoạt động tình nguyện nào.</div>`;
      return;
    }

    listEl.innerHTML = filtered.length
      ? filtered.map(renderActivityCardHtml).join('')
      : `<div class="empty-state">Không tìm thấy hoạt động phù hợp với bộ lọc hiện tại.</div>`;
  }

  // ==================== Render: Registration ====================
  function renderRegisterOptions(preferredId = null) {
    const select = document.getElementById('reg-activity');
    const prevValue = preferredId !== null ? preferredId : select.value;

    if (state.loading) {
      select.innerHTML = '<option value="">-- Đang tải hoạt động... --</option>';
      return;
    }

    if (state.error) {
      select.innerHTML = '<option value="">-- Không thể tải hoạt động do lỗi API --</option>';
      return;
    }

    if (state.activities.length === 0) {
      select.innerHTML = '<option value="">-- Hiện chưa có hoạt động tình nguyện nào --</option>';
      return;
    }

    const sorted = [...state.activities].sort((a, b) => a.date.localeCompare(b.date));
    const optionsHtml = ['<option value="">-- Chọn hoạt động tình nguyện --</option>'];

    for (const act of sorted) {
      const status = getActivityStatus(act);
      const count = getActiveRegistrationsCount(act.id);
      const remain = Math.max(0, act.capacity - count);
      const disabled = status.key !== 'open' ? 'disabled' : '';
      const suffix =
        status.key === 'open'
          ? `(Còn ${remain} chỗ • +${formatHours(act.volunteerHours)}h)`
          : `(${status.label})`;
      optionsHtml.push(
        `<option value="${escapeHtml(act.id)}" ${disabled}>${escapeHtml(act.title)} — ${formatDateVN(act.date)} ${suffix}</option>`
      );
    }

    select.innerHTML = optionsHtml.join('');
    if (prevValue) {
      const target = sorted.find((a) => a.id === prevValue && getActivityStatus(a).key === 'open');
      if (target) select.value = target.id;
    }
  }

  function renderRegisterPreview() {
    const select = document.getElementById('reg-activity');
    const preview = document.getElementById('reg-activity-preview');

    if (state.loading) {
      preview.innerHTML = renderLoadingHtml('Đang tải thông tin hoạt động...');
      return;
    }

    if (state.error) {
      preview.innerHTML = renderErrorHtml(state.error);
      return;
    }

    if (state.activities.length === 0) {
      preview.innerHTML = `
        <h3>Thông tin hoạt động đã chọn</h3>
        <p class="muted-text">Hiện chưa có hoạt động tình nguyện nào.</p>
      `;
      return;
    }

    const act = state.activities.find((a) => a.id === select.value);
    if (!act) {
      preview.innerHTML = `
        <h3>Thông tin hoạt động đã chọn</h3>
        <p class="muted-text">Hãy chọn một hoạt động ở danh sách bên cạnh để xem thời gian, địa điểm, đơn vị tổ chức và số giờ tình nguyện quy đổi.</p>
      `;
      return;
    }

    const count = getActiveRegistrationsCount(act.id);
    const catMeta = getCategoryMeta(act.category);

    preview.innerHTML = `
      <div class="activity-card-top" style="margin-bottom:10px;">
        <span class="badge ${catMeta.badgeClass}">${escapeHtml(act.category)}</span>
        <span class="badge badge-green">+${formatHours(act.volunteerHours)} giờ</span>
      </div>
      <h3>${escapeHtml(act.title)}</h3>
      <p class="muted-text" style="margin-bottom:12px;">${escapeHtml(act.description)}</p>
      <div class="activity-meta">
        <div class="meta-item">📅 <span>${formatDateVN(act.date)} (${escapeHtml(act.startTime)}–${escapeHtml(act.endTime)})</span></div>
        <div class="meta-item">📍 <span>${escapeHtml(act.location)}</span></div>
        <div class="meta-item">🏫 <span>${escapeHtml(act.organizer)}</span></div>
        <div class="meta-item">👥 <span>Đã có <strong>${count}/${act.capacity}</strong> tình nguyện viên</span></div>
      </div>
    `;
  }

  // ==================== Render: Management & Analytics ====================
  function renderManagePage() {
    const kpiGrid = document.getElementById('manage-kpi-grid');

    if (state.loading || state.error) {
      const subText = state.loading ? 'Đang tải...' : 'Lỗi kết nối API';
      kpiGrid.innerHTML = `
        <div class="kpi-card">
          <div class="kpi-icon bg-mint"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></div>
          <div><div class="kpi-value">--</div><div class="kpi-label">Tổng số hoạt động</div><div class="kpi-sub">${subText}</div></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon bg-sky"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
          <div><div class="kpi-value">--</div><div class="kpi-label">Tình nguyện viên</div><div class="kpi-sub">${subText}</div></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon bg-amber"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
          <div><div class="kpi-value">--</div><div class="kpi-label">Tổng giờ đóng góp</div><div class="kpi-sub">${subText}</div></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon bg-rose"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>
          <div><div class="kpi-value">--</div><div class="kpi-label">Tỷ lệ lấp đầy chỉ tiêu</div><div class="kpi-sub">${subText}</div></div>
        </div>
      `;
    } else {
      const stats = computeSummaryStats();
      kpiGrid.innerHTML = `
        <div class="kpi-card">
          <div class="kpi-icon bg-mint">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          </div>
          <div>
            <div class="kpi-value">${stats.totalActivities}</div>
            <div class="kpi-label">Tổng số hoạt động</div>
            <div class="kpi-sub">${stats.openActivities} đang mở • ${stats.closedActivities} đã kết thúc</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-icon bg-sky">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
          <div>
            <div class="kpi-value">${stats.uniqueVolunteers}</div>
            <div class="kpi-label">Tình nguyện viên</div>
            <div class="kpi-sub">${stats.totalRegistrations} lượt tham gia</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-icon bg-amber">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
          <div>
            <div class="kpi-value">${formatHours(stats.completedHours)}h</div>
            <div class="kpi-label">Tổng giờ đóng góp</div>
            <div class="kpi-sub">+${formatHours(stats.projectedHours)}h dự kiến sắp tới</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-icon bg-rose">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          </div>
          <div>
            <div class="kpi-value">${stats.fillRate}%</div>
            <div class="kpi-label">Tỷ lệ lấp đầy chỉ tiêu</div>
            <div class="kpi-sub">${stats.completedCount} lượt đã hoàn thành</div>
          </div>
        </div>
      `;
    }

    renderManageCharts();
    renderParticipantActivityFilter();
    renderParticipantsTable();
    renderHoursTable();
    renderManageActivitiesTable();
  }

  function renderManageCharts() {
    const hoursContainer = document.getElementById('chart-hours-by-activity');
    const catContainer = document.getElementById('chart-by-category');

    if (state.loading) {
      hoursContainer.innerHTML = renderLoadingHtml('Đang tải biểu đồ...');
      catContainer.innerHTML = renderLoadingHtml('Đang tải biểu đồ...');
      return;
    }

    if (state.error) {
      hoursContainer.innerHTML = renderErrorHtml(state.error);
      catContainer.innerHTML = renderErrorHtml(state.error);
      return;
    }

    const actRows = state.activities.map((act) => {
      const regs = getActivityRegistrations(act.id);
      const completed = regs
        .filter((r) => r.status === 'completed')
        .reduce((sum, r) => sum + (Number(r.hoursRecorded) || 0), 0);
      const pending = regs
        .filter((r) => r.status === 'registered')
        .reduce((sum, r) => sum + (Number(act.volunteerHours) || 0), 0);
      return {
        title: act.title,
        completed,
        pending,
        total: completed + pending
      };
    });

    const maxHours = Math.max(1, ...actRows.map((r) => r.total));
    hoursContainer.innerHTML = actRows.length
      ? actRows
          .map((row) => {
            const compPct = (row.completed / maxHours) * 100;
            const pendPct = (row.pending / maxHours) * 100;
            return `
              <div class="bar-row">
                <div class="bar-row-head">
                  <span>${escapeHtml(row.title)}</span>
                  <span>${formatHours(row.completed)}h + ${formatHours(row.pending)}h</span>
                </div>
                <div class="bar-track" title="Đã ghi nhận: ${formatHours(row.completed)}h | Dự kiến: ${formatHours(row.pending)}h">
                  <div class="bar-seg-completed" style="width:${compPct}%"></div>
                  <div class="bar-seg-pending" style="width:${pendPct}%"></div>
                </div>
              </div>
            `;
          })
          .join('') +
        `
        <div class="chart-legend">
          <span><i class="legend-dot" style="background:var(--primary)"></i>Giờ đã hoàn thành</span>
          <span><i class="legend-dot" style="background:#fbbf24"></i>Giờ đang đăng ký (dự kiến)</span>
        </div>
      `
      : '<p class="muted-text">Hiện chưa có hoạt động tình nguyện nào.</p>';

    const catCounts = {};
    for (const cat of Object.keys(GoodDeedsStore.CATEGORY_META)) {
      catCounts[cat] = 0;
    }
    const actMap = new Map(state.activities.map((a) => [a.id, a]));
    let totalActive = 0;
    for (const reg of state.registrations) {
      if (reg.status === 'absent') continue;
      const act = actMap.get(reg.activityId);
      if (act) {
        catCounts[act.category] = (catCounts[act.category] || 0) + 1;
        totalActive += 1;
      }
    }

    catContainer.innerHTML = Object.entries(catCounts)
      .map(([cat, count]) => {
        const meta = getCategoryMeta(cat);
        const pct = totalActive > 0 ? Math.round((count / totalActive) * 100) : 0;
        return `
          <div class="cat-stat-row">
            <div class="cat-stat-head">
              <span>${escapeHtml(cat)}</span>
              <span>${count} lượt (${pct}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%; background:${meta.color};"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderParticipantActivityFilter() {
    const select = document.getElementById('participant-activity-filter');
    const prev = select.value || 'all';
    select.innerHTML =
      '<option value="all">Tất cả hoạt động</option>' +
      state.activities
        .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.title)}</option>`)
        .join('');
    if (prev === 'all' || state.activities.some((a) => a.id === prev)) {
      select.value = prev;
    }
  }

  function renderParticipantsTable() {
    const tbody = document.getElementById('participants-table-body');

    if (state.loading) {
      tbody.innerHTML = `<tr><td colspan="6">${renderLoadingHtml('Đang tải danh sách người tham gia...')}</td></tr>`;
      return;
    }

    if (state.error) {
      tbody.innerHTML = `<tr><td colspan="6">${renderErrorHtml(state.error)}</td></tr>`;
      return;
    }

    if (state.registrations.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px;" class="muted-text">Chưa có tình nguyện viên nào đăng ký tham gia.</td></tr>`;
      return;
    }

    const search = (document.getElementById('participant-search').value || '').trim().toLowerCase();
    const actFilter = document.getElementById('participant-activity-filter').value;
    const statusFilter = document.getElementById('participant-status-filter').value;
    const actMap = new Map(state.activities.map((a) => [a.id, a]));

    const rows = state.registrations.filter((reg) => {
      if (actFilter !== 'all' && reg.activityId !== actFilter) return false;
      if (statusFilter !== 'all' && reg.status !== statusFilter) return false;
      if (search) {
        const hay = `${reg.fullName} ${reg.studentId} ${reg.className} ${reg.email} ${reg.role}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px;" class="muted-text">Không có người tham gia nào khớp bộ lọc.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((reg) => {
        const act = actMap.get(reg.activityId);
        const actTitle = act ? act.title : 'Hoạt động không tồn tại';
        const statusBadge =
          reg.status === 'completed'
            ? '<span class="badge badge-green">Đã hoàn thành</span>'
            : reg.status === 'absent'
            ? '<span class="badge badge-rose">Vắng mặt</span>'
            : '<span class="badge badge-amber">Đã đăng ký</span>';

        return `
          <tr>
            <td>
              <strong>${escapeHtml(reg.fullName)}</strong><br />
              <span class="muted-text">${escapeHtml(reg.studentId)} • ${escapeHtml(reg.className)}</span>
            </td>
            <td>
              <span>${escapeHtml(actTitle)}</span>
            </td>
            <td>
              <span class="badge badge-sky">${escapeHtml(reg.role)}</span><br />
              <span class="muted-text">${escapeHtml(reg.phone)}</span>
            </td>
            <td>${statusBadge}</td>
            <td>
              <input
                type="number"
                class="inline-hours-input"
                min="0"
                max="48"
                step="0.5"
                value="${Number(reg.hoursRecorded) || 0}"
                data-hours-reg="${escapeHtml(reg.id)}"
                aria-label="Số giờ ghi nhận cho ${escapeHtml(reg.fullName)}"
              />
              <span class="muted-text">giờ</span>
            </td>
            <td class="text-right">
              <div class="action-group">
                ${
                  reg.status !== 'completed'
                    ? `<button class="btn btn-outline btn-sm" data-mark-status="completed" data-reg-id="${escapeHtml(reg.id)}" title="Điểm danh hoàn thành & cộng giờ">✓ Hoàn thành</button>`
                    : `<button class="btn btn-ghost btn-sm" data-mark-status="registered" data-reg-id="${escapeHtml(reg.id)}" title="Đưa về trạng thái đã đăng ký">Hoàn tác</button>`
                }
                ${
                  reg.status !== 'absent'
                    ? `<button class="btn btn-ghost btn-sm" data-mark-status="absent" data-reg-id="${escapeHtml(reg.id)}" title="Đánh dấu vắng mặt">Vắng</button>`
                    : ''
                }
                <button class="btn btn-danger-ghost btn-sm" data-delete-reg="${escapeHtml(reg.id)}" title="Xóa đăng ký">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderHoursTable() {
    const tbody = document.getElementById('hours-table-body');

    if (state.loading) {
      tbody.innerHTML = `<tr><td colspan="7">${renderLoadingHtml('Đang tải thống kê giờ tình nguyện...')}</td></tr>`;
      return;
    }

    if (state.error) {
      tbody.innerHTML = `<tr><td colspan="7">${renderErrorHtml(state.error)}</td></tr>`;
      return;
    }

    const search = (document.getElementById('hours-search').value || '').trim().toLowerCase();
    const list = computeVolunteerHoursList().filter((p) => {
      if (!search) return true;
      return `${p.fullName} ${p.studentId} ${p.className}`.toLowerCase().includes(search);
    });

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px;" class="muted-text">Chưa có dữ liệu giờ tình nguyện.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((p, idx) => {
        const badge = getPersonBadge(p.completedHours);
        return `
          <tr class="clickable-row" data-person-key="${escapeHtml(p.key)}">
            <td><strong>#${idx + 1}</strong></td>
            <td>
              <strong>${escapeHtml(p.fullName)}</strong><br />
              <span class="muted-text">${escapeHtml(p.studentId)}</span>
            </td>
            <td>${escapeHtml(p.className)}</td>
            <td>${p.completedCount}/${p.activitiesCount} hoạt động</td>
            <td><strong style="color:var(--primary-dark);">${formatHours(p.completedHours)} giờ</strong></td>
            <td><span class="muted-text">+${formatHours(p.projectedHours)} giờ</span></td>
            <td><span class="badge ${badge.badgeClass}">${badge.label}</span></td>
          </tr>
        `;
      })
      .join('');
  }

  function renderManageActivitiesTable() {
    const tbody = document.getElementById('manage-activities-table-body');

    if (state.loading) {
      tbody.innerHTML = `<tr><td colspan="6">${renderLoadingHtml('Đang tải danh sách hoạt động...')}</td></tr>`;
      return;
    }

    if (state.error) {
      tbody.innerHTML = `<tr><td colspan="6">${renderErrorHtml(state.error)}</td></tr>`;
      return;
    }

    if (!state.activities.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px;" class="muted-text">Hiện chưa có hoạt động tình nguyện nào.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.activities
      .map((act) => {
        const status = getActivityStatus(act);
        const count = getActiveRegistrationsCount(act.id);
        return `
          <tr>
            <td>
              <strong>${escapeHtml(act.title)}</strong><br />
              <span class="muted-text">${escapeHtml(act.category)} • ${escapeHtml(act.organizer)}</span>
            </td>
            <td>
              <span>${formatDateVN(act.date)} (${escapeHtml(act.startTime)}–${escapeHtml(act.endTime)})</span><br />
              <span class="muted-text">${escapeHtml(act.location)}</span>
            </td>
            <td><strong>${count}/${act.capacity}</strong> người</td>
            <td><strong>${formatHours(act.volunteerHours)} giờ</strong></td>
            <td><span class="badge ${status.badgeClass}">${status.label}</span></td>
            <td class="text-right">
              <div class="action-group">
                <button class="btn btn-outline btn-sm" data-edit-activity="${escapeHtml(act.id)}">Sửa</button>
                <button class="btn btn-ghost btn-sm" data-toggle-close="${escapeHtml(act.id)}">
                  ${act.isClosed ? 'Mở lại' : 'Đóng'}
                </button>
                <button class="btn btn-danger-ghost btn-sm" data-delete-activity="${escapeHtml(act.id)}">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderAll() {
    renderHome();
    renderActivitiesPage();
    renderRegisterOptions();
    renderRegisterPreview();
    renderManagePage();
  }

  // ==================== Modals ====================
  function openActivityFormModal(activityId = null) {
    const form = document.getElementById('activity-form');
    form.reset();
    document.getElementById('act-id').value = '';

    if (activityId) {
      const act = state.activities.find((a) => a.id === activityId);
      if (!act) return;
      document.getElementById('modal-activity-title').textContent = 'Chỉnh sửa hoạt động';
      document.getElementById('act-id').value = act.id;
      document.getElementById('act-title').value = act.title;
      document.getElementById('act-category').value = act.category;
      document.getElementById('act-organizer').value = act.organizer;
      document.getElementById('act-date').value = act.date;
      document.getElementById('act-start-time').value = act.startTime;
      document.getElementById('act-end-time').value = act.endTime;
      document.getElementById('act-location').value = act.location;
      document.getElementById('act-capacity').value = act.capacity;
      document.getElementById('act-hours').value = act.volunteerHours;
      document.getElementById('act-description').value = act.description;
    } else {
      document.getElementById('modal-activity-title').textContent = 'Đăng hoạt động tình nguyện mới';
    }

    openModal('modal-activity-form');
  }

  function openActivityDetailModal(activityId) {
    const act = state.activities.find((a) => a.id === activityId);
    if (!act) return;

    const catMeta = getCategoryMeta(act.category);
    const status = getActivityStatus(act);
    const regs = getActivityRegistrations(act.id);
    const activeCount = regs.filter((r) => r.status !== 'absent').length;

    document.getElementById('detail-badge-wrap').innerHTML = `
      <span class="badge ${catMeta.badgeClass}">${escapeHtml(act.category)}</span>
      <span class="badge ${status.badgeClass}" style="margin-left:6px;">${status.label}</span>
    `;

    const regsListHtml = regs.length
      ? regs
          .map((r) => {
            const st =
              r.status === 'completed'
                ? `<span class="badge badge-green">Hoàn thành (+${formatHours(r.hoursRecorded)}h)</span>`
                : r.status === 'absent'
                ? `<span class="badge badge-rose">Vắng</span>`
                : `<span class="badge badge-amber">${escapeHtml(r.role)}</span>`;
            return `
              <div class="detail-participant-row">
                <div>
                  <strong>${escapeHtml(r.fullName)}</strong>
                  <span class="muted-text"> (${escapeHtml(r.studentId)} • ${escapeHtml(r.className)})</span>
                </div>
                ${st}
              </div>
            `;
          })
          .join('')
      : '<p class="muted-text">Chưa có tình nguyện viên nào đăng ký hoạt động này.</p>';

    document.getElementById('detail-body').innerHTML = `
      <h2 id="detail-title" style="margin-bottom:8px;">${escapeHtml(act.title)}</h2>
      <p style="color:var(--text-muted);">${escapeHtml(act.description)}</p>

      <div class="detail-info-grid">
        <div class="detail-info-box"><span>Thời gian</span><strong>${formatDateVN(act.date)} • ${escapeHtml(act.startTime)}–${escapeHtml(act.endTime)}</strong></div>
        <div class="detail-info-box"><span>Địa điểm</span><strong>${escapeHtml(act.location)}</strong></div>
        <div class="detail-info-box"><span>Đơn vị tổ chức</span><strong>${escapeHtml(act.organizer)}</strong></div>
        <div class="detail-info-box"><span>Chỉ tiêu &amp; Giờ</span><strong>${activeCount}/${act.capacity} người • +${formatHours(act.volunteerHours)}h</strong></div>
      </div>

      <h3 style="font-size:1rem; margin-bottom:6px;">Danh sách tham gia (${regs.length})</h3>
      <div class="detail-participants-list">${regsListHtml}</div>

      <div class="modal-footer" style="margin-top:18px;">
        <button class="btn btn-outline" data-close-modal="modal-activity-detail">Đóng</button>
        ${
          status.key === 'open'
            ? `<button class="btn btn-primary" data-detail-register="${escapeHtml(act.id)}">Đăng ký tham gia</button>`
            : ''
        }
      </div>
    `;

    openModal('modal-activity-detail');
  }

  function openPersonHoursModal(personKey) {
    const person = computeVolunteerHoursList().find((p) => p.key === personKey);
    if (!person) return;

    const badge = getPersonBadge(person.completedHours);
    document.getElementById('person-modal-title').textContent = `Hồ sơ: ${person.fullName}`;
    document.getElementById('person-modal-body').innerHTML = `
      <div style="display:flex; align-items:center; gap:14px; margin-bottom:16px;">
        <div class="avatar-circle" style="width:52px; height:52px; font-size:1.1rem;">${escapeHtml(getInitials(person.fullName))}</div>
        <div>
          <strong style="font-size:1.08rem;">${escapeHtml(person.fullName)}</strong>
          <div class="muted-text">${escapeHtml(person.studentId)} • ${escapeHtml(person.className)}</div>
          <div style="margin-top:4px;"><span class="badge ${badge.badgeClass}">${badge.label}</span></div>
        </div>
      </div>

      <div class="detail-info-grid">
        <div class="detail-info-box"><span>Giờ đã hoàn thành</span><strong style="color:var(--primary-dark);">${formatHours(person.completedHours)} giờ</strong></div>
        <div class="detail-info-box"><span>Giờ dự kiến</span><strong>+${formatHours(person.projectedHours)} giờ</strong></div>
        <div class="detail-info-box"><span>Tổng hoạt động</span><strong>${person.activitiesCount} hoạt động</strong></div>
      </div>

      <h3 style="font-size:1rem; margin-bottom:8px;">Chi tiết hoạt động</h3>
      <div class="detail-participants-list">
        ${person.entries
          .map(({ registration, activity }) => {
            const title = activity ? activity.title : 'Hoạt động không tồn tại';
            const dateStr = activity ? formatDateVN(activity.date) : '';
            const statusHtml =
              registration.status === 'completed'
                ? `<span class="badge badge-green">+${formatHours(registration.hoursRecorded)} giờ</span>`
                : registration.status === 'absent'
                ? `<span class="badge badge-rose">Vắng mặt</span>`
                : `<span class="badge badge-amber">Dự kiến +${activity ? formatHours(activity.volunteerHours) : 0}h</span>`;
            return `
              <div class="detail-participant-row">
                <div>
                  <strong>${escapeHtml(title)}</strong><br />
                  <span class="muted-text">${dateStr} • Vai trò: ${escapeHtml(registration.role)}</span>
                </div>
                ${statusHtml}
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    openModal('modal-person-hours');
  }

  // ==================== Actions & Form Handlers ====================
  function autoCalculateHours() {
    const start = document.getElementById('act-start-time').value;
    const end = document.getElementById('act-end-time').value;
    if (!start || !end) return;
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const diffMinutes = eh * 60 + em - (sh * 60 + sm);
    if (diffMinutes > 0) {
      const hours = Math.round((diffMinutes / 60) * 2) / 2;
      document.getElementById('act-hours').value = String(Math.max(0.5, hours));
    }
  }

  function handleActivitySubmit(e) {
    e.preventDefault();
    const id = document.getElementById('act-id').value.trim();
    const title = document.getElementById('act-title').value.trim();
    const category = document.getElementById('act-category').value;
    const organizer = document.getElementById('act-organizer').value.trim();
    const date = document.getElementById('act-date').value;
    const startTime = document.getElementById('act-start-time').value;
    const endTime = document.getElementById('act-end-time').value;
    const location = document.getElementById('act-location').value.trim();
    const capacity = Number(document.getElementById('act-capacity').value);
    const volunteerHours = Number(document.getElementById('act-hours').value);
    const description = document.getElementById('act-description').value.trim();

    if (!title || !organizer || !date || !startTime || !endTime || !location || !description) {
      showToast('Vui lòng điền đầy đủ thông tin hoạt động.', 'error');
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1) {
      showToast('Số lượng cần phải lớn hơn 0.', 'error');
      return;
    }
    if (!Number.isFinite(volunteerHours) || volunteerHours <= 0) {
      showToast('Số giờ tình nguyện phải lớn hơn 0.', 'error');
      return;
    }

    const payload = {
      title,
      category,
      organizer,
      date,
      startTime,
      endTime,
      location,
      capacity,
      volunteerHours,
      description
    };

    try {
      if (id) {
        const idx = state.activities.findIndex((a) => a.id === id);
        if (idx === -1) {
          showToast('Không tìm thấy hoạt động cần cập nhật.', 'error');
          return;
        }
        state.activities[idx] = {
          ...state.activities[idx],
          ...payload
        };
        saveToStorage();
        showToast('Đã cập nhật thông tin hoạt động.');
      } else {
        const newAct = {
          id: 'act-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          ...payload,
          isClosed: false,
          createdAt: new Date().toISOString()
        };
        state.activities.unshift(newAct);
        saveToStorage();
        showToast('Đã đăng hoạt động mới thành công!');
      }
      state.error = null;
      closeModal('modal-activity-form');
      renderAll();
    } catch (err) {
      showToast(err && err.message ? err.message : 'Không thể lưu hoạt động vào localStorage.', 'error');
    }
  }

  function handleRegistrationSubmit(e) {
    e.preventDefault();
    if (state.loading || state.error) {
      showToast('Dữ liệu hiện chưa sẵn sàng để đăng ký.', 'error');
      return;
    }

    const activityId = document.getElementById('reg-activity').value;
    const fullName = document.getElementById('reg-name').value.trim();
    const studentId = document.getElementById('reg-student-id').value.trim().toUpperCase();
    const className = document.getElementById('reg-class').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const role = document.getElementById('reg-role').value;
    const note = document.getElementById('reg-note').value.trim();
    const commit = document.getElementById('reg-commit').checked;

    if (!activityId) {
      showToast('Vui lòng chọn hoạt động muốn tham gia.', 'error');
      return;
    }
    if (!fullName || !studentId || !className || !phone || !email) {
      showToast('Vui lòng điền đầy đủ thông tin cá nhân bắt buộc.', 'error');
      return;
    }
    if (!commit) {
      showToast('Vui lòng xác nhận cam kết tham gia.', 'error');
      return;
    }

    const act = state.activities.find((a) => a.id === activityId);
    if (!act || getActivityStatus(act).key !== 'open') {
      showToast('Hoạt động này đã đủ người hoặc đã đóng đăng ký.', 'error');
      return;
    }

    const duplicate = state.registrations.some(
      (r) =>
        r.activityId === activityId &&
        r.studentId.trim().toUpperCase() === studentId &&
        r.status !== 'absent'
    );
    if (duplicate) {
      showToast(`Mã số ${studentId} đã đăng ký hoạt động này trước đó.`, 'error');
      return;
    }

    try {
      const newReg = {
        id: 'reg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        activityId,
        fullName,
        studentId,
        className,
        phone,
        email,
        role,
        note,
        status: 'registered',
        hoursRecorded: 0,
        createdAt: new Date().toISOString()
      };

      state.registrations.unshift(newReg);
      saveToStorage();
      renderAll();

      const updatedAct = state.activities.find((a) => a.id === activityId) || act;
      const successCard = document.getElementById('reg-success-card');
      successCard.classList.remove('hidden');
      successCard.innerHTML = `
        <span class="badge badge-green" style="margin-bottom:8px;">Đăng ký thành công</span>
        <h3 style="margin-bottom:6px;">Cảm ơn ${escapeHtml(fullName)}!</h3>
        <p style="font-size:0.9rem; margin-bottom:12px;">
          Bạn đã đăng ký tham gia <strong>${escapeHtml(updatedAct.title)}</strong> (${formatDateVN(updatedAct.date)}). Dự kiến tích lũy <strong>+${formatHours(updatedAct.volunteerHours)} giờ</strong> khi hoàn thành.
        </p>
        <button type="button" class="btn btn-outline btn-sm" id="btn-goto-manage-after-reg">Xem trong Quản lý &amp; Thống kê</button>
      `;
      document.getElementById('btn-goto-manage-after-reg').addEventListener('click', () => {
        navigateTo('manage', { manageTab: 'participants' });
      });

      e.target.reset();
      renderRegisterOptions(activityId);
      renderRegisterPreview();
      showToast('Đăng ký tham gia hoạt động thành công!');
    } catch (err) {
      showToast(err && err.message ? err.message : 'Đăng ký thất bại. Vui lòng thử lại.', 'error');
    }
  }

  function exportCsvReport() {
    if (state.loading || state.error) {
      showToast('Không thể xuất báo cáo khi chưa tải được dữ liệu từ API.', 'error');
      return;
    }
    if (!state.registrations.length) {
      showToast('Chưa có dữ liệu người tham gia để xuất báo cáo.', 'error');
      return;
    }

    const actMap = new Map(state.activities.map((a) => [a.id, a]));
    const headers = [
      'Họ và tên',
      'MSSV/MSHS',
      'Lớp/Khoa',
      'Email',
      'Số điện thoại',
      'Hoạt động',
      'Ngày diễn ra',
      'Vai trò',
      'Trạng thái',
      'Giờ tình nguyện ghi nhận'
    ];

    const statusLabel = {
      registered: 'Đã đăng ký',
      completed: 'Đã hoàn thành',
      absent: 'Vắng mặt'
    };

    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const lines = [headers.map(escapeCsv).join(',')];
    for (const r of state.registrations) {
      const act = actMap.get(r.activityId);
      lines.push(
        [
          r.fullName,
          r.studentId,
          r.className,
          r.email,
          r.phone,
          act ? act.title : '',
          act ? formatDateVN(act.date) : '',
          r.role,
          statusLabel[r.status] || r.status,
          r.hoursRecorded || 0
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `GoodDeeds_BaoCao_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file báo cáo CSV.');
  }

  // ==================== Event Delegation ====================
  function bindEvents() {
    document.addEventListener('click', (e) => {
      const retryBtn = e.target.closest('[data-retry-load]');
      if (retryBtn) {
        loadData();
        return;
      }

      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        e.preventDefault();
        navigateTo(navBtn.dataset.nav, { manageTab: navBtn.dataset.manageTab });
        return;
      }

      const subtabBtn = e.target.closest('[data-manage-tab]');
      if (subtabBtn && subtabBtn.classList.contains('subtab')) {
        switchManageTab(subtabBtn.dataset.manageTab);
        return;
      }

      const catChip = e.target.closest('[data-category-chip]');
      if (catChip) {
        selectedActivityCategory = catChip.dataset.categoryChip;
        renderActivitiesPage();
        return;
      }

      const regActBtn = e.target.closest('[data-register-activity]');
      if (regActBtn) {
        navigateTo('register', { preselectActivityId: regActBtn.dataset.registerActivity });
        return;
      }

      const detailRegBtn = e.target.closest('[data-detail-register]');
      if (detailRegBtn) {
        closeModal('modal-activity-detail');
        navigateTo('register', { preselectActivityId: detailRegBtn.dataset.detailRegister });
        return;
      }

      const viewActBtn = e.target.closest('[data-view-activity]');
      if (viewActBtn) {
        openActivityDetailModal(viewActBtn.dataset.viewActivity);
        return;
      }

      const personEl = e.target.closest('[data-person-key]');
      if (personEl) {
        openPersonHoursModal(personEl.dataset.personKey);
        return;
      }

      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }

      if (e.target.classList.contains('modal-backdrop')) {
        e.target.classList.add('hidden');
        return;
      }

      // Participant status actions
      const markBtn = e.target.closest('[data-mark-status]');
      if (markBtn) {
        const regId = markBtn.dataset.regId;
        const newStatus = markBtn.dataset.markStatus;
        const reg = state.registrations.find((r) => r.id === regId);
        if (!reg) return;
        const act = state.activities.find((a) => a.id === reg.activityId);
        const nextHours =
          newStatus === 'completed'
            ? Number(reg.hoursRecorded) > 0
              ? Number(reg.hoursRecorded)
              : act
              ? Number(act.volunteerHours)
              : 1
            : 0;

        try {
          reg.status = newStatus;
          reg.hoursRecorded = nextHours;
          saveToStorage();
          if (newStatus === 'completed') {
            showToast(`Đã xác nhận hoàn thành cho ${reg.fullName} (+${formatHours(nextHours)}h).`);
          } else {
            showToast(
              newStatus === 'absent'
                ? `Đã đánh dấu vắng mặt cho ${reg.fullName}.`
                : `Đã chuyển ${reg.fullName} về trạng thái đã đăng ký.`
            );
          }
          renderAll();
        } catch (err) {
          showToast(err && err.message ? err.message : 'Không thể cập nhật trạng thái.', 'error');
        }
        return;
      }

      const delRegBtn = e.target.closest('[data-delete-reg]');
      if (delRegBtn) {
        const regId = delRegBtn.dataset.deleteReg;
        try {
          state.registrations = state.registrations.filter((r) => r.id !== regId);
          saveToStorage();
          showToast('Đã xóa lượt đăng ký.');
          renderAll();
        } catch (err) {
          showToast(err && err.message ? err.message : 'Không thể xóa lượt đăng ký.', 'error');
        }
        return;
      }

      // Manage activity actions
      const editActBtn = e.target.closest('[data-edit-activity]');
      if (editActBtn) {
        openActivityFormModal(editActBtn.dataset.editActivity);
        return;
      }

      const toggleCloseBtn = e.target.closest('[data-toggle-close]');
      if (toggleCloseBtn) {
        const act = state.activities.find((a) => a.id === toggleCloseBtn.dataset.toggleClose);
        if (!act) return;
        const nextClosed = !act.isClosed;
        try {
          act.isClosed = nextClosed;
          saveToStorage();
          showToast(nextClosed ? 'Đã đóng hoạt động.' : 'Đã mở lại hoạt động.');
          renderAll();
        } catch (err) {
          showToast(err && err.message ? err.message : 'Không thể cập nhật trạng thái hoạt động.', 'error');
        }
        return;
      }

      const delActBtn = e.target.closest('[data-delete-activity]');
      if (delActBtn) {
        const actId = delActBtn.dataset.deleteActivity;
        try {
          state.activities = state.activities.filter((a) => a.id !== actId);
          state.registrations = state.registrations.filter((r) => r.activityId !== actId);
          saveToStorage();
          showToast('Đã xóa hoạt động và danh sách đăng ký liên quan.');
          renderAll();
        } catch (err) {
          showToast(err && err.message ? err.message : 'Không thể xóa hoạt động.', 'error');
        }
      }
    });

    // Inline hours edit
    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-hours-reg]')) {
        const regId = e.target.dataset.hoursReg;
        const reg = state.registrations.find((r) => r.id === regId);
        if (!reg) return;
        const val = Math.max(0, Number(e.target.value) || 0);
        const nextStatus = val > 0 ? 'completed' : reg.status;

        try {
          reg.hoursRecorded = val;
          reg.status = nextStatus;
          saveToStorage();
          showToast(`Đã cập nhật ${formatHours(val)} giờ cho ${reg.fullName}.`);
          renderAll();
        } catch (err) {
          showToast(err && err.message ? err.message : 'Không thể cập nhật số giờ.', 'error');
          e.target.value = String(Number(reg.hoursRecorded) || 0);
        }
      }
    });

    // Create activity triggers
    ['btn-open-create-activity', 'btn-activities-create', 'btn-manage-create-activity'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', () => openActivityFormModal());
    });

    document.getElementById('act-start-time').addEventListener('change', autoCalculateHours);
    document.getElementById('act-end-time').addEventListener('change', autoCalculateHours);

    document.getElementById('activity-form').addEventListener('submit', handleActivitySubmit);
    document.getElementById('registration-form').addEventListener('submit', handleRegistrationSubmit);

    document.getElementById('reg-activity').addEventListener('change', renderRegisterPreview);

    // Search & filter listeners
    document.getElementById('activity-search').addEventListener('input', renderActivitiesPage);
    document.getElementById('activity-status-filter').addEventListener('change', renderActivitiesPage);

    document.getElementById('participant-search').addEventListener('input', renderParticipantsTable);
    document.getElementById('participant-activity-filter').addEventListener('change', renderParticipantsTable);
    document.getElementById('participant-status-filter').addEventListener('change', renderParticipantsTable);

    document.getElementById('hours-search').addEventListener('input', renderHoursTable);

    document.getElementById('btn-export-csv').addEventListener('click', exportCsvReport);
    document.getElementById('btn-refresh-data').addEventListener('click', () => loadData());
  }

  // ==================== Init ====================
  bindEvents();
  loadData();
})();
