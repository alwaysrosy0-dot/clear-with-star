import { firebaseConfig, vapidPublicKey } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, GoogleAuthProvider, signInWithPopup, deleteUser } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp, collection, getDocs, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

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
const GRIP = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>';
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
let notify = { enabled: false, time: '07:00', time2: '', tz: TZ };
let user = null, userRef = null, unsub = null;
let vy = now.getFullYear(), vm = now.getMonth(), sel = TK, addCat = null, editId = null, justId = null, lastDel = null, newColor = PAL[2];
const catOf = id => S.cats.find(c => c.id === id);
const mkey = () => `${vy}-${pad(vm + 1)}`;
const status = t => { $('#status').textContent = /^저장(됨|\s?중)/.test(t) ? '' : t; };

/* ---------- 저장 (Firestore, 한 번에 하나씩) ---------- */
let writing = false, again = false, wt = 0, dataUid = null;
function save() { clearTimeout(wt); wt = setTimeout(flush, 600); status('저장 중…'); }
async function flush() {
  if (!userRef || !user || dataUid !== user.uid) return;
  if (writing) { again = true; return; }
  writing = true;
  try { await setDoc(userRef, { cats: S.cats, tasks: S.tasks, events: S.events || [], sample: !!S.sample, prio: prio(), updatedAt: serverTimestamp() }, { merge: true }); status('저장됨'); }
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
  clearTimeout(wt); dataUid = null; S = { cats: [], tasks: [] }; guideShown = false; lastDoc = null;
  user = u; userRef = u ? doc(fs, 'users', u.uid) : null;
  $('#gate').hidden = !!u;
  if (!u) { S = { cats: [], tasks: [] }; $('#cmodal').hidden = true; consentShown = false; render(); return; }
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
      S = { cats: Array.isArray(d.cats) ? d.cats : [], tasks: Array.isArray(d.tasks) ? d.tasks : [], sample: !!d.sample, prio: Array.isArray(d.prio) ? d.prio : [null, null, null], events: Array.isArray(d.events) ? d.events : [] };
      if (d.notify) notify = { enabled: !!d.notify.enabled, time: d.notify.time || '07:00', time2: d.notify.time2 || '', tz: d.notify.tz || TZ };
    }
    dataUid = u.uid;
    if (!catOf(addCat)) addCat = S.cats[0] && S.cats[0].id;
    checkConsent(snap.exists() ? snap.data() : null);
    maybeGuide(snap.exists() ? snap.data() : {});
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
  $('#legend').innerHTML = S.cats.map(c => `<span class="lg" style="--c:${esc(c.color)}"><i></i><span>${esc(c.name)}</span></span>`).join('') + (S.sample ? '<span class="note">예시 일정이 들어 있어요 · 지우고 내 일정으로 채워 보세요</span>' : '');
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
    out.push(`<button class="cell${d.getMonth() !== vm ? ' out' : ''}${k === TK ? ' today' : ''}${k === sel ? ' sel' : ''}" data-k="${k}" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일"><span class="dn">${d.getDate()}</span>${evCellHTML(k, i % 7)}<div class="chips">${chips}${groups.length > 3 ? `<span class="more">+${groups.length - 3}</span>` : ''}</div></button>`);
  }
  $('#grid').innerHTML = out.join('');
}
function renderSheet() {
  const [y, m, d] = sel.split('-').map(Number), dt = new Date(y, m - 1, d);
  const ts = S.tasks.filter(t => t.date === sel), dn = ts.filter(t => t.done).length;
  $('#dt').innerHTML = `${m}월 ${d}일 <small>${WD[dt.getDay()]}요일${sel === TK ? ' · 오늘' : ''} · ${ts.length ? `${ts.length}개 중 ${dn}개 완료` : '할 일 없음'}</small><div class="bar"><i style="width:${ts.length ? dn / ts.length * 100 : 0}%"></i></div>`;
  const groups = S.cats.map(c => ({ c, ts: ts.filter(t => t.cat === c.id) })).filter(g => g.ts.length);
  $('#list').innerHTML = evSheetHTML(sel) + (groups.length ? groups.map(({ c, ts }) => `<div class="grp" style="--c:${esc(c.color)}"><div class="gh"><i></i>${esc(c.name)}<small>${ts.filter(t => t.done).length} / ${ts.length}</small></div>${ts.map(t => `<div class="task${t.done ? ' done' : ''}${t.id === justId ? ' just' : ''}" data-id="${esc(t.id)}"><button class="star" data-a="tog" aria-label="${t.done ? '완료 취소' : '완료'}" aria-pressed="${t.done}">${STAR}</button>${t.id === editId ? `<input class="tx-in" data-a="edit" value="${esc(t.text)}" aria-label="할 일 수정">` : `<button class="tx" data-a="ed">${esc(t.text)}${t.note ? `<small class="tn">${esc(t.note)}</small>` : ''}</button>`}${attBtn(t)}<button class="grip" type="button" tabindex="-1" aria-label="끌어서 순서 바꾸기">${GRIP}</button><button class="del" data-a="del" aria-label="삭제">×</button></div>${t.id === openId ? xtra(t) : ''}`).join('')}</div>`).join('')
    : (evsOn(sel).length ? '' : `<div class="empty"><b>A quiet day.</b>아래에서 할 일이나 일정을 추가해 보세요.</div>`));
  if (!catOf(addCat)) addCat = S.cats[0] && S.cats[0].id;
  $('#addCats').innerHTML = S.cats.map(c => `<button type="button" class="cp${c.id === addCat ? ' on' : ''}" data-c="${esc(c.id)}" style="--c:${esc(c.color)}"><i></i>${esc(c.name)}</button>`).join('') || '<span class="note">먼저 카테고리를 만들어 주세요</span>';
  justId = null;
  if (addMode === 'ev' && !editEvId && $('#evStart').dataset.for !== sel) { $('#evStart').value = sel; $('#evEnd').value = sel; $('#evStart').dataset.for = sel; }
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
  e.preventDefault(); if (addMode === 'ev') return; const v = $('#addIn').value.trim(); if (!v || !catOf(addCat)) return;
  S.sample = false;
  S.tasks.push({ id: uid(), date: sel, cat: addCat, text: v.slice(0, 200), done: false }); $('#addIn').value = ''; save(); render(); $('#addIn').focus();
});
function commitEdit(inp) { const t = S.tasks.find(x => x.id === editId); editId = null; if (t) { const v = inp.value.trim(); if (v) t.text = v.slice(0, 200); save(); } render(); }
$('#list').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, t = S.tasks.find(x => x.id === id); if (!t) return;
  if (S.sample) { S.sample = false; save(); renderLegend(); }
  if (attAction(b, t)) return;
  if (b.dataset.a === 'tog') { t.done = !t.done; if (t.done) justId = id; save(); render(); }
  else if (b.dataset.a === 'ed') { editId = id; renderSheet(); }
  else if (b.dataset.a === 'del') { const i = S.tasks.indexOf(t); S.tasks.splice(i, 1); lastDel = { t, i }; if (t.photos && t.photos.length) { const ps = [...t.photos]; clearTimeout(pendingPhotoDel.get(t.id)); pendingPhotoDel.set(t.id, setTimeout(() => { dropPhotos(ps); pendingPhotoDel.delete(t.id); }, 6000)); } save(); render(); toast(`‘${t.text}’ 삭제했어요`); }
});
$('#list').addEventListener('keydown', e => { if (e.target.dataset.a !== 'edit') return; if (e.key === 'Enter') { e.preventDefault(); commitEdit(e.target); } if (e.key === 'Escape') { editId = null; renderSheet(); } });
$('#list').addEventListener('focusout', e => { if (e.target.dataset.a === 'edit' && editId) commitEdit(e.target); });
let tt = 0;
function toast(m, undo = true) { $('#tMsg').textContent = m; $('#tUndo').hidden = !undo; $('#toast').classList.add('show'); clearTimeout(tt); tt = setTimeout(() => $('#toast').classList.remove('show'), 4500); }
$('#tUndo').onclick = () => { if (lastDel) { clearTimeout(pendingPhotoDel.get(lastDel.t.id)); pendingPhotoDel.delete(lastDel.t.id); S.tasks.splice(lastDel.i, 0, lastDel.t); lastDel = null; save(); render(); } $('#toast').classList.remove('show'); };

