/**
 * Cấu hình kết nối Firebase Realtime Database cho GoodDeeds
 *
 * HƯỚNG DẪN:
 * 1. Tạo dự án trên https://console.firebase.google.com/ (gói Spark miễn phí)
 * 2. Bật Realtime Database -> sao chép URL (databaseURL)
 * 3. Vào Project Settings -> Your apps -> chọn Web (</>) để lấy firebaseConfig
 * 4. Thay thế các giá trị mẫu bên dưới bằng thông tin dự án Firebase của bạn
 */
window.GOODDEEDS_FIREBASE_CONFIG = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  databaseURL: 'https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID'
};
