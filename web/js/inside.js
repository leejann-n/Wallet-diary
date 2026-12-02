// 열린 지갑 속 내용물. 전부 실제 데이터에서 만들고, 데이터가 없으면 빈 칸이 자연스럽게 보이게 한다.
//   지폐(현금 잔액) / 삐져나온 영수증(최근 거래) / 투명 사진창(저축 목표) / 회원증(이름·시작일·소비 칭호) / 도장 쿠폰(무지출) / 동전 지퍼(이번 달 아낀 돈)
// 데이터는 읽기만 하고, 바꾸는 것은 이름(setName)과 목표 사진(setGoalPhoto)뿐이다.
import { store } from './store.js';
import { noSpend } from './stats.js';
import { monthPool, goalProgress } from './savings.js';
import { $, esc, thisYm, todayStr, ymAdd } from './util.js';
import { catIcon } from './constants.js';

const num = n => Math.round(n).toLocaleString('ko-KR');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const DENOM = [{ v: 10000, k: 'b10000', name: '만원권' }, { v: 5000, k: 'b5000', name: '오천원권' }, { v: 1000, k: 'b1000', name: '천원권' }];
const safeImg = u => (typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '');

// 현금 결제수단의 잔액(현금 수입 - 현금 지출)을 만원/오천원/천원권 장수로 바꾼다.
export function cashBills() {
  const bal = store.all().filter(t => t.payment === 'cash').reduce((s, t) => s + (t.type === '수입' ? t.amount : -t.amount), 0);
  let rest = Math.max(0, bal);
  const bills = DENOM.map(d => { const n = Math.floor(rest / d.v); rest -= n * d.v; return { ...d, n }; });
  return { balance: Math.max(0, bal), bills, rest };
}
const recent = (n = 3) => store.all().map((t, i) => ({ t, i })).sort((a, b) => (b.t.date + (b.t.time || '')).localeCompare(a.t.date + (a.t.time || '')) || b.i - a.i).slice(0, n).map(x => x.t);
// 소비 칭호: 리포트 카드가 만들어 둔 AI 해설(localStorage 캐시)을 그대로 쓴다. 없으면 만들지 않는다.
function memberTitle() {
  for (const ym of [thisYm(), ymAdd(thisYm(), -1)]) {
    const key = Object.keys(localStorage).filter(k => k.startsWith(`insight:${ym}:`)).pop();
    if (key) { try { const r = JSON.parse(localStorage.getItem(key)); if (r && r.title) return { text: r.title, ym }; } catch { /* 깨진 캐시는 무시 */ } }
  }
  return null;
}
const dotDate = s => s.replaceAll('-', '.');

