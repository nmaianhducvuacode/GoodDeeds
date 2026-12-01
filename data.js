/**
 * GoodDeeds — Cấu hình danh mục UI & Kết nối Firebase Realtime Database
 */
(function (global) {
  const CATEGORY_META = {
    'Môi trường': { badgeClass: 'badge-green', color: '#10b981' },
    'Hỗ trợ học tập': { badgeClass: 'badge-sky', color: '#0ea5e9' },
    'Cộng đồng': { badgeClass: 'badge-amber', color: '#f59e0b' },
    'Sự kiện trường': { badgeClass: 'badge-violet', color: '#8b5cf6' },
    'Sức khỏe & Hiến máu': { badgeClass: 'badge-rose', color: '#f43f5e' }
  };

  const ROOT_PATH = 'gooddeeds';
  let db = null;
  let rootRef = null;

  function toSafeKey(rawKey) {
    return String(rawKey ?? '')
      .trim()
      .replace(/[%/.#$[\]]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  }

  function isPlaceholderValue(val) {
    if (typeof val !== 'string') return true;
    const trimmed = val.trim();
    if (!trimmed) return true;
    return /YOUR_|PASTE_|REPLACE_ME/i.test(trimmed);
  }

  function isConfigValid(config) {
    if (!config || typeof config !== 'object') return false;
    if (isPlaceholderValue(config.apiKey)) return false;
    if (isPlaceholderValue(config.projectId)) return false;
    if (isPlaceholderValue(config.databaseURL)) return false;
    if (!/^https:\/\/.+/.test(String(config.databaseURL).trim())) return false;
    return true;
  }

  function mapFirebaseError(err, fallbackMsg) {
    const code = err && (err.code || '');
    const msg = err && err.message ? String(err.message) : '';
    if (code === 'PERMISSION_DENIED' || /permission_denied|permission denied/i.test(msg)) {
      return 'Firebase từ chối quyền truy cập (PERMISSION_DENIED). Vui lòng kiểm tra Rules trong Realtime Database.';
    }
    if (/network|offline|timeout|disconnected/i.test(msg)) {
      return 'Không thể kết nối mạng tới Firebase Realtime Database.';
    }
    return msg || fallbackMsg || 'Lỗi kết nối Firebase Realtime Database.';
  }

  function normalizeActivity(raw, idFallback) {
    if (!raw || typeof raw !== 'object') return null;
    const capacity = Number(raw.capacity);
    const volunteerHours = Number(raw.volunteerHours);
    return {
      id: String(raw.id || idFallback || ''),
      title: String(raw.title ?? ''),
      category: String(raw.category ?? ''),
      organizer: String(raw.organizer ?? ''),
      date: String(raw.date ?? ''),
      startTime: String(raw.startTime ?? ''),
      endTime: String(raw.endTime ?? ''),
      location: String(raw.location ?? ''),
      capacity: Number.isFinite(capacity) ? capacity : 0,
      volunteerHours: Number.isFinite(volunteerHours) ? volunteerHours : 0,
      description: String(raw.description ?? ''),
      isClosed: Boolean(raw.isClosed),
      approvalStatus: String(raw.approvalStatus || 'approved'),
      createdAt: String(raw.createdAt ?? ''),
      reviewedAt: raw.reviewedAt ? String(raw.reviewedAt) : '',
      reviewedBy: raw.reviewedBy ? String(raw.reviewedBy) : ''
    };
  }

  function normalizeRegistration(raw, idFallback) {
    if (!raw || typeof raw !== 'object') return null;
    const hoursRecorded = Number(raw.hoursRecorded ?? 0);
    return {
      id: String(raw.id || idFallback || ''),
      activityId: String(raw.activityId ?? ''),
      fullName: String(raw.fullName ?? ''),
      studentId: String(raw.studentId ?? ''),
      className: String(raw.className ?? ''),
      email: String(raw.email ?? ''),
      phone: String(raw.phone ?? ''),
      role: String(raw.role ?? ''),
      note: String(raw.note ?? ''),
      status: String(raw.status || 'registered'),
      hoursRecorded: Number.isFinite(hoursRecorded) ? hoursRecorded : 0,
      createdAt: String(raw.createdAt ?? '')
    };
  }

  function snapshotToActivities(val) {
    if (!val || typeof val !== 'object') return [];
    return Object.entries(val)
      .map(([key, item]) => normalizeActivity(item, key))
      .filter(Boolean)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  function snapshotToRegistrations(val) {
    if (!val || typeof val !== 'object') return [];
    return Object.entries(val)
      .map(([key, item]) => normalizeRegistration(item, key))
      .filter(Boolean)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  function snapshotToProfilesMap(val) {
    const map = {};
    if (!val || typeof val !== 'object') return map;
    for (const [childKey, item] of Object.entries(val)) {
      if (!item || typeof item !== 'object') continue;
      const key = String(item.key || childKey);
      map[key] = { ...item, key };
    }
    return map;
  }

  function snapshotToAdmins(val) {
    if (!val || typeof val !== 'object') return [];
    return Object.entries(val)
      .map(([key, item]) => {
        if (!item || typeof item !== 'object') return null;
        return {
          id: String(item.id || key),
          username: String(item.username ?? ''),
          password: String(item.password ?? ''),
          role: String(item.role || 'admin'),
          createdAt: String(item.createdAt ?? '')
        };
      })
      .filter((a) => a && a.username);
  }

  function ensureInitialized() {
    if (rootRef) return rootRef;
    return init();
  }

  function init() {
    if (typeof global.firebase === 'undefined' || typeof global.firebase.database !== 'function') {
      throw new Error(
        'Không thể tải Firebase SDK. Vui lòng kiểm tra kết nối Internet và thử tải lại trang.'
      );
    }

    const config = global.GOODDEEDS_FIREBASE_CONFIG;
    if (!isConfigValid(config)) {
      throw new Error(
        'Chưa cấu hình Firebase! Vui lòng mở file firebase-config.js và điền thông tin firebaseConfig (bao gồm databaseURL) từ Firebase Console.'
      );
    }

    if (!global.firebase.apps || global.firebase.apps.length === 0) {
      global.firebase.initializeApp(config);
    }

    db = global.firebase.database();
    rootRef = db.ref(ROOT_PATH);
    return rootRef;
  }

  async function ensureDefaultAdmin(defaultUsername, defaultPassword) {
    const ref = ensureInitialized().child('admins');
    try {
      const snap = await ref.once('value');
      const val = snap.val();
      if (!val || Object.keys(val).length === 0) {
        const defaultAdmin = {
          id: 'admin_default',
          username: defaultUsername,
          password: defaultPassword,
          role: 'admin',
          createdAt: new Date().toISOString()
        };
        await ref.child('admin_default').set(defaultAdmin);
      }
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể khởi tạo tài khoản quản trị trên Firebase.'));
    }
  }

  function subscribeAll(callbacks) {
    const root = ensureInitialized();
    const activitiesRef = root.child('activities');
    const registrationsRef = root.child('registrations');
    const profilesRef = root.child('profiles');
    const adminsRef = root.child('admins');
    const connectedRef = db.ref('.info/connected');

    const onActivities = (snap) => {
      callbacks.onActivities && callbacks.onActivities(snapshotToActivities(snap.val()));
    };
    const onRegistrations = (snap) => {
      callbacks.onRegistrations && callbacks.onRegistrations(snapshotToRegistrations(snap.val()));
    };
    const onProfiles = (snap) => {
      callbacks.onProfiles && callbacks.onProfiles(snapshotToProfilesMap(snap.val()));
    };
    const onAdmins = (snap) => {
      callbacks.onAdmins && callbacks.onAdmins(snapshotToAdmins(snap.val()));
    };
    const onConnected = (snap) => {
      callbacks.onConnectionChange && callbacks.onConnectionChange(Boolean(snap.val()));
    };
    const onErr = (err) => {
      callbacks.onError && callbacks.onError(mapFirebaseError(err));
    };

    activitiesRef.on('value', onActivities, onErr);
    registrationsRef.on('value', onRegistrations, onErr);
    profilesRef.on('value', onProfiles, onErr);
    adminsRef.on('value', onAdmins, onErr);
    connectedRef.on('value', onConnected);

    return function unsubscribe() {
      activitiesRef.off('value', onActivities);
      registrationsRef.off('value', onRegistrations);
      profilesRef.off('value', onProfiles);
      adminsRef.off('value', onAdmins);
      connectedRef.off('value', onConnected);
    };
  }

  async function saveActivity(activity) {
    const root = ensureInitialized();
    try {
      await root.child('activities').child(activity.id).set(activity);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể lưu hoạt động lên Firebase.'));
    }
  }

  async function updateActivity(id, patch) {
    const root = ensureInitialized();
    try {
      await root.child('activities').child(id).update(patch);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể cập nhật hoạt động trên Firebase.'));
    }
  }

  async function deleteActivityAndRegistrations(actId, regIds) {
    const root = ensureInitialized();
    const updates = {};
    updates[`activities/${actId}`] = null;
    for (const regId of regIds || []) {
      updates[`registrations/${regId}`] = null;
    }
    try {
      await root.update(updates);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể xóa hoạt động trên Firebase.'));
    }
  }

  async function saveRegistration(registration) {
    const root = ensureInitialized();
    try {
      await root.child('registrations').child(registration.id).set(registration);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể lưu đăng ký lên Firebase.'));
    }
  }

  async function updateRegistration(id, patch) {
    const root = ensureInitialized();
    try {
      await root.child('registrations').child(id).update(patch);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể cập nhật đăng ký trên Firebase.'));
    }
  }

  async function deleteRegistration(id) {
    const root = ensureInitialized();
    try {
      await root.child('registrations').child(id).remove();
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể xóa đăng ký trên Firebase.'));
    }
  }

  async function syncProfilesAndStats(profilesMap, summaryStats, options = {}) {
    const root = ensureInitialized();
    const updates = {};

    if (summaryStats) {
      updates['stats/summary'] = {
        ...summaryStats,
        updatedAt: new Date().toISOString()
      };
    }

    if (Array.isArray(options.keys)) {
      for (const key of options.keys) {
        const safeKey = toSafeKey(key);
        if (!safeKey) continue;
        updates[`profiles/${safeKey}`] = profilesMap[key] ? profilesMap[key] : null;
      }
    } else if (profilesMap && typeof profilesMap === 'object') {
      for (const [key, profile] of Object.entries(profilesMap)) {
        const safeKey = toSafeKey(key);
        if (!safeKey) continue;
        updates[`profiles/${safeKey}`] = profile;
      }
      if (Array.isArray(options.removeKeys)) {
        for (const key of options.removeKeys) {
          if (!profilesMap[key]) {
            const safeKey = toSafeKey(key);
            if (safeKey) updates[`profiles/${safeKey}`] = null;
          }
        }
      }
    }

    if (Object.keys(updates).length === 0) return;

    try {
      await root.update(updates);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể đồng bộ hồ sơ và thống kê lên Firebase.'));
    }
  }

  async function updateProfile(personKey, profileObj) {
    const root = ensureInitialized();
    const safeKey = toSafeKey(personKey);
    if (!safeKey) return;
    try {
      await root.child('profiles').child(safeKey).set(profileObj);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể cập nhật chỉ tiêu cá nhân lên Firebase.'));
    }
  }

  async function createAdminSession(sessionObj) {
    const root = ensureInitialized();
    try {
      await root.child('adminSessions').child(sessionObj.sessionId).set(sessionObj);
    } catch (err) {
      throw new Error(mapFirebaseError(err, 'Không thể lưu phiên đăng nhập quản trị trên Firebase.'));
    }
  }

  async function getAdminSession(sessionId) {
    if (!sessionId) return null;
    const root = ensureInitialized();
    try {
      const snap = await root.child('adminSessions').child(sessionId).once('value');
      return snap.val() || null;
    } catch (err) {
      return null;
    }
  }

  async function deleteAdminSession(sessionId) {
    if (!sessionId) return;
    const root = ensureInitialized();
    try {
      await root.child('adminSessions').child(sessionId).remove();
    } catch (err) {
      // Ignore cleanup errors on logout
    }
  }

  global.GoodDeedsStore = {
    CATEGORY_META
  };

  global.GoodDeedsFirebase = {
    init,
    toSafeKey,
    ensureDefaultAdmin,
    subscribeAll,
    saveActivity,
    updateActivity,
    deleteActivityAndRegistrations,
    saveRegistration,
    updateRegistration,
    deleteRegistration,
    syncProfilesAndStats,
    updateProfile,
    createAdminSession,
    getAdminSession,
    deleteAdminSession
  };
})(window);
