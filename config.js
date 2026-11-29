// Firebase 웹 앱 설정값 — 공개되어도 괜찮은 값이에요. (데이터 보호는 Firestore 보안 규칙이 담당해요)
export const firebaseConfig = {
  apiKey: "AIzaSyDw9pZxSYzC4nl8qisk29Cdg575OG_pvBI",
  authDomain: "calendar--clear-with-star.firebaseapp.com",
  projectId: "calendar--clear-with-star",
  storageBucket: "calendar--clear-with-star.firebasestorage.app",
  messagingSenderId: "425099509512",
  appId: "1:425099509512:web:6e54993f1f7d211a12b6bd"
};

// 푸시 알림 공개 키(VAPID Public Key). 비공개 키는 GitHub Secrets 에만 있어요.
export const vapidPublicKey = "BI1UYnM5q6gcTlbMWA0d0QeCX8d3M4RySVdNpCAcl-vmKU894gUeT5GIYV_gAb0x5LVvwN2F7SQpAlYkO_sJWMU";