export function initInside(ctx) {
  const wallet = $('#wallet'), scene = $('#scene');
  const root = document.createElement('div');
  root.className = 'inside'; root.setAttribute('role', 'group'); root.setAttribute('aria-label', '지갑 속 내용물');
  root.innerHTML = `
    <button type="button" class="g g-bills"></button>
    <div class="g g-rcs"></div>
    <div class="g g-win"><button type="button" class="win"></button><button type="button" class="win-up" aria-label="저축 목표 사진 바꾸기" title="사진 바꾸기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg></button><input type="file" accept="image/*" hidden></div>
    <button type="button" class="g g-id"></button>
    <button type="button" class="g g-cpn"></button>
    <button type="button" class="g g-zip" aria-pressed="false" aria-label="동전 지갑 열기"><i class="zip-line"></i><i class="zip-gap"></i><i class="zip-pull"></i><em>COIN</em></button>`;
  wallet.appendChild(root);
  const q = s => $(s, root);
  const bills = q('.g-bills'), rcs = q('.g-rcs'), win = q('.win'), up = q('.win-up'), file = q('input[type=file]'), idc = q('.g-id'), cpn = q('.g-cpn'), zip = q('.g-zip');

  // ── 말풍선(마우스를 올리거나 키보드 포커스) ──
  let tip = null;
  const hideTip = () => { if (tip) { tip.remove(); tip = null; } };
  const showTip = (node, html) => {
    hideTip(); tip = document.createElement('div'); tip.className = 'itip'; tip.setAttribute('role', 'tooltip'); tip.innerHTML = html; document.body.appendChild(tip);
    const r = node.getBoundingClientRect(), w = tip.offsetWidth; let y = r.top - tip.offsetHeight - 10; if (y < 8) y = r.bottom + 10;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = y + 'px';
  };
  const bindTip = (node, html) => {
    node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(node, html(node)); });
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('focus', () => { if (node.matches(':focus-visible')) showTip(node, html(node)); });
    node.addEventListener('blur', hideTip);
  };

  // ── 대화창(회원증 이름 바꾸기, 영수증 상세) ──
  function dialog(html, setup) {
    hideTip();
    const host = document.createElement('div'); host.className = 'pop-host';
    host.innerHTML = `<section class="pop" role="dialog" aria-modal="true">${html}</section>`;
    document.body.appendChild(host); ctx.hold && ctx.hold(true);
    const prev = document.activeElement;
    const close = () => { host.remove(); ctx.hold && ctx.hold(false); if (prev && prev.focus) prev.focus({ preventScroll: true }); };
    host.addEventListener('pointerdown', e => { if (e.target === host) close(); });
    host.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    host.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...host.querySelectorAll('button:not([disabled]), input')], i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    setup(host.firstElementChild, close);
    (host.querySelector('input') || host.querySelector('.pop-go') || host.querySelector('button')).focus({ preventScroll: true });
  }

  // ── 그리기 ──
  function paintBills() {
    const { bills: bs } = cashBills(), have = bs.filter(b => b.n > 0);
    bills.innerHTML = have.length
      ? have.map((b, i) => `<i class="bill ${b.k}" style="--i:${i}"><b>${num(b.v)}</b><u></u><em>${b.name}</em><s>×${b.n}</s></i>`).join('')
      : '<i class="bill ghost"><em>현금 0원</em></i>';
    bills.setAttribute('aria-label', `현금 잔액 ${num(cashBills().balance)}원`);
  }
  function paintReceipts() {
    const list = recent(3);
    rcs.innerHTML = list.length
      ? list.map((t, i) => `<button type="button" class="rc" data-id="${t.id}" style="--i:${i}" aria-label="${esc(t.store || t.category)} ${num(t.amount)}원 상세 보기"><i>${esc(t.store || t.category)}</i><b>${t.type === '수입' ? '+' : '−'}${num(t.amount)}</b></button>`).join('')
      : '<i class="rc ghost" style="--i:0"><i>아직 거래가 없어요</i></i>';
  }
  const ring = p => `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="rgba(74,48,6,.18)" stroke-width="4"/><circle cx="18" cy="18" r="15" fill="none" stroke="#B8322A" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(94.2 * p / 100).toFixed(1)} 94.2" transform="rotate(-90 18 18)"/></svg>`;
  function paintWindow() {
    const g = store.goals()[0];
    up.hidden = !g;
    if (!g) { win.innerHTML = '<span class="win-in empty"><em>저축 목표를<br>만들어 보세요</em></span><span class="vinyl"></span>'; win.setAttribute('aria-label', '저축 목표 만들기'); return; }
    const p = Math.floor(goalProgress(g).pct), img = safeImg(g.photo);
    win.innerHTML = `<span class="win-in ${img ? 'has' : ''}" ${img ? `style="background-image:url('${img}')"` : ''}>${img ? '' : ring(p)}<span class="cap"><b>${esc(g.dest || g.name)}</b><i>${p}%</i></span><span class="pg"><u style="width:${p}%"></u></span></span><span class="vinyl"></span>`;
    win.setAttribute('aria-label', `저축 목표 ${g.dest || g.name} ${p}%`);
  }
  function paintId() {
    const pr = store.profile(), t = memberTitle();
    idc.innerHTML = `<span class="fc"><span class="idc-top"><em>MEMBER</em><u></u></span><b class="idc-name ${pr.name ? '' : 'blank'}">${esc(pr.name) || '이름을 적어 주세요'}</b><span class="idc-meta">${dotDate(pr.since)} 부터</span><span class="idc-title ${t ? '' : 'blank'}">${t ? '“' + esc(t.text) + '”' : '소비 칭호 없음'}</span></span>`;
    idc.setAttribute('aria-label', `가계부 회원증 ${pr.name || '이름 없음'}`);
  }
  function paintCoupon() {
    const ns = noSpend(todayStr()), days = ns.days.slice(-10), pad = 10 - days.length;
    const cells = Array.from({ length: 10 }, (_, i) => {
      const d = days[i - pad]; if (!d) return '<u class="nx"></u>';
      return `<u class="${d.none ? 'st' : 'sp'} ${i === 9 ? 'td' : ''}"></u>`;
    }).join('');
    cpn.innerHTML = `<span class="fc"><b class="cpn-t">무지출 쿠폰</b><span class="cpn-g">${cells}</span><i class="cpn-n">${store.all().length ? (ns.current ? `연속 ${ns.current}일` : '오늘은 지출 있음') : '오늘부터 시작'}</i></span>`;
    cpn.setAttribute('aria-label', `무지출 쿠폰, ${store.all().length ? `연속 ${ns.current}일` : '아직 시작 전'}`);
  }
  const paint = () => { paintBills(); paintReceipts(); paintWindow(); paintId(); paintCoupon(); };
  store.subscribe(() => { hideTip(); paint(); });
  paint();

  // ── 말풍선 내용 ──
  bindTip(bills, () => {
    const { balance, bills: bs, rest } = cashBills();
    return balance ? `<b>현금 ${num(balance)}원</b><br>${bs.filter(b => b.n).map(b => `${b.name} ${b.n}장`).join(' · ')}${rest ? ` · 잔돈 ${num(rest)}원` : ''}` : '<b>현금 0원</b><br>현금으로 결제한 거래를 기록하면 잔액이 계산돼요.';
  });
  bindTip(rcs, () => '');   // 영수증은 개별 말풍선
  rcs.addEventListener('pointerover', e => { const b = e.target.closest('.rc'); if (b && b.dataset.id && e.pointerType === 'mouse') { const t = store.get(b.dataset.id); if (t) showTip(b, `<b>${esc(t.store || t.category)}</b><br>${dotDate(t.date)} · ${catIcon(t.category, t.type)} ${esc(t.category)} · ${t.type === '수입' ? '+' : '−'}${num(t.amount)}원<br><small>눌러서 자세히</small>`); } });
  rcs.addEventListener('pointerout', e => { if (e.target.closest('.rc')) hideTip(); });
  bindTip(win, () => { const g = store.goals()[0]; return g ? `<b>${esc(g.name)}</b><br>목표 ${num(g.amount)}원 · ${Math.floor(goalProgress(g).pct)}%<br><small>눌러서 저축 목표 열기</small>` : '<b>저축 목표가 없어요</b><br><small>눌러서 목표 만들기</small>'; });
  bindTip(idc, () => { const t = memberTitle(); return `<b>가계부 회원증</b><br>${t ? `${esc(t.text)} (${+t.ym.slice(5)}월 소비 칭호)` : '리포트 카드에서 AI 해설을 만들면 소비 칭호가 생겨요.'}<br><small>눌러서 이름 바꾸기</small>`; });
  bindTip(cpn, () => { const ns = noSpend(todayStr()); return ns.days.length ? `<b>무지출 연속 ${ns.current}일</b><br>최근 10일 중 도장 ${ns.days.slice(-10).filter(d => d.none).length}개 · 최고 ${ns.best}일<br><small>눌러서 챌린지 열기</small>` : '<b>무지출 챌린지</b><br>거래를 기록하면 도장이 찍혀요.'; });
  bindTip(zip, () => `<b>동전 지갑</b><br>${zip.classList.contains('open') ? '지퍼를 닫아요' : '지퍼를 열면 이번 달 아낀 돈이 쏟아져요'}`);
  bindTip(up, () => '<b>사진 바꾸기</b><br>저축 목표 대표 사진으로 써요');

  // ── 동작 ──
  win.onclick = () => ctx.open('saving');
  cpn.onclick = () => ctx.open('challenge');
  bills.onclick = () => bills.focus();
  idc.onclick = () => {
    const pr = store.profile(), t = memberTitle();
    dialog(`<h3>가계부 회원증</h3><form><label>이름<input name="name" maxlength="20" value="${esc(pr.name)}" placeholder="이름 또는 별명" autocomplete="off"></label>
      <dl><dt>사용 시작일</dt><dd>${dotDate(pr.since)}</dd><dt>소비 칭호</dt><dd>${t ? '“' + esc(t.text) + '”' : '리포트 카드에서 AI 해설을 만들면 생겨요'}</dd></dl>
      <div class="pop-row"><button type="submit" class="pop-go">저장</button><button type="button" data-close>닫기</button></div></form>`, (pop, close) => {
      pop.querySelector('form').onsubmit = e => { e.preventDefault(); store.setName(new FormData(e.target).get('name')); close(); };
    });
  };
  rcs.addEventListener('click', e => {
    const b = e.target.closest('.rc[data-id]'); if (!b) return;
    const t = store.get(b.dataset.id); if (!t) return;
    dialog(`<h3>${esc(t.store || t.category)}</h3><dl><dt>날짜</dt><dd>${dotDate(t.date)} ${esc(t.time || '')}</dd><dt>분류</dt><dd>${catIcon(t.category, t.type)} ${esc(t.category)}${t.fixed ? ' · 고정지출' : ''}</dd>
      <dt>결제수단</dt><dd>${esc(store.methodName(t.payment))}</dd><dt>금액</dt><dd class="amt">${t.type === '수입' ? '+' : '−'}${num(t.amount)}원</dd>${t.memo ? `<dt>메모</dt><dd>${esc(t.memo)}</dd>` : ''}</dl>
      <div class="pop-row"><button type="button" class="pop-go" data-go>달력에서 보기</button><button type="button" data-close>닫기</button></div>`, (pop, close) => {
      pop.querySelector('[data-go]').onclick = () => { close(); ctx.open('calendar', { date: t.date }); };
    });
  });

  // 목표 사진: 작게 줄여서(가로 360px) 저장한다. 서버로 보내지 않는다.
  up.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files && file.files[0], g = store.goals()[0]; file.value = '';
    if (!f || !g || !f.type.startsWith('image/')) return;
    try {
      const bmp = await createImageBitmap(f), s = Math.min(1, 360 / bmp.width), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      store.setGoalPhoto(g.id, c.toDataURL('image/jpeg', .72));
    } catch { /* 읽을 수 없는 이미지는 무시 */ }
  };

  // 동전 지퍼: 열면 이번 달 아낀 돈(저축 목표의 자동 적립과 같은 계산)이 동전으로 쏟아진다.
  let coins = [], note = null;
  const clearCoins = (instant) => {
    const gone = coins; coins = [];
    gone.forEach(c => { if (instant || reduced()) c.remove(); else c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).onfinish = () => c.remove(); });
    if (note) { note.remove(); note = null; }
  };
  const setZip = on => { zip.classList.toggle('open', on); zip.setAttribute('aria-pressed', String(on)); zip.setAttribute('aria-label', on ? '동전 지갑 닫기' : '동전 지갑 열기'); };
  function spill() {
    const m = matchMedia('(max-width:640px)').matches, host = m ? zip : root;   // 좁은 화면에서는 동전이 지퍼 칸 안에 쏟아진다
    const pool = monthPool(thisYm()), H = host.offsetHeight, n = pool ? Math.max(1, Math.min(24, Math.ceil(pool / 5000))) : 0;
    note = document.createElement('span'); note.className = 'coin-note'; note.setAttribute('role', 'status');
    note.innerHTML = m ? (pool ? `아낀 돈 <b>${num(pool)}원</b>` : '아직 아낀 돈 없음') : pool ? `이번 달 아낀 돈 <b>${num(pool)}원</b><small>동전 1개 = 5,000원</small>` : `아직 아낀 돈이 없어요<small>저축 목표 카드에서 월 예산을 정하면 남은 돈이 쌓여요</small>`;
    host.appendChild(note);
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i'); c.className = 'coin2 ' + ['gold', 'silver', 'silver', 'bronze'][i % 4]; c.setAttribute('aria-hidden', 'true');
      const x = 20 + (i * 53 % 62), dx = rnd(-26, 26), dy = m ? H * rnd(.08, .3) : H * .23 + rnd(8, 62);
      c.style.cssText = `left:${x}%;top:${m ? 18 : 86}%`; host.appendChild(c); coins.push(c);
      if (reduced()) { c.style.transform = `translate(${dx}px,${dy}px)`; continue; }
      c.animate([
        { transform: 'translate(0,0) scale(.4)', opacity: 0 },
        { transform: `translate(${dx * .3}px,-16px) scale(1)`, opacity: 1, offset: .14 },
        { transform: `translate(${dx}px,${dy}px) scale(1)`, offset: .62, easing: 'cubic-bezier(.4,0,1,.7)' },
        { transform: `translate(${dx * 1.07}px,${dy - 16}px)`, offset: .8, easing: 'ease-out' },
        { transform: `translate(${dx * 1.12}px,${dy}px)`, opacity: 1 }], { duration: 1150 + rnd(0, 350), delay: i * 48, fill: 'forwards', easing: 'ease-in' });
    }
  }
  zip.onclick = () => { hideTip(); if (zip.classList.contains('open')) { setZip(false); clearCoins(); } else { setZip(true); spill(); } };
  new MutationObserver(() => { if (!scene.classList.contains('open')) { setZip(false); clearCoins(true); hideTip(); } }).observe(scene, { attributes: true, attributeFilter: ['class'] });
}
