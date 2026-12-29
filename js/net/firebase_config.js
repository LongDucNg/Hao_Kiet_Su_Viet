// Cấu hình Firebase Realtime Database + Anonymous Auth cho chế độ Đấu Online
// Hướng dẫn: Tạo dự án tại https://console.firebase.google.com -> bật Anonymous Auth & Realtime Database
// rồi điền thông số Web App của bạn vào đối tượng dưới đây và triển khai file database.rules.json.

export const FIREBASE_SDK_VERSION = '10.12.2';

export const FIREBASE_CONFIG = Object.freeze({
  apiKey: 'AIzaSyA7a-VuHX5IsbuGE3B3goHW5BzA1u-mOj8',
  authDomain: 'imperialartcard.firebaseapp.com',
  databaseURL: 'https://imperialartcard-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'imperialartcard',
  storageBucket: 'imperialartcard.firebasestorage.app',
  messagingSenderId: '776458055756',
  appId: '1:776458055756:web:3e7210eae8b6b5c52284e9'
});

export function isFirebaseConfigured(config = FIREBASE_CONFIG) {
  if (!config || typeof config !== 'object') return false;
  const required = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'];
  return required.every((key) => {
    const val = String(config[key] || '').trim();
    return val.length > 0 && !val.startsWith('YOUR_');
  });
}
