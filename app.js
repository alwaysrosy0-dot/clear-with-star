import { firebaseConfig, vapidPublicKey } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const fs = getFirestore(fb);

const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const uid = () => Math.random().toString(36).slice(2, 10);
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul';

/* 빈티지 잉크 팔레트 */
const PAL = ['#2b4c8c', '#4f7ca8', '#3f7f7a', '#7d9070', '#a39a4f', '#c9a23a', '#cf8a4a', '#b8613f', '#9c3d2e', '#c48b86', '#9a6a83', '#6a5675', '#7a7f8a', '#3a3836'];
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z"/></svg>';
const ministar = c => `<svg viewBox="0 0 24 24"><path fill="${c}" d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z"/></svg>`;
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['일', '월', '화', '수', '목', '금', '토'];

const now = new Date();
const TK = key(now.getFullYear(), now.getMonth(), now.getDate());
const addDays = n => { const d = new Date(now); d.setDate(d.getDate() + n); return key(d.getFullYear(), d.getMonth(), d.getDate()); };
function defaults() {
  const c = [{ id: 'c1', name: '공부', color: '#2b4c8c' }, { id: 'c2', name: '일', color: '#c9a23a' }, { id: 'c3', name: '약속', color: '#c48b86' }, { id: 'c4', name: '나를 위한 시간', color: '#7d9070' }];
  const t = [[0, 'c1', '과제 제출', true], [0, 'c1', '책 30쪽 읽기', false], [0, 'c3', '저녁 약속 7시', false], [1, 'c2', '회의 자료 정리', false], [1, 'c4', '운동 1시간', false], [3, 'c2', '주간 계획 세우기', false]];
  return { cats: c, tasks: t.map(([d, cat, text, done]) => ({ id: uid(), date: addDays(d), cat, text, done })), sample: true };
}

let S = { cats: [], tasks: [], sample: false };
let notify = { enabled: false, time: '07:00', tz: TZ };
let user = null, userRef = null, unsub = null;
let vy = now.getFullYear(), vm = now.getMonth(), sel = TK, addCat = null, editId = null, justId = null, lastDel = null, newColor = PAL[2];
const catOf = id => S.cats.find(c => c.id === id);
const mkey = () => `${vy}-${pad(vm + 1)}`;
const status = t => { $('#status').textContent = t; };

/* ---------- 저장 (Firestore, 한 번에 하나씩) ---------- */
let writing = false, again = false, wt = 0;
function save() { clearTimeout(wt); wt = setTimeout(flush, 600); status('저장 중…'); }
async function flush() {
  if (!userRef) return;
  if (writing) { again = true; return; }
  writing = true;
  try { await setDoc(userRef, { cats: S.cats, tasks: S.tasks, sample: !!S.sample, updatedAt: serverTimestamp() }, { merge: true }); status('저장됨'); }
  catch (e) { status('저장하지 못했어요 · 인터넷 연결을 확인해 주세요'); }
  writing = false; if (again) { again = false; flush(); }
}

/* ---------- 로그인 ---------- */
$('#googleBtn').onclick = async () => {
  $('#gmsg').textContent = '';
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (err) {
    if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') return;
    $('#gmsg').textContent = err.code === 'auth/popup-blocked' ? '팝업이 막혔어요 · 이메일로 로그인해 주세요' : '구글 로그인이 안 됐어요 · 이메일로 로그인해 주세요';
  }
};
let signup = false;
$('#modeBtn').onclick = () => { signup = !signup; $('#authBtn').textContent = signup ? '가입하기' : '로그인'; $('#modeBtn').textContent = signup ? '이미 계정이 있어요 · 로그인' : '처음이에요 · 가입하기'; $('#pw').autocomplete = signup ? 'new-password' : 'current-password'; $('#gmsg').textContent = ''; };
const authErr = c => ({
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요', 'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않아요', 'auth/user-not-found': '가입된 이메일이 아니에요',
  'auth/email-already-in-use': '이미 가입된 이메일이에요 · 로그인해 주세요', 'auth/weak-password': '비밀번호는 6자 이상이어야 해요', 'auth/invalid-email': '이메일 형식을 확인해 주세요',
  'auth/too-many-requests': '시도가 너무 많아요 · 잠시 후 다시 해 주세요', 'auth/network-request-failed': '인터넷 연결을 확인해 주세요'
}[c] || '문제가 생겼어요 · 다시 시도해 주세요');
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault(); const em = $('#email').value.trim(), pw = $('#pw').value;
  $('#authBtn').disabled = true; $('#gmsg').textContent = '';
  try { signup ? await createUserWithEmailAndPassword(auth, em, pw) : await signInWithEmailAndPassword(auth, em, pw); }
  catch (err) { $('#gmsg').textContent = authErr(err.code); }
  $('#authBtn').disabled = false;
});
$('#resetBtn').onclick = async () => {
  const em = $('#email').value.trim(); if (!em) { $('#gmsg').textContent = '이메일을 먼저 적어 주세요'; return; }
  try { await sendPasswordResetEmail(auth, em); $('#gmsg').textContent = '비밀번호 재설정 메일을 보냈어요'; } catch (err) { $('#gmsg').textContent = authErr(err.code); }
};

