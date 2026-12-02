// 책상 위의 반지갑. 마우스를 올리거나(터치는 탭) 열면 커버가 넘어가고 카드가 부채꼴로 올라온다.
// 카드를 누르면 지갑에서 빠져나와 화면 가운데로 날아오며 뒤집히고, 그 뒷면이 커지면서 기능 화면이 된다. 닫으면 역순.
import { CARDS } from './cards/index.js';
import { cardSummaries } from './summary.js';
import { store } from './store.js';

const $ = s => document.querySelector(s);
const EN = { calendar: 'CALENDAR', scan: 'SCAN', report: 'REPORT', challenge: 'CHALLENGE', saving: 'SAVINGS', subs: 'DETECTIVE' };
const NFC = '<svg class="nfc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 8c2.4 2.6 2.4 5.4 0 8"/><path d="M11.5 5.5c4 3.8 4 9.2 0 13"/><path d="M16 3c5.4 5 5.4 13 0 18"/></svg>';
const SEEN = 'wallet.seen';
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initWallet(ctx) {
  const scene = $('#scene'), wallet = $('#wallet'), list = $('#cards'), host = $('#sheetHost'), memo = $('#memo');
  let busy = false, wantClose = false, openSheetId = null, pendingParams = null, afterClose = null;
  let isOpen = false, closeTimer = 0, settleTimer = 0, lastType = 'mouse';

  // 카드 6장: 신용카드 비율, 칩, 비접촉 아이콘, 실시간 요약(번호 자리), 영문 이름
  const PK = [6, 10, 4, 9, 5, 8];
  CARDS.forEach((c, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), k = i - (CARDS.length - 1) / 2, fa = (i - 2.7) * 13.6;
    b.type = 'button'; b.className = `card k-${c.id}`; b.dataset.id = c.id;
    b.style.cssText = `--i:${i};--a:${fa.toFixed(1)}deg;--pk:${PK[i % PK.length]}px;--r:${(k * 3).toFixed(1)}deg;--arc:${(k * k * 2.4).toFixed(1)}px`;
    b.setAttribute('aria-label', `${c.title} - ${c.sub}`);
    b.tabIndex = -1;
    b.innerHTML = `<span class="face"><i class="gloss"></i><span class="brand">${c.logo}<b>${c.title}</b></span>${NFC}<span class="emv"></span><span class="num"></span><span class="en">${EN[c.id]}</span></span>`;
    b.onclick = e => { e.stopPropagation(); openCard(c, b); };
    // 마우스 위치에 따라 광택이 움직이고 카드가 살짝 기울어진다
    b.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = b.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      b.style.setProperty('--mx', (px * 100).toFixed(0) + '%'); b.style.setProperty('--my', (py * 100).toFixed(0) + '%');
      b.style.setProperty('--ty', ((px - .5) * 14).toFixed(1) + 'deg'); b.style.setProperty('--tx', ((.5 - py) * 10).toFixed(1) + 'deg');
    });
    b.addEventListener('pointerleave', () => { b.style.setProperty('--tx', '0deg'); b.style.setProperty('--ty', '0deg'); });
    li.appendChild(b); list.appendChild(li);
  });

  // 카드 앞면의 실시간 요약. 데이터가 바뀌면 다시 찍는다.
  const paintNums = () => { const s = cardSummaries(); list.querySelectorAll('.card').forEach(b => { b.querySelector('.num').textContent = s[b.dataset.id] || ''; }); };
  store.subscribe(paintNums); paintNums();

  // 첫 방문 안내 메모
  const touchOnly = matchMedia('(hover: none)').matches;
  memo.firstElementChild.textContent = touchOnly ? '지갑을 탭해서 열어보세요' : '마우스를 올려 지갑을 열어보세요';
  if (localStorage.getItem(SEEN)) memo.classList.add('gone');

  const setOpen = on => {
    if (on === isOpen) return;
    isOpen = on; scene.classList.toggle('open', on); scene.classList.remove('settled'); clearTimeout(settleTimer);
    wallet.setAttribute('aria-expanded', String(on)); wallet.setAttribute('aria-label', on ? '지갑 닫기' : '지갑 열기');
    list.querySelectorAll('.card').forEach(b => { b.tabIndex = on ? 0 : -1; });
    if (on) { settleTimer = setTimeout(() => scene.classList.add('settled'), 1200); memo.classList.add('gone'); try { localStorage.setItem(SEEN, '1'); } catch {} }
  };
  let holding = false;   // 안쪽 물건의 대화창이 떠 있는 동안에는 지갑을 닫지 않는다
  const scheduleClose = ms => { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!openSheetId && !holding) setOpen(false); }, ms); };

  // 마우스: 올리면 열리고, 벗어나면 잠깐 뒤에 닫힌다(실수로 닫히지 않게). 터치: 탭으로 열고 닫는다. 키보드: Enter.
  wallet.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !openSheetId) { clearTimeout(closeTimer); setOpen(true); } });
  wallet.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !isOpen && !openSheetId) { clearTimeout(closeTimer); setOpen(true); } });   // 페이지가 열릴 때 이미 지갑 위에 있던 경우
  wallet.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !openSheetId) scheduleClose(520); });
  document.addEventListener('pointerdown', e => { lastType = e.pointerType || 'mouse'; }, true);
  wallet.addEventListener('click', () => { if (!openSheetId) setOpen(lastType === 'mouse' ? true : !isOpen); });
  wallet.addEventListener('keydown', e => { if (e.target === wallet && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(!isOpen); } });
  document.addEventListener('click', e => { if (isOpen && !openSheetId && lastType !== 'mouse' && !e.target.closest('#scene')) setOpen(false); });
  list.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { clearTimeout(closeTimer); setOpen(true); } });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (openSheetId) closeCard(); else setOpen(false);
  });

  // ── 카드 비행 ──
  const geom = btn => {
    const r = btn.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(btn).transform);
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: btn.offsetWidth, h: btn.offsetHeight, a: Math.atan2(m.b, m.a) * 180 / Math.PI };
  };
  const tf = (g, cx, cy, rot, ry, s) => `perspective(1500px) translate(${cx - g.w / 2}px, ${cy - g.h / 2}px) rotate(${rot}deg) rotateY(${ry}deg) scale(${s})`;
  const makeFlyer = (c, btn, g) => {
    const f = document.createElement('div'); f.className = 'flyer';
    f.style.cssText = `width:${g.w}px;height:${g.h}px;--cw:${g.w}px;--card:${c.color}`;
    const front = btn.cloneNode(true); front.removeAttribute('data-id'); front.removeAttribute('style'); front.tabIndex = -1;
    const back = document.createElement('div'); back.className = 'fb';
    back.innerHTML = `<i class="stripe"></i><span class="sign">${c.title}</span><b class="en">${EN[c.id]}</b>`;
    f.append(front, back); document.body.appendChild(f); return f;
  };

  let closeFn = null;
  function openCard(c, btn) {
    if (busy || openSheetId) return;
    busy = true; openSheetId = c.id; clearTimeout(closeTimer);
    const sheet = document.createElement('section');
    sheet.className = 'sheet'; sheet.dataset.card = c.id; sheet.style.setProperty('--card', c.color);
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', c.title);
    sheet.innerHTML = `<header class="sheet-head"><i class="mini" aria-hidden="true"></i><h2>${c.title}</h2><span class="en" aria-hidden="true">${EN[c.id]}</span><button type="button" id="sheetClose">닫기</button></header><div class="sheet-body"></div>`;
    ctx.params = pendingParams || {}; pendingParams = null;   // 다른 카드에서 넘어온 값(예: 달력에서 열 날짜)
    const body = sheet.querySelector('.sheet-body');

    const g = geom(btn), cx = innerWidth / 2, cy = innerHeight / 2;
    const S = Math.min(1.9, Math.min(innerWidth * .72, 460) / g.w), fast = reduceMotion();
    const target = { left: cx - g.w * S / 2, top: cy - g.h * S / 2, width: g.w * S, height: g.h * S };
    const FLY = 700;

    const expand = (from, done) => {
      host.hidden = false; host.innerHTML = ''; host.appendChild(sheet); c.mount(body, ctx);
      const to = sheet.getBoundingClientRect();
      sheet.style.transition = 'none'; sheet.style.opacity = '0';
      sheet.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
      sheet.getBoundingClientRect();
      sheet.style.transition = ''; sheet.style.transform = 'none'; sheet.style.opacity = '1';
      setTimeout(done, 480);
    };
    const finishOpen = () => { busy = false; sheet.querySelector('#sheetClose').focus(); if (wantClose) { wantClose = false; closeCard(); } };

    btn.style.visibility = 'hidden';
    let flyer = null;
    if (fast) { expand(btn.getBoundingClientRect(), finishOpen); }
    else {
      flyer = makeFlyer(c, btn, g);
      flyer.animate([
        { transform: tf(g, g.cx, g.cy, g.a, 0, 1) },
        { transform: tf(g, (g.cx + cx) / 2, (g.cy + cy) / 2 - 50, g.a / 3, 90, 1 + (S - 1) * .55), offset: .5 },
        { transform: tf(g, cx, cy, 0, 180, S) },
      ], { duration: FLY, easing: 'cubic-bezier(.35,.1,.2,1)', fill: 'forwards' });
      setTimeout(() => {
        expand(target, () => { finishOpen(); });
        setTimeout(() => { flyer.remove(); flyer = null; }, 320);   // 기능 화면이 덮은 뒤에 치운다(3D 요소에 투명도를 주면 앞면이 반전되어 비친다)
      }, FLY - 40);
    }

    closeFn = () => {
      if (busy) { wantClose = true; return; }
      busy = true;
      let back = null;
      if (!fast) {   // 지금 화면 가운데 있는 카드 뒷면을 다시 깔고, 기능 화면은 그 크기로 줄어든다
        back = makeFlyer(c, btn, g);
        back.style.transform = tf(g, cx, cy, 0, 180, S);
      }
      const now = sheet.getBoundingClientRect(), dest = fast ? btn.getBoundingClientRect() : target;
      sheet.style.transform = `translate(${dest.left - now.left}px, ${dest.top - now.top}px) scale(${dest.width / now.width}, ${dest.height / now.height})`;
      sheet.style.opacity = '0';
      const settle = () => {
        host.hidden = true; host.innerHTML = ''; btn.style.visibility = '';
        openSheetId = null; busy = false; closeFn = null;
        ctx.onClose && ctx.onClose(c.id);
        const next = afterClose; afterClose = null;
        if (next) next();
        else if (lastType !== 'mouse' || !wallet.matches(':hover')) scheduleClose(lastType === 'mouse' ? 300 : 700);
      };
      if (fast) { setTimeout(settle, 470); return; }
      setTimeout(() => {
        host.hidden = true; host.innerHTML = '';
        const nb = geom(btn);   // 카드가 돌아갈 자리(부채꼴 속 원래 위치)
        const anim = back.animate([
          { transform: tf(g, cx, cy, 0, 180, S) },
          { transform: tf(g, (nb.cx + cx) / 2, (nb.cy + cy) / 2 - 40, nb.a / 3, 90, 1 + (S - 1) * .5), offset: .5 },
          { transform: tf(g, nb.cx, nb.cy, nb.a, 0, 1) },
        ], { duration: 640, easing: 'cubic-bezier(.35,.1,.2,1)', fill: 'forwards' });
        anim.onfinish = () => { btn.style.visibility = ''; back.remove(); settle(); };
      }, 430);
    };
    sheet.querySelector('#sheetClose').onclick = closeCard;
  }
  function closeCard() { closeFn && closeFn(); }

  function openCardById(id, params) {
    const c = CARDS.find(x => x.id === id), b = list.querySelector(`[data-id=${id}]`);
    pendingParams = params || null;
    clearTimeout(closeTimer);
    const ready = isOpen && scene.classList.contains('settled');
    setOpen(true);
    setTimeout(() => openCard(c, b), ready ? 0 : 1250);   // 지갑이 열려 카드가 자리 잡을 때까지 기다린다
  }
  // 열려 있는 카드를 닫고 다른 카드를 연다. 예: 영수증 스캔 -> 달력
  function switchTo(id, params) {
    if (!openSheetId) return openCardById(id, params);
    afterClose = () => openCardById(id, params);
    const wait = setInterval(() => { if (!busy) { clearInterval(wait); closeCard(); } }, 50);
  }
  ctx.open = switchTo;
  ctx.hold = on => { holding = on; if (!on && isOpen && !openSheetId && !wallet.matches(':hover')) scheduleClose(700); };
  return { openCardById, switchTo };
}
