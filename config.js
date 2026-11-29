// ① Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) → "SDK 설정 및 구성"의 값을 그대로 붙여 넣으세요.
//    이 값들은 공개되어도 괜찮은 값이에요. (데이터 보호는 firestore.rules가 담당해요)
export const firebaseConfig = {
  apiKey: "여기에-apiKey",
  authDomain: "여기에-프로젝트ID.firebaseapp.com",
  projectId: "여기에-프로젝트ID",
  storageBucket: "여기에-프로젝트ID.appspot.com",
  messagingSenderId: "여기에-숫자",
  appId: "여기에-appId"
};

// ② `npx web-push generate-vapid-keys` 로 만든 키 중 Public Key 만 여기에 넣으세요.
//    Private Key 는 절대 여기에 넣지 말고 GitHub Secrets 에만 넣으세요.
export const vapidPublicKey = "여기에-VAPID-Public-Key";