onAuthStateChanged(auth, u => {
  if (unsub) { unsub(); unsub = null; }
  user = u; userRef = u ? doc(fs, 'users', u.uid) : null;
  $('#gate').hidden = !!u;
  if (!u) { S = { cats: [], tasks: [] }; render(); return; }
  $('#who').textContent = u.email || '';
  status('불러오는 중…');
  const to = setTimeout(() => status('불러오는 데 시간이 걸리고 있어요 · 연결을 확인해 주세요'), 10000);
  unsub = onSnapshot(userRef, snap => {
    clearTimeout(to);
    if (snap.metadata.hasPendingWrites) return;
    if (!snap.exists()) {
      S = defaults();
      setDoc(userRef, { ...S, notify: { enabled: false, time: '07:00', tz: TZ }, createdAt: serverTimestamp() }, { merge: true }).catch(() => {});
    } else {
      const d = snap.data();
      S = { cats: Array.isArray(d.cats) ? d.cats : [], tasks: Array.isArray(d.tasks) ? d.tasks : [], sample: !!d.sample };
      if (d.notify) notify = { enabled: !!d.notify.enabled, time: d.notify.time || '07:00', tz: d.notify.tz || TZ };
    }
    if (!catOf(addCat)) addCat = S.cats[0] && S.cats[0].id;
    status('저장됨'); render(); renderNotify();
  }, () => { clearTimeout(to); status('일정을 불러오지 못했어요'); });
});

