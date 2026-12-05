// 매일 아침 알림 발송 — GitHub Actions 가 30분마다 실행해요.
// 각 사용자가 정한 시간(현지 시각)이 지났고 오늘 아직 안 보냈으면 오늘 할 일을 푸시로 보내요.
import admin from 'firebase-admin';
import webpush from 'web-push';

const need = n => { const v = process.env[n]; if (!v) { console.error(`환경변수 ${n} 이(가) 없어요. GitHub Secrets 를 확인하세요.`); process.exit(1); } return v; };
const sa = JSON.parse(need('FIREBASE_SERVICE_ACCOUNT'));
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:noreply@example.com', need('VAPID_PUBLIC_KEY'), need('VAPID_PRIVATE_KEY'));

const FORCE = process.env.FORCE === 'true';   // 수동 실행 테스트: 시간과 상관없이 지금 보내기
const APP_URL = process.env.APP_URL || './';
const WINDOW_MIN = 180;                        // 정한 시간 이후 3시간 안에만 보냄 (Actions 지연 대비)

function localNow(tz) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
function shift(ymd, n) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

const DN = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const KD = n => new Date(n * 864e5).toISOString().slice(0, 10);
const evDur = ev => Math.max(0, Math.min(DN(ev.end || ev.start) - DN(ev.start), 62));
function evOcc(ev, k) {
  const s0 = DN(ev.start), dur = evDur(ev), x = DN(k), until = ev.until ? DN(ev.until) : Infinity, rep = ev.repeat || 'none';
  if (x < s0) return null;
  if (rep === 'none') return x <= s0 + dur ? s0 : null;
  const b = new Date(s0 * 864e5);
  for (let o = 0; o <= dur; o++) {
    const s = x - o; if (s < s0 || s > until) continue;
    if (rep === 'daily') return s;
    if (rep === 'weekly') { if ((s - s0) % 7 === 0) return s; continue; }
    const a = new Date(s * 864e5);
    if (rep === 'monthly' && a.getUTCDate() === b.getUTCDate()) return s;
    if (rep === 'yearly' && a.getUTCDate() === b.getUTCDate() && a.getUTCMonth() === b.getUTCMonth()) return s;
  }
  return null;
}

function buildMessage(data, today) {
  const evs = (Array.isArray(data.events) ? data.events : []).filter(ev => ev && ev.start && evOcc(ev, today) != null);
  const evLine = evs.length ? `일정 · ${evs.slice(0, 4).map(ev => clip(String(ev.title || ''), 20)).join(', ')}${evs.length > 4 ? ` 외 ${evs.length - 4}` : ''}` : '';
  const cats = Array.isArray(data.cats) ? data.cats : [];
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const todays = tasks.filter(t => t.date === today);
  const lines = [];
  for (const c of cats) {
    const ts = todays.filter(t => t.cat === c.id);
    if (!ts.length) continue;
    lines.push(`${clip(String(c.name), 12)} · ${ts.map(t => (t.done ? '★ ' : '☆ ') + clip(String(t.text), 24)).join(', ')}`);
  }
  const overdue = tasks.filter(t => !t.done && t.date < today && t.date >= shift(today, -7)).length;
  const tomorrow = tasks.filter(t => t.date === shift(today, 1)).length;
  const extra = [overdue ? `밀린 일 ${overdue}개` : '', tomorrow ? `내일 할 일 ${tomorrow}개` : ''].filter(Boolean).join(' · ');
  const left = todays.filter(t => !t.done).length;
  const title = todays.length ? `오늘 할 일 ${todays.length}개${left < todays.length ? ` · 남은 일 ${left}개` : ''} ☆` : '오늘은 등록된 할 일이 없어요 ☆';
  const body = todays.length ? [evLine, ...lines, extra].filter(Boolean).join('\n') : ([evLine, extra].filter(Boolean).join('\n') || '여유로운 하루 보내세요');
  return { title, body, url: APP_URL };
}

const users = await db.collection('users').where('notify.enabled', '==', true).get();
let sent = 0, skipped = 0, removed = 0;
for (const u of users.docs) {
  const d = u.data();
  const tz = (d.notify && d.notify.tz) || 'Asia/Seoul';
  const { date, min } = localNow(tz);
  const slots = [String((d.notify && d.notify.time) || '07:00'), String((d.notify && d.notify.time2) || '')];
  let slot = -1, timeStr = slots[0];
  for (let i = 0; i < 2; i++) {
    const t = slots[i]; if (!/^\d{1,2}:\d{2}$/.test(t) || (i === 1 && t === slots[0])) continue;
    const [hh, mm] = t.split(':').map(Number), target = hh * 60 + mm, key = `${date} ${t}`;
    if (min >= target && min < target + WINDOW_MIN && d.lastSent !== key && d.lastSent2 !== key) { slot = i; timeStr = t; break; }
  }
  const due = FORCE || slot >= 0;
  if (!due) { skipped++; continue; }

  const subs = await u.ref.collection('subs').get();
  if (subs.empty) { skipped++; continue; }
  const payload = JSON.stringify(buildMessage(d, date));
  let ok = false;
  for (const s of subs.docs) {
    try {
      await webpush.sendNotification(s.data().sub, payload, { TTL: 6 * 3600, urgency: 'high' });
      ok = true; sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { await s.ref.delete(); removed++; }   // 만료된 기기 정리
      else console.error('발송 실패', e.statusCode || '', e.body || e.message);
    }
  }
  if (ok && !FORCE) await u.ref.set({ [slot === 1 ? 'lastSent2' : 'lastSent']: `${date} ${timeStr}` }, { merge: true });
}
console.log(`완료 · 보냄 ${sent} · 대상 아님 ${skipped} · 만료 기기 정리 ${removed}`);
process.exit(0);
