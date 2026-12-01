/**
 * GoodDeeds — Cấu hình danh mục UI & Giao tiếp API dữ liệu thật
 */
(function (global) {
  const CATEGORY_META = {
    'Môi trường': { badgeClass: 'badge-green', color: '#10b981' },
    'Hỗ trợ học tập': { badgeClass: 'badge-sky', color: '#0ea5e9' },
    'Cộng đồng': { badgeClass: 'badge-amber', color: '#f59e0b' },
    'Sự kiện trường': { badgeClass: 'badge-violet', color: '#8b5cf6' },
    'Sức khỏe & Hiến máu': { badgeClass: 'badge-rose', color: '#f43f5e' }
  };

  function getApiBaseUrl() {
    if (typeof global.GOODDEEDS_API_BASE === 'string' && global.GOODDEEDS_API_BASE.trim()) {
      return global.GOODDEEDS_API_BASE.trim().replace(/\/+$/, '');
    }
    const meta = global.document && global.document.querySelector('meta[name="gooddeeds-api-base"]');
    if (meta && typeof meta.content === 'string' && meta.content.trim()) {
      return meta.content.trim().replace(/\/+$/, '');
    }
    if (global.location && global.location.protocol === 'file:') {
      return null;
    }
    return '/api';
  }

  function normalizeActivity(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const capacity = Number(raw.capacity);
    const volunteerHours = Number(raw.volunteerHours ?? raw.volunteer_hours);
    return {
      id: String(raw.id ?? ''),
      title: String(raw.title ?? ''),
      category: String(raw.category ?? ''),
      organizer: String(raw.organizer ?? raw.organizer_name ?? ''),
      date: String(raw.date ?? raw.event_date ?? ''),
      startTime: String(raw.startTime ?? raw.start_time ?? ''),
      endTime: String(raw.endTime ?? raw.end_time ?? ''),
      location: String(raw.location ?? ''),
      capacity: Number.isFinite(capacity) ? capacity : 0,
      volunteerHours: Number.isFinite(volunteerHours) ? volunteerHours : 0,
      description: String(raw.description ?? ''),
      isClosed: Boolean(raw.isClosed ?? raw.is_closed ?? (raw.status === 'closed')),
      approvalStatus: String(raw.approvalStatus ?? raw.approval_status ?? 'approved'),
      createdAt: String(raw.createdAt ?? raw.created_at ?? '')
    };
  }

  function normalizeRegistration(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const hoursRecorded = Number(raw.hoursRecorded ?? raw.hours_recorded ?? 0);
    return {
      id: String(raw.id ?? ''),
      activityId: String(raw.activityId ?? raw.activity_id ?? ''),
      fullName: String(raw.fullName ?? raw.full_name ?? ''),
      studentId: String(raw.studentId ?? raw.student_id ?? ''),
      className: String(raw.className ?? raw.class_name ?? ''),
      email: String(raw.email ?? ''),
      phone: String(raw.phone ?? ''),
      role: String(raw.role ?? ''),
      note: String(raw.note ?? ''),
      status: String(raw.status ?? 'registered'),
      hoursRecorded: Number.isFinite(hoursRecorded) ? hoursRecorded : 0,
      createdAt: String(raw.createdAt ?? raw.created_at ?? '')
    };
  }

  function extractArray(payload, keys) {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === 'object') {
      for (const k of keys) {
        if (Array.isArray(payload[k])) return payload[k];
      }
      if (Array.isArray(payload.data)) return payload.data;
    }
    throw new Error('Định dạng dữ liệu phản hồi từ API không hợp lệ.');
  }

  async function requestJson(path, options = {}) {
    const baseUrl = getApiBaseUrl();
    if (!baseUrl) {
      throw new Error(
        'Chưa cấu hình Backend API. Vui lòng chạy website qua máy chủ backend hoặc cấu hình <meta name="gooddeeds-api-base">.'
      );
    }

    const url = `${baseUrl}${path}`;
    const headers = {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    };

    let response;
    try {
      response = await fetch(url, { ...options, headers });
    } catch (networkErr) {
      throw new Error(`Không thể kết nối tới API (${url}). Vui lòng kiểm tra máy chủ backend và cơ sở dữ liệu.`);
    }

    const contentType = response.headers.get('content-type') || '';
    let parsed = null;
    if (contentType.includes('application/json')) {
      try {
        parsed = await response.json();
      } catch (parseErr) {
        throw new Error(`API (${url}) trả về JSON không hợp lệ.`);
      }
    } else if (response.status !== 204) {
      const text = await response.text().catch(() => '');
      if (!response.ok) {
        throw new Error(`API lỗi HTTP ${response.status} tại ${url}.`);
      }
      if (text.trim()) {
        throw new Error(`API (${url}) không trả về dữ liệu JSON hợp lệ (có thể backend API chưa được triển khai).`);
      }
    }

    if (!response.ok) {
      const msg =
        (parsed && (parsed.message || parsed.error)) ||
        `Yêu cầu API thất bại (HTTP ${response.status}).`;
      throw new Error(msg);
    }

    return parsed;
  }

  async function fetchAll() {
    const [activitiesPayload, registrationsPayload] = await Promise.all([
      requestJson('/activities'),
      requestJson('/registrations')
    ]);

    const activities = extractArray(activitiesPayload, ['activities', 'items'])
      .map(normalizeActivity)
      .filter(Boolean);
    const registrations = extractArray(registrationsPayload, ['registrations', 'items'])
      .map(normalizeRegistration)
      .filter(Boolean);

    return { activities, registrations };
  }

  async function createActivity(payload) {
    const res = await requestJson('/activities', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    return normalizeActivity((res && (res.activity || res.data)) || res);
  }

  async function updateActivity(id, payload) {
    const res = await requestJson(`/activities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    return normalizeActivity((res && (res.activity || res.data)) || res);
  }

  async function toggleActivityClosed(id, isClosed) {
    const res = await requestJson(`/activities/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isClosed })
    });
    return normalizeActivity((res && (res.activity || res.data)) || res);
  }

  async function deleteActivity(id) {
    await requestJson(`/activities/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  }

  async function createRegistration(payload) {
    const res = await requestJson('/registrations', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    return normalizeRegistration((res && (res.registration || res.data)) || res);
  }

  async function updateRegistration(id, payload) {
    const res = await requestJson(`/registrations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    return normalizeRegistration((res && (res.registration || res.data)) || res);
  }

  async function deleteRegistration(id) {
    await requestJson(`/registrations/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  }

  global.GoodDeedsStore = {
    CATEGORY_META
  };

  global.GoodDeedsApi = {
    getApiBaseUrl,
    fetchAll,
    createActivity,
    updateActivity,
    toggleActivityClosed,
    deleteActivity,
    createRegistration,
    updateRegistration,
    deleteRegistration
  };
})(window);