/* ---------- 화면 ---------- */
function render() { renderHead(); renderGrid(); renderSheet(); renderLegend(); }
function renderHead() {
  $('#yr').textContent = `${vy} · ${vm + 1}월`;
  $('#mt').innerHTML = `${MON[vm]}<i>.</i>`;
  const mt = S.tasks.filter(t => t.date.startsWith(mkey()));
  $('#ms').textContent = mt.length ? `이번 달 할 일 ${mt.length}개 중 ${mt.filter(t => t.done).length}개 완료` : '이번 달은 아직 비어 있어요';
}
function renderLegend() {
  $('#legend').innerHTML = S.cats.map(c => `<span class="lg" style="--c:${esc(c.color)}"><i></i>${esc(c.name)}</span>`).join('') + (S.sample ? '<span class="note">예시 일정이 들어 있어요 · 지우고 내 일정으로 채워 보세요</span>' : '');
}
function renderGrid() {
  const first = new Date(vy, vm, 1), wd = first.getDay(), dim = new Date(vy, vm + 1, 0).getDate();
  const rows = Math.ceil((wd + dim) / 7), out = [];
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(vy, vm, 1 - wd + i), k = key(d.getFullYear(), d.getMonth(), d.getDate());
    const ts = S.tasks.filter(t => t.date === k);
    const groups = S.cats.map(c => ({ c, ts: ts.filter(t => t.cat === c.id) })).filter(g => g.ts.length);
    const chips = groups.slice(0, 3).map(({ c, ts }) => {
      const dn = ts.filter(t => t.done).length, all = dn === ts.length;
      return `<span class="chip" style="--c:${esc(c.color)}"><i></i><span>${esc(c.name)}</span>${all ? ministar(esc(c.color)) : `<small>${dn}/${ts.length}</small>`}</span>`;
    }).join('');
    out.push(`<button class="cell${d.getMonth() !== vm ? ' out' : ''}${k === TK ? ' today' : ''}${k === sel ? ' sel' : ''}" data-k="${k}" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일"><span class="dn">${d.getDate()}</span><div class="chips">${chips}${groups.length > 3 ? `<span class="more">+${groups.length - 3}</span>` : ''}</div></button>`);
  }
  $('#grid').innerHTML = out.join('');
}
function renderSheet() {
  const [y, m, d] = sel.split('-').map(Number), dt = new Date(y, m - 1, d);
  const ts = S.tasks.filter(t => t.date === sel), dn = ts.filter(t => t.done).length;
  $('#dt').innerHTML = `${m}월 ${d}일 <small>${WD[dt.getDay()]}요일${sel === TK ? ' · 오늘' : ''} · ${ts.length ? `${ts.length}개 중 ${dn}개 완료` : '할 일 없음'}</small><div class="bar"><i style="width:${ts.length ? dn / ts.length * 100 : 0}%"></i></div>`;
  const groups = S.cats.map(c => ({ c, ts: ts.filter(t => t.cat === c.id) })).filter(g => g.ts.length);
  $('#list').innerHTML = groups.length ? groups.map(({ c, ts }) => `<div class="grp" style="--c:${esc(c.color)}"><div class="gh"><i></i>${esc(c.name)}<small>${ts.filter(t => t.done).length} / ${ts.length}</small></div>${ts.map(t => `<div class="task${t.done ? ' done' : ''}${t.id === justId ? ' just' : ''}" data-id="${esc(t.id)}"><button class="star" data-a="tog" aria-label="${t.done ? '완료 취소' : '완료'}" aria-pressed="${t.done}">${STAR}</button>${t.id === editId ? `<input class="tx-in" data-a="edit" value="${esc(t.text)}" aria-label="할 일 수정">` : `<button class="tx" data-a="ed">${esc(t.text)}</button>`}<button class="del" data-a="del" aria-label="삭제">×</button></div>`).join('')}</div>`).join('')
    : `<div class="empty"><b>A quiet day.</b>아래에서 할 일을 추가해 보세요.</div>`;
  if (!catOf(addCat)) addCat = S.cats[0] && S.cats[0].id;
  $('#addCats').innerHTML = S.cats.map(c => `<button type="button" class="cp${c.id === addCat ? ' on' : ''}" data-c="${esc(c.id)}" style="--c:${esc(c.color)}"><i></i>${esc(c.name)}</button>`).join('') || '<span class="note">먼저 카테고리를 만들어 주세요</span>';
  justId = null;
  const ei = $('.tx-in'); if (ei) { ei.focus(); ei.select(); }
}

/* ---------- 달력·할 일 ---------- */
$('#grid').addEventListener('click', e => {
  const c = e.target.closest('.cell'); if (!c) return; sel = c.dataset.k; editId = null;
  const [y, m] = sel.split('-').map(Number); if (y !== vy || m - 1 !== vm) { vy = y; vm = m - 1; }
  document.body.classList.add('open'); render();
});
const closeSheet = () => document.body.classList.remove('open');
$('#close').onclick = closeSheet; $('#scrim').onclick = closeSheet;
$('#prev').onclick = () => { vm--; if (vm < 0) { vm = 11; vy--; } render(); };
$('#next').onclick = () => { vm++; if (vm > 11) { vm = 0; vy++; } render(); };
$('#today').onclick = () => { vy = now.getFullYear(); vm = now.getMonth(); sel = TK; render(); };
$('#addCats').addEventListener('click', e => { const b = e.target.closest('.cp'); if (b) { addCat = b.dataset.c; renderSheet(); $('#addIn').focus(); } });
$('#add').addEventListener('submit', e => {
  e.preventDefault(); const v = $('#addIn').value.trim(); if (!v || !catOf(addCat)) return;
  S.sample = false;
  S.tasks.push({ id: uid(), date: sel, cat: addCat, text: v.slice(0, 200), done: false }); $('#addIn').value = ''; save(); render(); $('#addIn').focus();
});
function commitEdit(inp) { const t = S.tasks.find(x => x.id === editId); editId = null; if (t) { const v = inp.value.trim(); if (v) t.text = v.slice(0, 200); save(); } render(); }
$('#list').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('.task').dataset.id, t = S.tasks.find(x => x.id === id); if (!t) return;
  if (b.dataset.a === 'tog') { t.done = !t.done; if (t.done) justId = id; save(); render(); }
  else if (b.dataset.a === 'ed') { editId = id; renderSheet(); }
  else if (b.dataset.a === 'del') { const i = S.tasks.indexOf(t); S.tasks.splice(i, 1); lastDel = { t, i }; save(); render(); toast(`‘${t.text}’ 삭제했어요`); }
});
$('#list').addEventListener('keydown', e => { if (e.target.dataset.a !== 'edit') return; if (e.key === 'Enter') { e.preventDefault(); commitEdit(e.target); } if (e.key === 'Escape') { editId = null; renderSheet(); } });
$('#list').addEventListener('focusout', e => { if (e.target.dataset.a === 'edit' && editId) commitEdit(e.target); });
let tt = 0;
function toast(m, undo = true) { $('#tMsg').textContent = m; $('#tUndo').hidden = !undo; $('#toast').classList.add('show'); clearTimeout(tt); tt = setTimeout(() => $('#toast').classList.remove('show'), 4500); }
$('#tUndo').onclick = () => { if (lastDel) { S.tasks.splice(lastDel.i, 0, lastDel.t); lastDel = null; save(); render(); } $('#toast').classList.remove('show'); };