/* ---------- 카테고리 ---------- */
const swatches = (cur, attr) => PAL.map(p => `<button type="button" ${attr}="${p}" class="${p.toLowerCase() === String(cur).toLowerCase() ? 'on' : ''}" style="--c:${p}" aria-label="색 ${p}"></button>`).join('') + `<label>직접 고르기 <input type="color" ${attr}-x value="${esc(cur)}"></label>`;
function renderCats() {
  $('#cList').innerHTML = S.cats.map(c => `<div class="crow" data-id="${esc(c.id)}" style="--c:${esc(c.color)}"><div class="row"><button class="dot" data-a="open" aria-label="색 바꾸기"></button><input class="in" data-a="name" value="${esc(c.name)}" aria-label="카테고리 이름"><button class="cdel" data-a="del">삭제</button></div><div class="sw">${swatches(c.color, 'data-col')}</div></div>`).join('');
  $('#nDot').style.setProperty('--c', newColor); $('#nSw').innerHTML = swatches(newColor, 'data-ncol');
}
$('#catBtn').onclick = () => { if (S.sample) { S.sample = false; save(); renderLegend(); } renderCats(); $('#modal').hidden = false; };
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
  $('#nTime').value = notify.time; $('#nTime2').value = notify.time2 || ''; $('#n2Clear').hidden = !notify.time2;
  $('#nState').textContent = notify.enabled ? `켜짐 · 매일 ${nTimes()}` : '꺼짐';
  $('#nState').classList.toggle('on', notify.enabled);
  $('#iosHint').hidden = !(isIOS && !standalone);
}
function b64ToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function subId(endpoint) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)); return [...new Uint8Array(h)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); }
const nTimes = () => [notify.time, notify.time2].filter(Boolean).sort().join(' · ');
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
    notify = { enabled: true, time: $('#nTime').value || '07:00', time2: ($('#nTime2').value && $('#nTime2').value !== ($('#nTime').value || '07:00')) ? $('#nTime2').value : '', tz: TZ };
    await saveNotify(); renderNotify(); nMsg(`이 기기로 매일 ${nTimes()}에 알림이 와요`);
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
$('#nTime2').addEventListener('change', async () => { const v = $('#nTime2').value; notify.time2 = v && v !== notify.time ? v : ''; await saveNotify().catch(() => {}); renderNotify(); nMsg(notify.time2 ? `두 번째 알림을 ${notify.time2}로 정했어요` : '두 번째 알림을 껐어요'); });
$('#n2Clear').onclick = async () => { notify.time2 = ''; await saveNotify().catch(() => {}); renderNotify(); nMsg('두 번째 알림을 껐어요'); };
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

