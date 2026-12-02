// 설정·백업: JSON 내보내기/가져오기(미리보기 + 덮어쓰기 확인), CSV 내보내기, 30일 지나면 지갑 위 쪽지로 백업 권유.
import { store } from './store.js';
import { makeDialog } from './dialog.js';
import { $, esc, todayStr, won } from './util.js';
import { env } from './env.js';

const KEY = 'wallet.backup';            // { last: ISO, seen: ISO, snooze: ISO }  — 가계부 데이터와 따로 저장(가져와도 유지)
export const NAG_DAYS = 30, SNOOZE_DAYS = 7, MAX_FILE = 50 * 1024 * 1024;
const DAY = 86400000;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* 저장 공간 부족 */ } };
const num = n => Math.round(n).toLocaleString('ko-KR');

// 마지막 백업(없으면 처음 쓴 날)부터 며칠이 지났는지, 쪽지를 띄울 때인지
export function backupInfo(now = Date.now()) {
  const b = read(); if (!b.seen) { b.seen = new Date(now).toISOString(); write(b); }
  const base = Date.parse(b.last || b.seen), days = Math.max(0, Math.floor((now - base) / DAY));
  const snoozed = b.snooze && Date.parse(b.snooze) > now;
  const hasData = store.all().length > 0 && !store.isSample();   // 샘플 데이터나 빈 지갑은 권유하지 않는다
  return { last: b.last || '', days, never: !b.last, due: hasData && days >= NAG_DAYS && !snoozed };
}
const markBackedUp = () => { const b = read(); b.last = new Date().toISOString(); delete b.snooze; write(b); };
const snooze = () => { const b = read(); b.snooze = new Date(Date.now() + SNOOZE_DAYS * DAY).toISOString(); write(b); };

function download(name, text, type) {
  const blob = new Blob([text], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportJson() {
  const data = store.exportState();
  const out = { app: 'wallet-diary', format: 1, exportedAt: new Date().toISOString(), data };
  download(`wallet-diary-backup-${todayStr()}.json`, JSON.stringify(out), 'application/json');
  markBackedUp();
}

// CSV: 엑셀에서 한글이 깨지지 않게 BOM을 붙이고, =+-@ 로 시작하는 글자는 수식으로 실행되지 않게 막는다.
const CSV_HEAD = ['날짜', '시간', '구분', '금액', '카테고리', '결제수단', '사용처', '메모', '고정지출', '기분'];
const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(txs = store.all(), methodName = id => store.methodName(id)) {
  const rows = [...txs].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).map(t =>
    [t.date, t.time || '', t.type, t.amount, t.category, methodName(t.payment), t.store || '', t.memo || '', t.fixed ? 'Y' : '', t.mood && t.mood !== '없음' ? t.mood : ''].map((v, i) => (i === 3 ? v : cell(v))).join(','));
  return '﻿' + [CSV_HEAD.join(','), ...rows].join('\r\n') + '\r\n';
}
export const exportCsv = () => download(`wallet-diary-${todayStr()}.csv`, toCsv(), 'text/csv;charset=utf-8');

// 가져올 파일 검사: 형식이 틀리면 거절하고, 거래 중 깨진 것은 빼고 몇 건 뺐는지 알려 준다.
export function parseBackup(text) {
  let obj; try { obj = JSON.parse(text); } catch { return { error: 'JSON 파일이 아니에요. 이 앱에서 내보낸 백업 파일을 골라 주세요.' }; }
  const data = obj && typeof obj === 'object' && obj.data && typeof obj.data === 'object' ? obj.data : obj;
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.txs)) return { error: '지갑 가계부 백업 파일이 아니에요. (거래 목록을 찾지 못했어요)' };
  if (data.v !== undefined && data.v !== 1) return { error: `지원하지 않는 백업 버전이에요. (v${esc(data.v)})` };
  const okTx = t => t && typeof t === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && (t.type === '수입' || t.type === '지출') && Number.isFinite(+t.amount) && +t.amount >= 0;
  const txs = data.txs.filter(okTx).map(t => ({ ...t, amount: Math.round(+t.amount) })), dropped = data.txs.length - txs.length;
  const arr = v => (Array.isArray(v) ? v : []), objv = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const clean = { ...data, v: 1, txs, cards: arr(data.cards).length ? data.cards : undefined, recurring: arr(data.recurring), recDone: arr(data.recDone), goals: arr(data.goals),
    subChecks: objv(data.subChecks), shop: arr(data.shop), pledges: objv(data.pledges), scanDrafts: arr(data.scanDrafts), profile: objv(data.profile) };
  if (!clean.cards) delete clean.cards;
  const dates = txs.map(t => t.date).sort();
  return { data: clean, dropped, exportedAt: obj.exportedAt || '', summary: {
    count: txs.length, from: dates[0] || '', to: dates[dates.length - 1] || '', goals: clean.goals.length, fixed: clean.recurring.length,
    shop: clean.shop.length, pledges: Object.keys(clean.pledges).length, sample: !!clean.sample } };
}

const fmtDate = iso => (iso ? iso.slice(0, 10) : '');