/* ---------- 카테고리 ---------- */
const swatches = (cur, attr) => PAL.map(p => `<button type="button" ${attr}="${p}" class="${p.toLowerCase() === String(cur).toLowerCase() ? 'on' : ''}" style="--c:${p}" aria-label="색 ${p}"></button>`).join('') + `<label>직접 고르기 <input type="color" ${attr}-x value="${esc(cur)}"></label>`;
function renderCats() {
  $('#cList').innerHTML = S.cats.map(c => `<div class="crow" data-id="${esc(c.id)}" style="--c:${esc(c.color)}"><div class="row"><button class="dot" data-a="open" aria-label="색 바꾸기"></button><input class="in" data-a="name" value="${esc(c.name)}" aria-label="카테고리 이름"><button class="cdel" data-a="del">삭제</button></div><div class="sw">${swatches(c.color, 'data-col')}</div></div>`).join('');
  $('#nDot').style.setProperty('--c', newColor); $('#nSw').innerHTML = swatches(newColor, 'data-ncol');
}
$('#catBtn').onclick = () => { renderCats(); $('#modal').hidden = false; };
const closeM = () => { $('#modal').hidden = true; render(); };
$('#mClose').onclick = closeM;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeM(); });
const setCol = (row, col) => { const c = catOf(row.dataset.id); if (!c) return; c.color = col; save(); row.style.setProperty('--c', col); row.querySelectorAll('[data-col]').forEach(b => b.classList.toggle('on', b.dataset.col === col)); };
$('#cList').addEventListener('click', e => {
  const row = e.target.closest('.crow'); if (!row) return; const a = e.target.closest('[data-a]'), col = e.target.closest('[data-col]');
  if (col) { setCol(row, col.dataset.col); return; }
  if (!a) return;
  if (a.dataset.a === 'open') row.classList.toggle('open');
  if (a.dataset.a === 'del') {
    const n = S.tasks.filter(t => t.cat === row.dataset.id).length;
    if (!a.classList.contains('warn')) { a.classList.add('warn'); a.textContent = n ? `할 일 ${n}개도 삭제 · 확인` : '정말 삭제'; return; }
    S.cats = S.cats.filter(c => c.id !== row.dataset.id); S.tasks = S.tasks.filter(t => t.cat !== row.dataset.id); save(); renderCats();
  }
});
$('#cList').addEventListener('input', e => {
  const row = e.target.closest('.crow'); if (!row) return;
  if (e.target.dataset.a === 'name') { const c = catOf(row.dataset.id); if (c) { c.name = e.target.value.slice(0, 24) || '이름 없음'; save(); } }
  if (e.target.hasAttribute('data-col-x')) setCol(row, e.target.value);
});
$('#nSw').addEventListener('click', e => { const b = e.target.closest('[data-ncol]'); if (b) { newColor = b.dataset.ncol; renderCats(); } });
$('#nSw').addEventListener('input', e => { if (e.target.hasAttribute('data-ncol-x')) { newColor = e.target.value; $('#nDot').style.setProperty('--c', newColor); } });
const addCategory = () => { const v = $('#nName').value.trim(); if (!v) return $('#nName').focus(); const c = { id: uid(), name: v.slice(0, 24), color: newColor }; S.cats.push(c); addCat = c.id; $('#nName').value = ''; newColor = PAL[(PAL.indexOf(newColor) + 3) % PAL.length] || PAL[0]; save(); renderCats(); $('#nName').focus(); };
$('#nAdd').onclick = addCategory;
$('#nName').addEventListener('keydown', e => { if (e.key === 'Enter') addCategory(); });