/* ---------- 개인정보 동의 · 탈퇴 ---------- */
const CONSENT_VER = 1;
let consent = null, consentShown = false;
const cItems = () => [...document.querySelectorAll('.cItem')];
const syncAll = () => { $('#cAll').checked = cItems().every(i => i.checked); $('#cYes').disabled = !($('#cReq').checked && $('#cAge').checked); };
$('#cAll').addEventListener('change', e => { cItems().forEach(i => { i.checked = e.target.checked; }); syncAll(); });
cItems().forEach(i => i.addEventListener('change', syncAll));
function checkConsent(d) {
  consent = d && d.consent ? d.consent : null;
  const ok = consent && consent.version >= CONSENT_VER && consent.required === true;
  if (!ok && !consentShown) { consentShown = true; cItems().forEach(i => { i.checked = false; }); syncAll(); $('#cmodal').hidden = false; }
  if (ok) { $('#cmodal').hidden = true; consentShown = false; }
  $('#sOpt').checked = !!(consent && consent.analytics);
}
$('#cYes').onclick = async () => {
  $('#cYes').disabled = true;
  try {
    await setDoc(userRef, { consent: { version: CONSENT_VER, required: true, age14: true, requiredAt: serverTimestamp(), analytics: $('#cOpt').checked, analyticsAt: serverTimestamp() } }, { merge: true });
    consent = { version: CONSENT_VER, required: true, analytics: $('#cOpt').checked };
    $('#cmodal').hidden = true; consentShown = false; $('#sOpt').checked = consent.analytics;
    maybeGuide();
  } catch (e) { $('#cYes').disabled = false; toast('저장하지 못했어요 · 다시 시도해 주세요', false); }
};
$('#cNo').onclick = async () => { $('#cmodal').hidden = true; consentShown = false; toast('동의해야 이용할 수 있어요', false); await signOut(auth); };
$('#sOpt').addEventListener('change', async e => {
  try { await setDoc(userRef, { consent: { analytics: e.target.checked, analyticsAt: serverTimestamp() } }, { merge: true }); nMsg(e.target.checked ? '선택 동의를 저장했어요' : '선택 동의를 철회했어요'); }
  catch (_) { e.target.checked = !e.target.checked; nMsg('저장하지 못했어요'); }
});
$('#delAcc').onclick = async () => {
  const b = $('#delAcc');
  if (!b.classList.contains('warn')) { b.classList.add('warn'); b.textContent = '모든 일정이 지워져요 · 한 번 더 누르면 탈퇴'; return; }
  b.disabled = true; b.textContent = '탈퇴 처리 중…';
  try {
    const u = auth.currentUser;
    if (unsub) { unsub(); unsub = null; }
    const subs = await getDocs(collection(fs, 'users', u.uid, 'subs'));
    for (const s of subs.docs) await deleteDoc(s.ref);
    const phs = await getDocs(collection(fs, 'users', u.uid, 'photos'));
    for (const s of phs.docs) await deleteDoc(s.ref);
    await deleteDoc(doc(fs, 'users', u.uid));
    try { const reg = swReg || await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (_) { }
    await deleteUser(u);
    $('#smodal').hidden = true; toast('탈퇴했어요 · 그동안 고마웠어요', false);
  } catch (e) {
    b.disabled = false; b.classList.remove('warn'); b.textContent = '회원 탈퇴';
    nMsg(e && e.code === 'auth/requires-recent-login' ? '보안을 위해 로그아웃 후 다시 로그인하고 탈퇴해 주세요 (일정은 이미 삭제됐어요)' : '탈퇴하지 못했어요 · 다시 시도해 주세요');
  }
};

/* ---------- 사진·링크 첨부 ---------- */
let openId = null, lightPid = null;
const photoCache = new Map(), photoLoading = new Set(), pendingPhotoDel = new Map();
const CLIP = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M20.5 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const attCount = t => (t.links ? t.links.length : 0) + (t.photos ? t.photos.length : 0);
function attBtn(t) { const n = attCount(t); return `<button class="att${n ? ' has' : ''}${t.id === openId ? ' on' : ''}" data-a="att" aria-label="사진·링크${n ? ` ${n}개` : ''}" aria-expanded="${t.id === openId}">${CLIP}${n ? `<b>${n}</b>` : ''}</button>`; }
function linkLabel(u) { try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname : '')).slice(0, 48); } catch (_) { return u.slice(0, 48); } }
function xtra(t) {
  const links = (t.links || []).map((l, i) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(linkLabel(l.url))}</a><button class="mini" data-a="lrm" data-i="${i}" aria-label="링크 삭제">×</button></li>`).join('');
  const photos = (t.photos || []).map(p => { const src = photoCache.get(p); if (!src) loadPhoto(p); return `<div class="ph"><button class="phb" data-a="ph" data-p="${esc(p)}" aria-label="사진 크게 보기">${src ? `<img src="${src}" alt="">` : '<span class="spin"></span>'}</button><button class="mini" data-a="prm" data-p="${esc(p)}" aria-label="사진 삭제">×</button></div>`; }).join('');
  const full = (t.photos || []).length >= 4;
  return `<div class="xtra" data-id="${esc(t.id)}">${photos ? `<div class="phs">${photos}</div>` : ''}${links ? `<ul class="lks">${links}</ul>` : ''}<form class="lform" data-a="lform"><input class="in" name="u" type="url" inputmode="url" placeholder="링크 붙여넣기 (https://…)" autocomplete="off"><button class="btn">추가</button></form><label class="btn phadd${full ? ' off' : ''}">${CLIP}<span>${full ? '사진은 4장까지' : '사진 추가'}</span><input type="file" accept="image/*" data-a="pfile" ${full ? 'disabled' : ''} hidden></label></div>`;
}
async function loadPhoto(pid) {
  if (photoLoading.has(pid) || !user) return; photoLoading.add(pid);
  try { const s = await getDoc(doc(fs, 'users', user.uid, 'photos', pid)); if (s.exists()) { photoCache.set(pid, s.data().data); document.querySelectorAll(`[data-p="${CSS.escape(pid)}"].phb`).forEach(b => { b.innerHTML = `<img src="${s.data().data}" alt="">`; }); } }
  catch (_) { } photoLoading.delete(pid);
}
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const go = (max, q) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
      let d = go(1280, .72); if (d.length > 700000) d = go(960, .6); if (d.length > 700000) d = go(720, .55);
      res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('read')); };
    img.src = url;
  });
}
async function addPhoto(t, file) {
  if ((t.photos || []).length >= 4) return;
  toast('사진 올리는 중…', false);
  try {
    const data = await shrink(file), pid = uid() + uid();
    await setDoc(doc(fs, 'users', user.uid, 'photos', pid), { data, task: t.id, createdAt: serverTimestamp() });
    photoCache.set(pid, data); t.photos = [...(t.photos || []), pid]; save(); renderSheet(); toast('사진을 추가했어요', false);
  } catch (e) { toast('사진을 올리지 못했어요 · 다른 사진으로 해 보세요', false); }
}
function dropPhotos(pids) { for (const p of pids) { photoCache.delete(p); if (user) deleteDoc(doc(fs, 'users', user.uid, 'photos', p)).catch(() => { }); } }
function attAction(b, t) {
  const a = b.dataset.a;
  if (a === 'att') { openId = openId === t.id ? null : t.id; renderSheet(); return true; }
  if (a === 'lrm') { t.links.splice(+b.dataset.i, 1); save(); render(); return true; }
  if (a === 'prm') { t.photos = t.photos.filter(p => p !== b.dataset.p); dropPhotos([b.dataset.p]); save(); render(); return true; }
  if (a === 'ph') { const src = photoCache.get(b.dataset.p); if (src) { $('#lbImg').src = src; $('#lightbox').hidden = false; } return true; }
  return false;
}
$('#list').addEventListener('submit', e => {
  const f = e.target.closest('.lform'); if (!f) return; e.preventDefault();
  const t = S.tasks.find(x => x.id === f.closest('[data-id]').dataset.id); let u = f.u.value.trim(); if (!t || !u) return;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { const x = new URL(u); if (!/^https?:$/.test(x.protocol) || !x.hostname.includes('.')) throw 0; } catch (_) { toast('링크 주소를 확인해 주세요', false); return; }
  t.links = [...(t.links || []), { url: u.slice(0, 500) }]; save(); render();
});
$('#list').addEventListener('change', e => {
  if (e.target.dataset.a !== 'pfile' || !e.target.files[0]) return;
  const t = S.tasks.find(x => x.id === e.target.closest('[data-id]').dataset.id); if (t) addPhoto(t, e.target.files[0]);
});
$('#lightbox').addEventListener('click', () => { $('#lightbox').hidden = true; });

/* ---------- 개발자 후원 ---------- */
$('#copyAcct').onclick = async () => {
  const t = '토스뱅크 1000-8336-2576';
  try { await navigator.clipboard.writeText(t); toast('계좌번호를 복사했어요 · 고마워요 ☆', false); }
  catch (_) { const r = document.createRange(); r.selectNodeContents($('#acct')); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); toast('계좌번호를 길게 눌러 복사해 주세요', false); }
};

/* ---------- 순서 바꾸기 (끌어서 이동) ---------- */
let drg = null;
$('#list').addEventListener('pointerdown', e => {
  const g = e.target.closest('.grip'); if (!g) return; e.preventDefault();
  const row = g.closest('.task'); drg = { row, grp: row.parentElement, moved: false };
  $('#list').classList.add('dragmode'); row.classList.add('dragging');
  try { g.setPointerCapture(e.pointerId); } catch (_) { }
});
$('#list').addEventListener('pointermove', e => {
  if (!drg) return; e.preventDefault();
  const sibs = [...drg.grp.querySelectorAll('.task')].filter(r => r !== drg.row);
  const after = sibs.find(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
  if (after) { if (drg.row.nextElementSibling !== after) { drg.grp.insertBefore(drg.row, after); drg.moved = true; } }
  else if (sibs.length && drg.grp.lastElementChild !== drg.row) { drg.grp.appendChild(drg.row); drg.moved = true; }
});
const endDrg = () => {
  if (!drg) return; const { grp, moved, row } = drg; row.classList.remove('dragging'); $('#list').classList.remove('dragmode'); drg = null;
  if (!moved) return;
  const ids = [...grp.querySelectorAll('.task')].map(r => r.dataset.id);
  const pos = S.tasks.map((t, i) => ids.includes(t.id) ? i : -1).filter(i => i >= 0);
  const moving = ids.map(id => S.tasks.find(t => t.id === id));
  pos.forEach((p, k) => { S.tasks[p] = moving[k]; });
  if (S.sample) { S.sample = false; renderLegend(); }
  save(); render();
};
$('#list').addEventListener('pointerup', endDrg);
$('#list').addEventListener('pointercancel', endDrg);

/* ---------- Prioritize ---------- */
let pOpen = null, pastOpen = false;
function prio() { if (!Array.isArray(S.prio)) S.prio = [null, null, null]; while (S.prio.length < 3) S.prio.push(null); return S.prio; }
const taskOf = id => S.tasks.find(t => t.id === id);
function fmtDate(k) { const [y, m, d] = k.split('-').map(Number), dt = new Date(y, m - 1, d); return `${m}월 ${d}일 (${WD[dt.getDay()]})`; }
const noteBox = t => `<textarea class="pnote" data-pn="${esc(t.id)}" rows="2" maxlength="1000" placeholder="세부 설명을 적어요">${esc(t.note || '')}</textarea>`;
function pItem(t) {
  const c = catOf(t.cat), r = prio().indexOf(t.id);
  return `<div class="pitem${t.done ? ' done' : ''}${pOpen === t.id ? ' open' : ''}" style="--c:${esc(c ? c.color : '#8a8a8e')}"><button class="prow" data-po="${esc(t.id)}"><i></i><span>${esc(t.text)}</span>${t.note ? '<em>메모</em>' : ''}${r >= 0 ? `<b class="pbadge">${r + 1}</b>` : ''}</button>${pOpen === t.id ? `<div class="pex">${noteBox(t)}<div class="pset">${[0, 1, 2].map(i => `<button class="btn${r === i ? ' acc' : ''}" data-ps="${i}" data-id="${esc(t.id)}">${i + 1}순위</button>`).join('')}</div></div>` : ''}</div>`;
}
function pBlock(arr) { const by = {}; arr.forEach(t => { (by[t.date] = by[t.date] || []).push(t); }); return Object.keys(by).map(k => `<div class="pday"><h5>${fmtDate(k)}${k === TK ? ' · Today' : ''}</h5>${by[k].map(pItem).join('')}</div>`).join(''); }
function renderPrio() {
  const P = prio();
  $('#pSlots').innerHTML = P.map((id, i) => {
    const t = id && taskOf(id), c = t && catOf(t.cat);
    return `<div class="pslot${t ? ' full' : ''}" style="--c:${esc(c ? c.color : '#8a8a8e')}"><div class="pnum">${i + 1}</div><div class="pbody">${t ? `<div class="ptop"><b>${esc(t.text)}</b><button class="mini" data-pr="${i}" aria-label="${i + 1}순위에서 빼기">×</button></div><small>${fmtDate(t.date)}${c ? ' · ' + esc(c.name) : ''}${t.done ? ' · 완료' : ''}</small>${noteBox(t)}` : `<span class="pempty">아래 목록에서 일정을 골라 ${i + 1}순위에 넣어 보세요</span>`}</div></div>`;
  }).join('');
  const sorted = [...S.tasks].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const up = sorted.filter(t => t.date >= TK), past = sorted.filter(t => t.date < TK);
  $('#pList').innerHTML = (up.length ? pBlock(up) : '<p class="pempty">앞으로의 일정이 없어요</p>') + (past.length ? `<details class="ppast"${pastOpen ? ' open' : ''}><summary>지난 일정 ${past.length}개</summary>${pBlock(past)}</details>` : '');
}
$('#prioBtn').onclick = () => { if (S.sample) { S.sample = false; save(); renderLegend(); } pOpen = null; renderPrio(); $('#pmodal').hidden = false; };
const closeP = () => { $('#pmodal').hidden = true; render(); };
$('#pClose').onclick = closeP;
$('#pmodal').addEventListener('click', e => {
  if (e.target.id === 'pmodal') { closeP(); return; }
  const o = e.target.closest('[data-po]'); if (o) { pOpen = pOpen === o.dataset.po ? null : o.dataset.po; renderPrio(); return; }
  const s = e.target.closest('[data-ps]');
  if (s) { const P = prio(), id = s.dataset.id, i = +s.dataset.ps; if (P[i] === id) P[i] = null; else { for (let k = 0; k < 3; k++) if (P[k] === id) P[k] = null; P[i] = id; } save(); renderPrio(); return; }
  const r = e.target.closest('[data-pr]'); if (r) { prio()[+r.dataset.pr] = null; save(); renderPrio(); }
});
$('#pmodal').addEventListener('input', e => {
  const id = e.target.dataset.pn; if (!id) return; const t = taskOf(id); if (!t) return;
  t.note = e.target.value.slice(0, 1000); save();
  document.querySelectorAll(`[data-pn="${CSS.escape(id)}"]`).forEach(x => { if (x !== e.target) x.value = t.note; });
});
$('#pList').addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('ppast')) pastOpen = e.target.open; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#pmodal').hidden) closeP(); });

/* ---------- 첫 사용 설명서 (한 번만) ---------- */
let lastDoc = null, guideShown = false;
const DEF_CATS = { c1: '공부', c2: '일', c3: '약속', c4: '나를 위한 시간' };
const catsUntouched = cats => Array.isArray(cats) && cats.length === 4 && cats.every(c => DEF_CATS[c.id] === c.name);
function maybeGuide(d) {
  if (d !== undefined) lastDoc = d;
  if (guideShown || !user || !$('#cmodal').hidden) return;
  const doc0 = lastDoc || {};
  if (doc0.guideSeen) return;
  if (!catsUntouched(doc0.cats || S.cats)) return;
  guideShown = true; $('#gmodal').hidden = false;
}
async function closeGuide(openCats) {
  $('#gmodal').hidden = true;
  if (userRef) setDoc(userRef, { guideSeen: true }, { merge: true }).catch(() => {});
  if (openCats) $('#catBtn').click();
}
$('#gStart').onclick = () => closeGuide(false);
$('#gCats').onclick = () => closeGuide(true);
$('#gmodal').addEventListener('click', e => { if (e.target.id === 'gmodal') closeGuide(false); });
$('#helpBtn').onclick = () => { $('#smodal').hidden = true; $('#gmodal').hidden = false; };

/* ---------- 일정 (밑줄 · 여러 날 · 반복) ---------- */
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
function evsOn(k) {
  return (S.events || []).map(ev => { const s = evOcc(ev, k); return s == null ? null : { ev, s, dur: evDur(ev) }; })
    .filter(Boolean).sort((a, b) => a.s - b.s || b.dur - a.dur || (a.ev.id < b.ev.id ? -1 : 1));
}
const REP = { none: '', daily: '매일', weekly: '매주', monthly: '매월', yearly: '매년' };
const md = n => { const d = new Date(n * 864e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
function evCellHTML(k, col) {
  const list = evsOn(k), x = DN(k);
  const pieces = list.slice(0, 2).map(o => {
    const c = catOf(o.ev.cat), first = x === o.s || col === 0, last = x === o.s + o.dur || col === 6;
    return `<span class="ev${first ? ' f' : ''}${last ? ' l' : ''}" style="--c:${esc(c ? c.color : '#8a8a8e')}"><span>${first ? esc(o.ev.title) : '&nbsp;'}</span></span>`;
  }).join('');
  return list.length ? `<div class="evl">${pieces}${list.length > 2 ? `<span class="more">+${list.length - 2}</span>` : ''}</div>` : '';
}
function evSheetHTML(k) {
  const list = evsOn(k); if (!list.length) return '';
  return `<div class="evs"><div class="evh">일정</div>${list.map(o => {
    const c = catOf(o.ev.cat), rng = o.dur ? `${md(o.s)} – ${md(o.s + o.dur)}` : '하루', rp = REP[o.ev.repeat || 'none'];
    return `<div class="evi${o.ev.id === editEvId ? ' on' : ''}" data-ev="${esc(o.ev.id)}" style="--c:${esc(c ? c.color : '#8a8a8e')}"><button class="evt" data-ea="edit"><span class="u">${esc(o.ev.title)}</span><small>${rng}${rp ? ' · ' + rp + ' 반복' : ''}${c ? ' · ' + esc(c.name) : ''}</small></button><button class="del" data-ea="del" aria-label="일정 삭제">×</button></div>`;
  }).join('')}</div>`;
}
let addMode = 'task', editEvId = null, lastEvDel = null;
function setMode(m) {
  addMode = m; document.querySelectorAll('#addMode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  $('#evf').hidden = m !== 'ev'; $('#addIn').placeholder = m === 'ev' ? '일정 이름을 적어요' : '할 일을 적어요';
  $('#addBtn').textContent = editEvId ? '수정' : '추가';
  if (m === 'ev' && !editEvId) { $('#evStart').value = sel; $('#evEnd').value = sel; }
}
function resetEvForm() { editEvId = null; $('#evRep').value = 'none'; $('#evUntil').value = ''; $('#evUntilL').hidden = true; $('#addIn').value = ''; setMode(addMode); }
$('#addMode').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; if (editEvId) resetEvForm(); setMode(b.dataset.m); $('#addIn').focus(); });
$('#evRep').addEventListener('change', () => { $('#evUntilL').hidden = $('#evRep').value === 'none'; });
$('#evStart').addEventListener('change', () => { if ($('#evEnd').value < $('#evStart').value) $('#evEnd').value = $('#evStart').value; });
$('#add').addEventListener('submit', e => {
  if (addMode !== 'ev') return;
  e.preventDefault(); e.stopImmediatePropagation();
  const v = $('#addIn').value.trim(); if (!v || !catOf(addCat)) return;
  const st = $('#evStart').value || sel; let en = $('#evEnd').value || st; if (en < st) en = st;
  const rep = $('#evRep').value, obj = { title: v.slice(0, 200), cat: addCat, start: st, end: en, repeat: rep, until: rep !== 'none' ? ($('#evUntil').value || '') : '' };
  if (!Array.isArray(S.events)) S.events = [];
  if (editEvId) { const ev = S.events.find(x => x.id === editEvId); if (ev) Object.assign(ev, obj); toast('일정을 수정했어요', false); }
  else S.events.push({ id: uid(), ...obj });
  S.sample = false; resetEvForm(); save(); render();
}, true);
$('#list').addEventListener('click', e => {
  const b = e.target.closest('[data-ea]'); if (!b) return; const id = b.closest('[data-ev]').dataset.ev, ev = (S.events || []).find(x => x.id === id); if (!ev) return;
  if (b.dataset.ea === 'edit') {
    editEvId = ev.id; addCat = ev.cat; setMode('ev');
    $('#addIn').value = ev.title; $('#evStart').value = ev.start; $('#evEnd').value = ev.end || ev.start; $('#evRep').value = ev.repeat || 'none'; $('#evUntil').value = ev.until || ''; $('#evUntilL').hidden = (ev.repeat || 'none') === 'none';
    renderSheet(); $('#addIn').focus();
  } else if (b.dataset.ea === 'del') {
    const i = S.events.indexOf(ev); S.events.splice(i, 1); lastDel = null; lastEvDel = { ev, i }; if (editEvId === ev.id) resetEvForm();
    save(); render(); toast(`‘${ev.title}’ 일정을 삭제했어요${ev.repeat && ev.repeat !== 'none' ? ' (반복 전체)' : ''}`);
  }
});
$('#list').addEventListener('click', e => { if (e.target.closest('[data-a="del"]')) lastEvDel = null; }, true);
$('#tUndo').addEventListener('click', () => { if (lastEvDel) { S.events.splice(lastEvDel.i, 0, lastEvDel.ev); lastEvDel = null; save(); render(); } });
setMode('task');

render();