export function initBackup(ctx) {
  const dialog = makeDialog(ctx);
  const desk = $('#desk');
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', () => { installEvt = null; });
  window.addEventListener('wallet-save-failed', () => {
    if (document.querySelector('.pop-host')) return;
    dialog(`<h3>저장 공간이 가득 찼어요</h3><p class="bk-p">방금 한 변경이 브라우저에 저장되지 못했어요. 지금 백업 파일을 받아 두고, 오래된 영수증 사진이 있는 거래를 정리해 주세요.</p>
      <div class="pop-row"><button class="pop-go" data-act="json">지금 백업</button><button data-close>닫기</button></div>`, (pop) => { pop.querySelector('[data-act=json]').onclick = () => { exportJson(); paintNag(); }; });
  });

  // ── 30일 지나면 지갑 위에 놓이는 작은 쪽지 ──
  const nag = document.createElement('aside'); nag.className = 'bk-nag'; nag.hidden = true; nag.setAttribute('role', 'status');
  desk.appendChild(nag);
  function paintNag() {
    const i = backupInfo();
    nag.hidden = !i.due; document.body.classList.toggle('has-nag', i.due);
    if (!i.due) return;
    nag.innerHTML = `<b>${i.never ? `쓰기 시작한 지 ${i.days}일, 아직 백업이 없어요` : `마지막 백업 후 ${i.days}일이 지났어요`}</b>
      <span>브라우저 데이터를 지우면 가계부도 사라져요.</span><div><button type="button" data-go>지금 백업</button><button type="button" data-later>나중에</button></div>`;
    nag.querySelector('[data-go]').onclick = () => { exportJson(); paintNag(); };
    nag.querySelector('[data-later]').onclick = () => { snooze(); paintNag(); };
  }
  store.subscribe(paintNag); paintNag();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paintNag(); });

  // ── 설정 창 ──
  function openSettings() {
    const i = backupInfo(), kb = Math.round(store.storageBytes() / 1024), pct = Math.min(100, Math.round(store.storageBytes() / (5 * 1024 * 1024) * 100));
    const sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
    dialog(`<h3>설정 · 백업</h3>
      <p class="bk-p">가계부는 이 브라우저에만 저장돼요. 파일로 백업해 두면 브라우저를 바꾸거나 데이터를 지워도 되살릴 수 있어요.</p>
      <dl class="bk-dl"><dt>마지막 백업</dt><dd>${i.last ? `${fmtDate(i.last)} (${i.days}일 전)` : '아직 없어요'}</dd>
        <dt>저장 용량</dt><dd>약 ${num(kb)}KB · 브라우저 한도(약 5MB)의 ${pct}%</dd>
        <dt>실행 모드</dt><dd>${env.demo ? '정적 데모' : '로컬 서버'}${sw ? ' · 오프라인 사용 가능' : ''}</dd></dl>
      <div class="bk-btns"><button class="pop-go" data-act="json">백업 파일 내보내기 (JSON)</button><button data-act="csv">거래 내역 내보내기 (CSV)</button>
        <label class="bk-file"><span>백업 파일 가져오기</span><input type="file" accept=".json,application/json" data-act="file"></label>
        ${installEvt ? '<button data-act="install">홈 화면에 앱으로 설치</button>' : ''}</div>
      <p class="bk-msg" id="bkMsg" role="status"></p><div class="bk-prev" id="bkPrev"></div>
      <div class="pop-row"><button data-close>닫기</button></div>`, (pop, close) => {
      const msg = pop.querySelector('#bkMsg'), prev = pop.querySelector('#bkPrev');
      pop.querySelector('[data-act=json]').onclick = () => { exportJson(); msg.textContent = '백업 파일을 내려받았어요. 안전한 곳에 보관해 주세요.'; paintNag(); close(); };
      pop.querySelector('[data-act=csv]').onclick = () => { exportCsv(); msg.textContent = 'CSV로 내보냈어요. (복원용이 아니라 엑셀에서 보는 용도예요)'; };
      const inst = pop.querySelector('[data-act=install]'); if (inst) inst.onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; inst.remove(); };
      pop.querySelector('[data-act=file]').onchange = async e => {
        const f = e.target.files[0]; prev.innerHTML = ''; msg.textContent = ''; if (!f) return;
        if (f.size > MAX_FILE) { msg.textContent = '파일이 너무 커요. (50MB 이하)'; return; }
        const r = parseBackup(await f.text()); e.target.value = '';
        if (r.error) { msg.textContent = r.error; return; }
        const s = r.summary, now = store.all().length;
        prev.innerHTML = `<h4>가져오기 미리보기</h4>
          <dl class="bk-dl"><dt>백업 시각</dt><dd>${r.exportedAt ? fmtDate(r.exportedAt) : '기록 없음'}${s.sample ? ' · 샘플 데이터' : ''}</dd>
            <dt>거래</dt><dd>${num(s.count)}건${s.count ? ` (${s.from} ~ ${s.to})` : ''}</dd>
            <dt>그 밖에</dt><dd>저축 목표 ${s.goals}개 · 고정지출 ${s.fixed}개 · 살 것 ${s.shop}개 · 다짐 ${s.pledges}개월</dd>
            <dt>지금 데이터</dt><dd>거래 ${num(now)}건 → <b>모두 사라지고 이 파일로 바뀌어요</b></dd></dl>
          ${r.dropped ? `<p class="bk-warn">형식이 맞지 않는 거래 ${r.dropped}건은 빼고 가져와요.</p>` : ''}
          <label class="bk-ok"><input type="checkbox" id="bkOk"> 지금 데이터를 지우고 이 파일로 덮어쓰는 것에 동의해요</label>
          <div class="pop-row"><button class="pop-go" id="bkApply" disabled>덮어쓰기</button><button type="button" id="bkSave">지금 데이터 먼저 백업</button></div>`;
        const ok = prev.querySelector('#bkOk'), go = prev.querySelector('#bkApply');
        ok.onchange = () => { go.disabled = !ok.checked; };
        prev.querySelector('#bkSave').onclick = () => { exportJson(); prev.querySelector('#bkSave').textContent = '백업했어요'; };
        go.onclick = () => { store.importState(r.data); markBackedUp(); paintNag(); close(); };
        go.scrollIntoView({ block: 'nearest' });
      };
    }, 'wide');
  }

  const btn = $('#setBtn'); if (btn) btn.onclick = openSettings;
  return { openSettings };
}