/* ---------- 알림 ---------- */
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
const nMsg = t => { $('#nMsg').textContent = t; };
function renderNotify() {
  $('#nTime').value = notify.time;
  $('#nState').textContent = notify.enabled ? `켜짐 · 매일 ${notify.time}` : '꺼짐';
  $('#nState').classList.toggle('on', notify.enabled);
  $('#iosHint').hidden = !(isIOS && !standalone);
}
function b64ToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function subId(endpoint) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)); return [...new Uint8Array(h)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); }
async function saveNotify() { if (userRef) await setDoc(userRef, { notify: { ...notify, tz: TZ } }, { merge: true }); }

$('#setBtn').onclick = () => { renderNotify(); nMsg(''); $('#smodal').hidden = false; };
$('#sClose').onclick = () => { $('#smodal').hidden = true; };
$('#smodal').addEventListener('click', e => { if (e.target.id === 'smodal') $('#smodal').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeM(); $('#smodal').hidden = true; } });

$('#nOn').onclick = async () => {
  if (isIOS && !standalone) { nMsg('홈 화면에 추가한 앱에서 켜 주세요'); return; }
  if (!pushOK) { nMsg('이 브라우저는 푸시 알림을 지원하지 않아요'); return; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { nMsg('알림 권한이 꺼져 있어요 · 설정 앱에서 허용해 주세요'); return; }
    const reg = swReg || await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidPublicKey) });
    const id = await subId(sub.endpoint);
    await setDoc(doc(fs, 'users', user.uid, 'subs', id), { sub: sub.toJSON(), ua: navigator.userAgent.slice(0, 160), createdAt: serverTimestamp() });
    notify = { enabled: true, time: $('#nTime').value || '07:00', tz: TZ };
    await saveNotify(); renderNotify(); nMsg(`이 기기로 매일 ${notify.time}에 알림이 와요`);
  } catch (e) { nMsg('알림을 켜지 못했어요 · ' + (e && e.message ? e.message : '다시 시도해 주세요')); }
};
$('#nOff').onclick = async () => {
  try {
    const reg = swReg || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { await deleteDoc(doc(fs, 'users', user.uid, 'subs', await subId(sub.endpoint))).catch(() => {}); await sub.unsubscribe(); }
  } catch (e) { }
  notify.enabled = false; await saveNotify().catch(() => {}); renderNotify(); nMsg('이 기기의 알림을 껐어요');
};
$('#nTime').addEventListener('change', async () => { notify.time = $('#nTime').value || '07:00'; await saveNotify().catch(() => {}); renderNotify(); nMsg(`알림 시간을 ${notify.time}로 바꿨어요`); });
$('#nTest').onclick = async () => {
  try {
    if (Notification.permission !== 'granted') { nMsg('먼저 알림을 켜 주세요'); return; }
    const reg = swReg || await navigator.serviceWorker.ready;
    const ts = S.tasks.filter(t => t.date === TK);
    await reg.showNotification('테스트 알림 ☆', { body: ts.length ? `오늘 할 일 ${ts.length}개가 있어요` : '알림이 잘 와요!', icon: 'icon-192.png', tag: 'test' });
    nMsg('테스트 알림을 보냈어요');
  } catch (e) { nMsg('테스트 알림을 보내지 못했어요'); }
};
$('#logout').onclick = async () => { $('#smodal').hidden = true; await signOut(auth); };

render();
