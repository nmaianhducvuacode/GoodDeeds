/**
 * GoodDeeds — Dữ liệu mẫu & Quản lý lưu trữ cục bộ (LocalStorage)
 */
(function (global) {
  const STORAGE_KEY = 'gooddeeds_data_v1';

  const CATEGORY_META = {
    'Môi trường': { badgeClass: 'badge-green', color: '#10b981' },
    'Hỗ trợ học tập': { badgeClass: 'badge-sky', color: '#0ea5e9' },
    'Cộng đồng': { badgeClass: 'badge-amber', color: '#f59e0b' },
    'Sự kiện trường': { badgeClass: 'badge-violet', color: '#8b5cf6' },
    'Sức khỏe & Hiến máu': { badgeClass: 'badge-rose', color: '#f43f5e' }
  };

  const DEFAULT_DATA = {
    activities: [
      {
        id: 'act-1',
        title: 'Chủ nhật Xanh — Phân loại rác & Trồng cây sân trường',
        category: 'Môi trường',
        organizer: 'CLB Môi Trường Xanh',
        date: '2026-12-06',
        startTime: '07:30',
        endTime: '11:30',
        location: 'Sân trung tâm & Vườn thực vật nhà B',
        capacity: 30,
        volunteerHours: 4,
        description:
          'Cùng nhau dọn dẹp khuôn viên, đặt thêm 15 thùng phân loại rác tái chế tại các dãy giảng đường và trồng mới 40 cây xanh bóng mát. Ban tổ chức chuẩn bị sẵn găng tay, dụng cụ và nước uống.',
        isClosed: false,
        createdAt: '2026-11-20T08:00:00Z'
      },
      {
        id: 'act-2',
        title: 'Gia sư 0 đồng — Ôn tập cuối kỳ cho học sinh vùng ven',
        category: 'Hỗ trợ học tập',
        organizer: 'Đội Sinh Viên Tình Nguyện',
        date: '2026-12-12',
        startTime: '13:30',
        endTime: '17:00',
        location: 'Phòng tự học Tầng 2 — Thư viện Trường',
        capacity: 20,
        volunteerHours: 3.5,
        description:
          'Kèm cặp môn Toán, Tiếng Anh và Tin học cơ bản cho các em học sinh THCS gần khu vực trường trước kỳ thi học kỳ I. Mỗi tình nguyện viên phụ trách nhóm nhỏ 2–3 em.',
        isClosed: false,
        createdAt: '2026-11-21T09:30:00Z'
      },
      {
        id: 'act-3',
        title: 'Giọt Hồng Học Đường — Ngày hội Hiến máu nhân đạo',
        category: 'Sức khỏe & Hiến máu',
        organizer: 'Hội Chữ Thập Đỏ Trường',
        date: '2026-12-15',
        startTime: '07:00',
        endTime: '12:00',
        location: 'Hội trường lớn A1',
        capacity: 25,
        volunteerHours: 5,
        description:
          'Hỗ trợ hướng dẫn người tham gia điền phiếu khám sàng lọc, điều phối khu vực nghỉ ngơi, phát sữa và quà lưu niệm cho sinh viên, giảng viên tham gia hiến máu.',
        isClosed: false,
        createdAt: '2026-11-22T10:15:00Z'
      },
      {
        id: 'act-4',
        title: 'Tủ sách Chia sẻ — Quyên góp & Gửi tặng sách cũ',
        category: 'Cộng đồng',
        organizer: 'CLB Sách & Hành Động',
        date: '2026-11-18',
        startTime: '08:00',
        endTime: '12:00',
        location: 'Sảnh nhà C & Điểm trường Tiểu học Hòa Bình',
        capacity: 15,
        volunteerHours: 4,
        description:
          'Tiếp nhận, phân loại, bọc bìa và đóng thùng hơn 600 đầu sách giáo khoa, truyện thiếu nhi do sinh viên quyên góp để trao tặng thư viện điểm trường khó khăn.',
        isClosed: true,
        createdAt: '2026-11-10T07:45:00Z'
      },
      {
        id: 'act-5',
        title: 'Đón tiếp Tân sinh viên & Hướng dẫn nhập học đợt bổ sung',
        category: 'Sự kiện trường',
        organizer: 'Ban Công tác Sinh viên',
        date: '2026-11-12',
        startTime: '07:30',
        endTime: '11:30',
        location: 'Cổng chính & Khu vực Ghi danh',
        capacity: 18,
        volunteerHours: 4,
        description:
          'Hướng dẫn sơ đồ phòng học, giải đáp thắc mắc về thẻ sinh viên, ký túc xá và kết nối tân sinh viên với các CLB trong trường.',
        isClosed: true,
        createdAt: '2026-11-05T08:00:00Z'
      }
    ],
    registrations: [
      {
        id: 'reg-1',
        activityId: 'act-4',
        fullName: 'Nguyễn Minh Anh',
        studentId: 'SV2024001',
        className: 'CNTT K19A',
        email: 'minhanh.nguyen@truong.edu.vn',
        phone: '0912345601',
        role: 'Điều phối',
        note: 'Phụ trách phân loại sách thiếu nhi',
        status: 'completed',
        hoursRecorded: 4,
        createdAt: '2026-11-12T09:10:00Z'
      },
      {
        id: 'reg-2',
        activityId: 'act-5',
        fullName: 'Nguyễn Minh Anh',
        studentId: 'SV2024001',
        className: 'CNTT K19A',
        email: 'minhanh.nguyen@truong.edu.vn',
        phone: '0912345601',
        role: 'Tình nguyện viên',
        note: 'Hỗ trợ bàn hướng dẫn ký túc xá',
        status: 'completed',
        hoursRecorded: 4,
        createdAt: '2026-11-06T14:20:00Z'
      },
      {
        id: 'reg-3',
        activityId: 'act-1',
        fullName: 'Nguyễn Minh Anh',
        studentId: 'SV2024001',
        className: 'CNTT K19A',
        email: 'minhanh.nguyen@truong.edu.vn',
        phone: '0912345601',
        role: 'Hậu cần',
        note: 'Đăng ký mang theo 2 xẻng nhỏ',
        status: 'registered',
        hoursRecorded: 0,
        createdAt: '2026-11-23T08:30:00Z'
      },
      {
        id: 'reg-4',
        activityId: 'act-4',
        fullName: 'Trần Gia Huy',
        studentId: 'SV2024018',
        className: 'Kinh tế K19B',
        email: 'giahuy.tran@truong.edu.vn',
        phone: '0987654312',
        role: 'Hậu cần',
        note: 'Có xe máy hỗ trợ vận chuyển thùng sách',
        status: 'completed',
        hoursRecorded: 4.5,
        createdAt: '2026-11-13T10:00:00Z'
      },
      {
        id: 'reg-5',
        activityId: 'act-5',
        fullName: 'Trần Gia Huy',
        studentId: 'SV2024018',
        className: 'Kinh tế K19B',
        email: 'giahuy.tran@truong.edu.vn',
        phone: '0987654312',
        role: 'Điều phối',
        note: '',
        status: 'completed',
        hoursRecorded: 4,
        createdAt: '2026-11-07T11:15:00Z'
      },
      {
        id: 'reg-6',
        activityId: 'act-3',
        fullName: 'Trần Gia Huy',
        studentId: 'SV2024018',
        className: 'Kinh tế K19B',
        email: 'giahuy.tran@truong.edu.vn',
        phone: '0987654312',
        role: 'Điều phối',
        note: '',
        status: 'registered',
        hoursRecorded: 0,
        createdAt: '2026-11-24T15:00:00Z'
      },
      {
        id: 'reg-7',
        activityId: 'act-4',
        fullName: 'Lê Thảo Linh',
        studentId: 'SV2023089',
        className: 'Ngôn ngữ Anh K18',
        email: 'thaolinh.le@truong.edu.vn',
        phone: '0905123489',
        role: 'Truyền thông',
        note: 'Chụp ảnh & viết bài tổng kết',
        status: 'completed',
        hoursRecorded: 4,
        createdAt: '2026-11-14T16:40:00Z'
      },
      {
        id: 'reg-8',
        activityId: 'act-2',
        fullName: 'Lê Thảo Linh',
        studentId: 'SV2023089',
        className: 'Ngôn ngữ Anh K18',
        email: 'thaolinh.le@truong.edu.vn',
        phone: '0905123489',
        role: 'Chuyên môn',
        note: 'Kèm môn Tiếng Anh lớp 7–8',
        status: 'registered',
        hoursRecorded: 0,
        createdAt: '2026-11-25T09:10:00Z'
      },
      {
        id: 'reg-9',
        activityId: 'act-1',
        fullName: 'Phạm Quốc Bảo',
        studentId: 'SV2024052',
        className: 'Kỹ thuật Môi trường K19',
        email: 'quocbao.pham@truong.edu.vn',
        phone: '0938112233',
        role: 'Chuyên môn',
        note: 'Hướng dẫn quy trình ủ phân xanh',
        status: 'registered',
        hoursRecorded: 0,
        createdAt: '2026-11-25T11:20:00Z'
      },
      {
        id: 'reg-10',
        activityId: 'act-5',
        fullName: 'Võ Ngọc Khánh',
        studentId: 'SV2023114',
        className: 'Quản trị Kinh doanh K18',
        email: 'ngockhanh.vo@truong.edu.vn',
        phone: '0977889900',
        role: 'Truyền thông',
        note: '',
        status: 'completed',
        hoursRecorded: 4,
        createdAt: '2026-11-08T08:05:00Z'
      },
      {
        id: 'reg-11',
        activityId: 'act-3',
        fullName: 'Võ Ngọc Khánh',
        studentId: 'SV2023114',
        className: 'Quản trị Kinh doanh K18',
        email: 'ngockhanh.vo@truong.edu.vn',
        phone: '0977889900',
        role: 'Tình nguyện viên',
        note: '',
        status: 'registered',
        hoursRecorded: 0,
        createdAt: '2026-11-26T13:45:00Z'
      }
    ]
  };

  function cloneDefault() {
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = cloneDefault();
        save(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.activities) || !Array.isArray(parsed.registrations)) {
        const fresh = cloneDefault();
        save(fresh);
        return fresh;
      }
      return parsed;
    } catch (err) {
      return cloneDefault();
    }
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore storage quota errors gracefully
    }
  }

  function reset() {
    const fresh = cloneDefault();
    save(fresh);
    return fresh;
  }

  global.GoodDeedsStore = {
    CATEGORY_META,
    load,
    save,
    reset
  };
})(window);
