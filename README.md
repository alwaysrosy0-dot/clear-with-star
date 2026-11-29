# 나의 별 캘린더 ☆

카테고리별로 할 일을 정리하고, 별로 체크하고, 매일 아침 휴대폰으로 오늘 할 일 알림을 받는 웹앱이에요.

- **앱 화면**: GitHub Pages (무료)
- **로그인·일정 저장**: Firebase Authentication + Firestore (무료 Spark 요금제로 충분)
- **아침 알림 발송**: GitHub Actions 가 30분마다 확인해서 Web Push 로 보내요

링크를 받은 사람은 각자 가입해서 **같은 디자인을 자기 일정으로** 써요. 서로의 일정은 보이지 않아요.

---

## 처음 한 번만 하는 설정 (약 20분)

### 1. Firebase 프로젝트 만들기
1. https://console.firebase.google.com → **프로젝트 추가** (Google 애널리틱스는 꺼도 돼요)
2. 프로젝트 홈에서 **웹 앱 추가(</>)** → 이름 아무거나 → **등록**
3. 화면에 나오는 `firebaseConfig = { ... }` 안의 값들을 `config.js` 의 `firebaseConfig` 에 그대로 붙여 넣기

### 2. 로그인 켜기
1. 왼쪽 메뉴 **Authentication → 시작하기 → Sign-in method → 이메일/비밀번호 → 사용 설정 → 저장**
2. **Authentication → 설정 → 승인된 도메인 → 도메인 추가** → `내깃허브아이디.github.io` 추가

### 3. 데이터베이스 만들기
1. **Firestore Database → 데이터베이스 만들기** → 위치는 `asia-northeast3 (서울)` → **프로덕션 모드**
2. **규칙** 탭에 이 저장소의 `firestore.rules` 내용을 통째로 붙여 넣고 **게시**

### 4. 알림 키(VAPID) 만들기
컴퓨터에 Node.js 가 있다면 터미널에서:
```
npx web-push generate-vapid-keys
```
- **Public Key** → `config.js` 의 `vapidPublicKey` 에 넣기
- Public Key, Private Key 둘 다 → 6단계에서 GitHub Secrets 에 넣기
- ⚠️ Private Key 는 절대 `config.js` 나 다른 파일에 넣지 마세요

> Node.js 가 없으면 https://vapidkeys.com 같은 생성기를 써도 돼요.

### 5. 서비스 계정 키 받기 (알림 발송용)
1. Firebase **프로젝트 설정(⚙️) → 서비스 계정 → 새 비공개 키 생성** → JSON 파일이 다운로드돼요
2. 이 파일은 **저장소에 올리지 말고** 6단계 Secret 에만 넣으세요

### 6. GitHub 에 올리기
1. GitHub 에서 새 저장소 만들기 (예: `star-calendar`) → 이 폴더의 파일을 전부 올리기
   - `.github` 폴더도 꼭 함께 올려야 해요 (숨김 폴더라 빠지기 쉬워요)
2. 저장소 **Settings → Secrets and variables → Actions → New repository secret** 으로 4개 추가

   | 이름 | 값 |
   |---|---|
   | `FIREBASE_SERVICE_ACCOUNT` | 5단계 JSON 파일 내용 전체 |
   | `VAPID_PUBLIC_KEY` | Public Key |
   | `VAPID_PRIVATE_KEY` | Private Key |
   | `VAPID_SUBJECT` | `mailto:내이메일@example.com` |

3. **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**
4. 1~2분 뒤 `https://내깃허브아이디.github.io/star-calendar/` 에서 앱이 열려요

### 7. 아이폰에서 알림 켜기 (iOS 16.4 이상)
1. **사파리**로 앱 주소 열기 → 아래쪽 **공유 버튼 → 홈 화면에 추가**
2. 홈 화면의 **별 캘린더** 아이콘으로 열기 → 가입/로그인
   (홈 화면 앱은 사파리와 로그인 정보가 따로라서 한 번 더 로그인해야 해요)
3. **설정 → 알림 시간 고르기 → 이 기기에서 알림 켜기 → 허용**
4. **테스트 알림 보내기** 로 알림이 오는지 확인

### 8. 실제 발송 테스트
저장소 **Actions → 아침 알림 보내기 → Run workflow → "지금 바로 보내기" 체크 → Run**
→ 1분쯤 뒤 휴대폰에 오늘 할 일 알림이 와요.

---

## 알아두면 좋은 점
- **알림 시각**: Actions 는 30분마다 돌고 몇 분씩 늦어지기도 해서, 정한 시간보다 **최대 30~40분 늦게** 올 수 있어요. 정한 시간 뒤 3시간이 지나면 그날은 건너뛰어요.
- **60일 규칙**: 공개 저장소는 60일 동안 커밋이 없으면 GitHub 가 예약 실행을 멈춰요. Actions 탭에서 다시 **Enable** 하거나 아무 파일이나 조금 고쳐 커밋하면 돼요.
- **비공개 저장소**라면 Actions 무료 사용량(월 2,000분) 안에서 돌아가요. 공개 저장소는 무제한이에요.
- **다른 사람과 공유**: 앱 주소만 보내 주면 돼요. 각자 가입하면 빈 캘린더(예시 일정 포함)가 생기고, 일정은 서로 안 보여요.
- **알림 끄기**: 앱 설정에서 **끄기**. 기기를 바꾸면 새 기기에서 다시 켜 주세요.

## 파일 구성
```
index.html              앱 화면
styles.css              디자인 (차콜 + 빈티지 블루, 세리프 숫자)
app.js                  달력·할 일·카테고리·로그인·알림 켜기
config.js               ← Firebase 설정값과 VAPID Public Key 를 넣는 곳
sw.js                   서비스 워커 (푸시 수신, 오프라인 화면)
manifest.webmanifest    홈 화면 앱 정보
icons/                  앱 아이콘
firestore.rules         데이터 보안 규칙 (Firebase 콘솔에 붙여 넣기)
scripts/                알림 발송 스크립트
.github/workflows/      30분마다 발송 스크립트를 실행하는 설정
```
