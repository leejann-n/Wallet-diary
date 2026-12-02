// 저축 목표: 월 예산 설정, 목표 등록, 자동/수동 적립, 여행(비행기) / 저금통(동전) 시각화, 달성 예상일, 축하 효과
import { store } from '../store.js';
import { habit, sum } from '../stats.js';
import { etaText, goalProgress, monthPool } from '../savings.js';
import { el, esc, thisYm, todayStr, won } from '../util.js';

const THEMES = { trip: { icon: '✈️', label: '여행' }, pig: { icon: '🐷', label: '저금통' } };
const shown = {};   // 목표별로 마지막에 보여 준 진행률: 다시 그릴 때 거기서부터 이어서 움직이게 한다

function tripSVG() {
  return `<svg class="map" viewBox="0 0 640 300" role="img" aria-label="여행 경로">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE6F7"/><stop offset="1" stop-color="#EAF4FB"/></linearGradient></defs>
    <rect width="640" height="300" rx="16" fill="url(#sky)"/>
    <g fill="#fff" opacity=".85"><ellipse cx="300" cy="230" rx="46" ry="12"/><ellipse cx="330" cy="222" rx="30" ry="12"/><ellipse cx="520" cy="50" rx="40" ry="10"/><ellipse cx="545" cy="44" rx="24" ry="10"/><ellipse cx="190" cy="40" rx="34" ry="9"/></g>
    <path d="M70 70q32-24 62 2q12 34-4 66q-12 44-40 60q-28-10-34-44q-10-44 16-84z" fill="#BFD9B4" stroke="#9DBF91" stroke-width="2"/>
    <path d="M420 62q46-14 82 22q44 34 68 92q-22 22-62 0q-34-12-58-46q-34-28-30-68z" fill="#BFD9B4" stroke="#9DBF91" stroke-width="2"/>
    <path id="route-bg" d="M118 128C230 6 370 30 478 158" fill="none" stroke="#7C93A8" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/>
    <path id="route" d="M118 128C230 6 370 30 478 158" fill="none" stroke="#27407A" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
    <circle cx="118" cy="128" r="7" fill="#fff" stroke="#27407A" stroke-width="3"/><circle cx="478" cy="158" r="7" fill="#C9372C" stroke="#fff" stroke-width="3"/>
    <text x="118" y="156" text-anchor="middle" font-size="15" font-weight="700" fill="#27407A">서울</text>
    <text id="dest" x="478" y="184" text-anchor="middle" font-size="15" font-weight="700" fill="#C9372C"></text>
    <g id="plane"><path d="M-16 0L-7-3.5-3-14 2-14 0-3.5 12-2.5 17 0 12 2.5 0 3.5 2 14-3 14-7 3.5z" fill="#fff" stroke="#27407A" stroke-width="2" stroke-linejoin="round"/></g>
  </svg>`;
}

function pigSVG() {
  return `<svg class="bank" viewBox="0 0 400 300" role="img" aria-label="돼지저금통">
    <defs><clipPath id="inside"><ellipse cx="195" cy="158" rx="128" ry="92"/></clipPath>
      <pattern id="coins" width="26" height="18" patternUnits="userSpaceOnUse"><circle cx="13" cy="9" r="9.5" fill="#F5C64B" stroke="#B88A1A" stroke-width="1.6"/><circle cx="13" cy="9" r="5" fill="none" stroke="#E2A82A" stroke-width="1.2"/></pattern></defs>
    <ellipse cx="200" cy="268" rx="120" ry="12" fill="rgba(0,0,0,.14)"/>
    <rect x="118" y="214" width="34" height="46" rx="12" fill="#F29CAE"/><rect x="238" y="214" width="34" height="46" rx="12" fill="#F29CAE"/>
    <path d="M322 134q36-10 30-38q-14 6-20 14" fill="none" stroke="#F29CAE" stroke-width="9" stroke-linecap="round"/>
    <path d="M118 78l-18-30q22-6 38 14z" fill="#F08CA0"/><path d="M258 72l12-34q18 10 14 36z" fill="#F08CA0"/>
    <ellipse cx="195" cy="158" rx="128" ry="92" fill="#FBD3DB" stroke="#E58EA1" stroke-width="5"/>
    <g clip-path="url(#inside)"><rect id="pile" x="60" y="250" width="280" height="0" fill="url(#coins)"/></g>
    <ellipse cx="195" cy="158" rx="128" ry="92" fill="none" stroke="#E58EA1" stroke-width="5"/>
    <ellipse cx="92" cy="158" rx="30" ry="24" fill="#F29CAE" stroke="#E58EA1" stroke-width="4"/><circle cx="84" cy="158" r="4" fill="#B8566B"/><circle cx="100" cy="158" r="4" fill="#B8566B"/>
    <circle cx="124" cy="120" r="6" fill="#3b2a2a"/><path d="M118 192q12 10 26 0" stroke="#B8566B" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <rect x="176" y="72" width="52" height="9" rx="4.5" fill="#B8566B"/>
    <g class="coin-layer"></g>
  </svg>`;
}

export function mountSaving(body) {
  const root = el('<div class="sv"></div>');
  body.innerHTML = ''; body.appendChild(root);
  let sel = null, adding = false, busy = false;
  const off = store.subscribe(() => { if (root.isConnected) { if (!busy) paint(); } else off(); });

  function paint() {
    const goals = store.goals(), today = todayStr(), ym = thisYm();
    if (!goals.find(g => g.id === sel)) sel = goals[0] ? goals[0].id : null;
    const spent = sum(habit(store.inMonth(ym))), budget = store.budget();
    root.innerHTML = `
      <div class="sv-budget">
        <label for="budget"><b>월 변동지출 예산</b><small>월세·구독 같은 고정지출은 빼고 정해요</small></label>
        <div class="bud-in"><input id="budget" inputmode="numeric" value="${budget ? budget.toLocaleString() : ''}" placeholder="예: 1,200,000"><span>원</span><button class="btn" id="budSave">저장</button></div>
        <p>${budget ? `이번 달 변동지출 <b>${won(spent)}</b> · 지금까지 자동으로 쌓인 금액 <b>${won(monthPool(ym))}</b> <small>(예산을 날짜만큼 나눠서 계산)</small>` : '예산을 정하면 쓰고 남은 만큼 자동으로 저축돼요.'}</p>
      </div>
      <div class="sv-main"><aside class="sv-list" id="svList"></aside><section class="sv-detail" id="svDetail"></section></div>`;
    root.querySelector('#budSave').onclick = () => store.setBudget(root.querySelector('#budget').value.replace(/\D/g, ''));
    root.querySelector('#budget').onkeydown = e => { if (e.key === 'Enter') root.querySelector('#budSave').click(); };

    const list = root.querySelector('#svList');
    goals.forEach(g => {
      const p = goalProgress(g, today);
      const b = el(`<button class="sv-item ${g.id === sel ? 'on' : ''}"><span class="ic">${THEMES[g.theme].icon}</span><span class="nm">${esc(g.name)}<small>${won(p.saved)} / ${won(g.amount)}</small></span><span class="pc">${Math.floor(p.pct)}%</span><i style="width:${p.pct}%"></i></button>`);
      b.onclick = () => { sel = g.id; adding = false; paint(); };
      list.appendChild(b);
    });
    const add = el('<button class="sv-add">+ 목표 추가</button>'); add.onclick = () => { adding = true; paint(); }; list.appendChild(add);

    const box = root.querySelector('#svDetail');
    if (adding || !goals.length) return form(box, goals.length > 0);
    detail(box, goals.find(g => g.id === sel), today);
  }

  function form(box, canCancel) {
    box.innerHTML = `<form class="sv-form"><h4>새 저축 목표</h4>
      <label>이름<input name="name" required maxlength="20" placeholder="예: 오사카 여행"></label>
      <label>목표 금액<input name="amount" required inputmode="numeric" placeholder="예: 1,500,000"></label>
      <fieldset><legend>테마</legend>
        <label class="rd"><input type="radio" name="theme" value="trip" checked> ✈️ 여행</label>
        <label class="rd"><input type="radio" name="theme" value="pig"> 🐷 저금통</label></fieldset>
      <label id="destRow">도착지<input name="dest" maxlength="12" placeholder="예: 오사카"></label>
      <label class="ck"><input type="checkbox" name="auto" checked> 월 예산에서 남은 돈을 자동으로 적립</label>
      <div class="row"><button class="btn primary" type="submit">목표 만들기</button>${canCancel ? '<button class="btn" type="button" id="cancel">취소</button>' : ''}</div></form>`;
    const f = box.querySelector('form'), dest = box.querySelector('#destRow');
    f.querySelectorAll('[name=theme]').forEach(r => r.onchange = () => { dest.hidden = f.theme.value !== 'trip'; });
    if (canCancel) box.querySelector('#cancel').onclick = () => { adding = false; paint(); };
    f.onsubmit = e => {
      e.preventDefault();
      const amount = +f.amount.value.replace(/\D/g, '');
      if (!f.name.value.trim() || !amount) return;
      const g = store.addGoal({ name: f.name.value.trim(), amount, theme: f.theme.value, dest: f.dest.value.trim() || f.name.value.trim(), auto: f.auto.checked });
      sel = g.id; adding = false; paint();
    };
  }

  function detail(box, g, today) {
    const p = goalProgress(g, today), T = THEMES[g.theme];
    box.innerHTML = `<div class="sv-head"><h4>${T.icon} ${esc(g.name)}</h4><span>목표 ${won(g.amount)}</span></div>
      <div class="sv-stage">${g.theme === 'trip' ? tripSVG() : pigSVG()}<div class="sv-pct"><b id="pctNum">${Math.floor(shown[g.id] ?? 0)}</b>%</div></div>
      <p class="sv-eta">${esc(etaText(g, p, today))}</p>
      <div class="sv-nums"><div><span>모은 돈</span><b>${won(p.saved)}</b></div><div><span>남은 돈</span><b>${won(p.remaining)}</b></div>
        <div><span>자동 적립</span><b>${g.auto ? won(p.auto) : '사용 안 함'}</b></div><div><span>직접 적립</span><b>${won(p.manual)}</b></div></div>
      <div class="sv-dep"><b>적립하기</b><div class="chips">${[10000, 50000, 100000].map(n => `<button class="chip" data-add="${n}">+${n.toLocaleString()}</button>`).join('')}</div>
        <div class="bud-in"><input id="depAmt" inputmode="numeric" placeholder="직접 입력"><span>원</span><button class="btn primary" id="depBtn">적립</button></div></div>
      ${g.deposits.length ? `<ul class="sv-hist">${g.deposits.slice(-4).reverse().map(d => `<li><span>${d.date}</span><b>+${won(d.amount)}</b></li>`).join('')}</ul>` : ''}`;
    const stage = box.querySelector('.sv-stage');
    if (g.theme === 'trip') box.querySelector('#dest').textContent = g.dest || g.name;

    const draw = pct => (g.theme === 'trip' ? drawTrip(stage, pct) : drawPig(stage, pct)) || (box.querySelector('#pctNum').textContent = Math.floor(pct));
    animate(g.id, p.pct, draw);
    if (p.pct >= 100 && !g.celebrated) setTimeout(() => celebrate(stage, g), 1500);

    const deposit = async amt => {
      if (!amt || busy) return; busy = true;
      if (g.theme === 'pig') await drop(stage, amt);
      store.addDeposit(g.id, amt); busy = false; paint();
    };
    box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => deposit(+b.dataset.add));
    box.querySelector('#depBtn').onclick = () => deposit(+box.querySelector('#depAmt').value.replace(/\D/g, ''));
    box.querySelector('#depAmt').onkeydown = e => { if (e.key === 'Enter') box.querySelector('#depBtn').click(); };
  }

  function animate(id, target, draw) {
    const from = shown[id] ?? 0, t0 = performance.now(), dur = from === target ? 0 : 1400;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = now => {
      const k = dur && !reduce ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
      shown[id] = from + (target - from) * e; draw(shown[id]);
      if (k < 1 && root.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function drawTrip(stage, pct) {
    const route = stage.querySelector('#route'), plane = stage.querySelector('#plane'), len = route.getTotalLength();
    route.setAttribute('stroke-dashoffset', 100 - pct);
    const at = len * pct / 100, a = route.getPointAtLength(at), b = route.getPointAtLength(Math.min(len, at + 2));
    const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    plane.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${ang})`);
  }
  function drawPig(stage, pct) {
    const h = 190 * Math.min(100, pct) / 100, r = stage.querySelector('#pile');
    r.setAttribute('y', 250 - h); r.setAttribute('height', h);
  }

  // 동전이 저금통 슬롯으로 떨어진다
  function drop(stage, amt) {
    const layer = stage.querySelector('.coin-layer'), n = Math.min(7, 2 + Math.floor(amt / 50000));
    for (let i = 0; i < n; i++) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      c.setAttribute('class', 'fall'); c.style.animationDelay = i * 140 + 'ms';
      c.innerHTML = '<circle cx="201" cy="20" r="13" fill="#F5C64B" stroke="#B88A1A" stroke-width="2.5"/><text x="201" y="25" text-anchor="middle" font-size="14" font-weight="800" fill="#9A6B0E">₩</text>';
      layer.appendChild(c);
    }
    return new Promise(r => setTimeout(r, 700 + n * 140));
  }

  function celebrate(stage, g) {
    const wrap = el(`<div class="party" aria-live="polite"><div class="msg">🎉 ${g.theme === 'trip' ? '출발할 시간이에요!' : '목표 달성!'}<small>${esc(g.name)} 100%</small></div></div>`);
    const colors = ['#C9372C', '#F5C64B', '#2E7D5B', '#27407A', '#7A3E8E', '#F29CAE'];
    for (let i = 0; i < 46; i++) { const c = document.createElement('i'); c.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 6]};animation-delay:${Math.random() * .8}s;--x:${(Math.random() - .5) * 120}px;--rot:${Math.random() * 720}deg`; wrap.appendChild(c); }
    stage.appendChild(wrap);
    setTimeout(() => { wrap.remove(); store.markCelebrated(g.id); }, 4200);   // 효과가 끝난 뒤에 기록해야 도중에 화면이 다시 그려지지 않는다
  }

  paint();
}
