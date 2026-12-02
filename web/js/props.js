// 책상 위 소품. 그림은 장식이 아니라 데이터다: 눌러서 해당 기능으로 연결되고, 올리면 말풍선이 값을 알려준다.
//   커피잔=이번 달 카페 지출 비율 / 탁상 달력=오늘 날짜·지출 / 동전 더미=오늘 쓸 수 있는 돈 / 돼지저금통=저축 목표 달성률
//   스마트폰=7일 안의 고정지출 / 영수증 꽂이=등록 전 영수증 / 화분=예산 대비 지출 / 창문 빛=현재 시각
import { store } from './store.js';
import { expenses, habit, sum } from './stats.js';
import { goalProgress } from './savings.js';
import { UNITS } from './cards/report-text.js';
import { $, esc, daysIn, pad, parseYmd, thisYm, todayStr, WEEK, ymAdd, ymOf } from './util.js';
import { bindTip } from './tip.js';

const num = n => Math.round(n).toLocaleString('ko-KR');
const AMERICANO = UNITS.find(u => u.id === 'americano');
const COIN = 5000;   // 동전 1개 = 5,000원
const CAFE_FULL = .25;   // 카페 지출이 전체 지출의 25%면 컵이 가득 찬다

// ── 데이터 계산(읽기 전용) ──
export function cafeShare(ym = thisYm()) {
  const exp = expenses(store.inMonth(ym)), total = sum(exp), cafe = sum(exp.filter(t => t.category === '카페'));
  return { total, cafe, ratio: total ? cafe / total : 0, cups: Math.floor(cafe / AMERICANO.price) };
}
// 오늘 쓸 수 있는 돈 = (월 예산 - 어제까지 쓴 변동지출) ÷ 오늘 포함 남은 일수 - 오늘 이미 쓴 변동지출
export function todayMoney(today = todayStr()) {
  const budget = store.budget(); if (!budget) return null;
  const ym = ymOf(today), day = +today.slice(8), left = daysIn(ym) - day + 1, hab = habit(store.inMonth(ym));
  const before = sum(hab.filter(t => t.date < today)), spentToday = sum(hab.filter(t => t.date === today));
  const base = Math.max(0, budget - before) / left;
  return { budget, left, base, spentToday, avail: Math.max(0, base - spentToday), remain: budget - before - spentToday };
}
// 화분 상태: 이번 달 변동지출을 날짜 비례 예산과 비교한다(0.9 이하 싱싱 / 1.1 이하 보통 / 초과 시듦)
export function plantState(today = todayStr()) {
  const budget = store.budget(); if (!budget) return { s: 'ok', pace: null, budget: 0 };
  const ym = ymOf(today), day = +today.slice(8), spent = sum(habit(store.inMonth(ym))), pace = spent / (budget * day / daysIn(ym));
  return { s: pace <= .9 ? 'good' : pace <= 1.1 ? 'ok' : 'bad', pace, spent, budget };
}
// 7일 안에 결제될 고정지출(오늘 포함)
export function upcoming(today = todayStr()) {
  const t0 = parseYmd(today), out = [];
  for (const r of store.recurring()) {
    if ((r.type || '지출') !== '지출') continue;
    for (const off of [0, 1]) {
      const ym = ymAdd(ymOf(today), off); if (ym < r.start) continue;
      const diff = Math.round((parseYmd(`${ym}-${pad(Math.min(r.day, daysIn(ym)))}`) - t0) / 86400000);
      if (diff >= 0 && diff <= 7) out.push({ r, diff });
    }
  }
  return out.sort((a, b) => a.diff - b.diff || b.r.amount - a.r.amount);
}
export const timeBand = h => (h >= 6 && h < 10 ? 'morning' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'evening' : 'night');
const BAND_NAME = { morning: '아침', day: '낮', evening: '저녁', night: '밤' };

export function initProps(ctx) {
  const desk = $('#desk');
  const light = document.createElement('div'); light.className = 'light'; light.setAttribute('aria-hidden', 'true'); light.innerHTML = '<i class="lt"></i>';
  const wrap = document.createElement('div'); wrap.className = 'deskprops'; wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', '책상 위 소품');
  wrap.innerHTML = `
    <button type="button" class="pp pp-cal"></button>
    <button type="button" class="pp pp-coffee"><svg viewBox="0 0 110 130" aria-hidden="true">
      <defs><clipPath id="cupClip"><path d="M24 46 L29 104 Q50 112 71 104 L76 46 Z"/></clipPath><linearGradient id="coffeeG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A5A34"/><stop offset="1" stop-color="#3A2012"/></linearGradient></defs>
      <ellipse cx="52" cy="117" rx="44" ry="9" fill="#EDE6D8"/><ellipse cx="52" cy="115" rx="31" ry="6" fill="#D9D0BE"/>
      <g class="steam" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="3" stroke-linecap="round"><path d="M40 38 q-6 -9 0 -17 q6 -8 0 -16"/><path d="M52 36 q-6 -9 0 -17 q6 -8 0 -16"/><path d="M64 38 q-6 -9 0 -17 q6 -8 0 -16"/></g>
      <path d="M76 56 q20 2 16 22 q-3 12 -16 13" fill="none" stroke="rgba(255,255,255,.78)" stroke-width="5" stroke-linecap="round"/>
      <path d="M24 46 L29 104 Q50 112 71 104 L76 46 Z" fill="rgba(255,255,255,.3)" stroke="rgba(255,255,255,.85)" stroke-width="1.5"/>
      <g clip-path="url(#cupClip)"><g class="liq"><rect x="20" y="46" width="60" height="72" fill="url(#coffeeG)"/><ellipse cx="50" cy="46" rx="26" ry="4.5" fill="#C4915E"/></g></g>
      <ellipse cx="50" cy="46" rx="26" ry="5" fill="none" stroke="rgba(255,255,255,.95)" stroke-width="1.5"/><path d="M33 58 L36 94" stroke="rgba(255,255,255,.7)" stroke-width="3" stroke-linecap="round"/></svg></button>
    <button type="button" class="pp pp-phone"></button>
    <button type="button" class="pp pp-plant"><svg viewBox="0 0 110 150" aria-hidden="true">
      <g class="leaves">${[[-62, .86, -1], [-32, .96, -1], [0, 1.06, 0], [32, .96, 1], [62, .86, 1]].map(([r, s, k]) => `<path class="lf" style="--r:${r};--s:${s};--k:${k}" d="M55 96 C40 78 42 48 55 22 C68 48 70 78 55 96Z"/>`).join('')}</g>
      <g class="flower"><circle cx="55" cy="16" r="4" fill="#F4D35E"/>${[0, 72, 144, 216, 288].map(a => `<ellipse cx="55" cy="7" rx="3.4" ry="5" fill="#FFF3F0" transform="rotate(${a} 55 16)"/>`).join('')}</g>
      <ellipse cx="55" cy="98" rx="27" ry="6" fill="#4A3020"/><path d="M28 100 H82 L76 142 Q55 150 34 142 Z" fill="#C4754A"/><rect x="24" y="94" width="62" height="11" rx="3" fill="#D68A5E"/><path d="M34 112 H76" stroke="rgba(0,0,0,.12)" stroke-width="2"/></svg></button>
    <button type="button" class="pp pp-pig"></button>
    <button type="button" class="pp pp-coins"></button>
    <button type="button" class="pp pp-spike"></button>`;
  desk.prepend(wrap); desk.prepend(light);
  const q = s => $(s, wrap), cal = q('.pp-cal'), coffee = q('.pp-coffee'), phone = q('.pp-phone'), plant = q('.pp-plant'), pig = q('.pp-pig'), coins = q('.pp-coins'), spike = q('.pp-spike');
  const label = (b, t) => b.setAttribute('aria-label', t);

  // 탁상 달력: 오늘 날짜와 오늘 지출
  function paintCal() {
    const d = new Date(), today = todayStr(), spent = sum(expenses(store.all().filter(t => t.date === today)));
    cal.innerHTML = `<span class="rings"></span><span class="mo">${d.getMonth() + 1}월</span><b class="dd">${d.getDate()}</b><span class="wd">${WEEK[d.getDay()]}요일</span><em class="sp ${spent ? '' : 'none'}">${spent ? `−${num(spent)}원` : '지출 없음'}</em>`;
    label(cal, `탁상 달력, ${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일, ${spent ? `오늘 지출 ${num(spent)}원` : '오늘 지출 없음'}. 가계부 달력 열기`);
  }
  // 커피잔: 카페 지출 비율만큼 차오른다
  let cupFirst = true;
  function paintCoffee() {
    const c = cafeShare(), lv = Math.min(1, c.ratio / CAFE_FULL);
    const set = () => { coffee.style.setProperty('--lv', lv.toFixed(3)); coffee.classList.toggle('hot', lv > 0.02); };
    if (cupFirst) { cupFirst = false; coffee.style.setProperty('--lv', '0'); requestAnimationFrame(() => requestAnimationFrame(set)); } else set();
    label(coffee, c.cafe ? `커피잔, 이번 달 카페 지출 ${num(c.cafe)}원, 아메리카노 ${c.cups}잔. 이달의 리포트 열기` : '커피잔, 이번 달 카페 지출 없음. 이달의 리포트 열기');
  }
  // 동전 더미: 오늘 쓸 수 있는 돈. 쓰면 줄어든다.
  let shownCoins = 0;
  function coinSvg(total, keep) {
    const w = 52, h = 7, cy0 = 122;
    const stack = Array.from({ length: total }, (_, i) => {
      const y = cy0 - i * h, kind = ['#E7C766|#B98E2E', '#D9DCDF|#8F949A', '#D7A16C|#9A6130'][i % 3].split('|');
      return `<g class="cn ${i >= keep ? 'gone' : ''}" style="--i:${i}"><path d="M${50 - w / 2} ${y} v${h - 1} a${w / 2} 8 0 0 0 ${w} 0 v-${h - 1}" fill="${kind[1]}"/><ellipse cx="50" cy="${y}" rx="${w / 2}" ry="8" fill="${kind[0]}"/><ellipse cx="50" cy="${y}" rx="${w / 2 - 6}" ry="5" fill="none" stroke="rgba(0,0,0,.14)" stroke-width="1"/></g>`;
    }).join('');
    return `<svg viewBox="0 0 100 140" aria-hidden="true"><ellipse cx="50" cy="130" rx="34" ry="8" fill="rgba(40,20,5,.22)"/>${stack || '<ellipse cx="50" cy="124" rx="26" ry="8" fill="none" stroke="rgba(60,40,20,.45)" stroke-width="2" stroke-dasharray="4 4"/>'}</svg>`;
  }
  function paintCoins() {
    const m = todayMoney(), n = m ? Math.min(14, Math.ceil(m.avail / COIN)) : 0, old = shownCoins;
    clearTimeout(paintCoins.t);
    if (n < old) { coins.innerHTML = coinSvg(old, n); paintCoins.t = setTimeout(() => { coins.innerHTML = coinSvg(n, n); }, 650); } else coins.innerHTML = coinSvg(n, n);
    shownCoins = n;
    label(coins, m ? `동전 더미, 오늘 쓸 수 있는 돈 ${num(m.avail)}원. 저축 목표에서 월 예산 보기` : '동전 더미, 월 예산 없음. 저축 목표에서 월 예산 정하기');
  }
  // 돼지저금통: 대표 저축 목표 달성률
  function paintPig() {
    const g = store.goals()[0], p = g ? Math.max(0, Math.min(100, goalProgress(g).pct)) : 0, off = (1 - p / 100).toFixed(3);
    pig.innerHTML = `<svg viewBox="0 0 130 100" aria-hidden="true"><defs><linearGradient id="pigFill" gradientUnits="userSpaceOnUse" x1="0" y1="22" x2="0" y2="92"><stop offset="${off}" stop-color="#F6D6DC"/><stop offset="${off}" stop-color="#E58BA0"/></linearGradient></defs>
      <ellipse cx="62" cy="94" rx="42" ry="5" fill="rgba(40,20,5,.25)"/><path d="M22 56 q-13 -3 -11 -14 q3 -5 7 -1" fill="none" stroke="#C9687F" stroke-width="4" stroke-linecap="round"/>
      <g fill="url(#pigFill)" stroke="#C9687F" stroke-width="1.6"><rect x="38" y="72" width="13" height="19" rx="5"/><rect x="74" y="72" width="13" height="19" rx="5"/><ellipse cx="62" cy="52" rx="42" ry="30"/><path d="M82 28 L97 13 L102 35 Z"/><ellipse cx="104" cy="55" rx="12" ry="10"/></g>
      <circle cx="101" cy="54" r="1.8" fill="#8A3A50"/><circle cx="108" cy="54" r="1.8" fill="#8A3A50"/><circle cx="92" cy="43" r="2.6" fill="#3A2020"/><path d="M50 24 h22" stroke="#8A3A50" stroke-width="4" stroke-linecap="round"/></svg><b class="pg">${g ? Math.floor(p) + '%' : ''}</b>`;
    label(pig, g ? `돼지저금통, ${g.dest || g.name} ${Math.floor(p)}%. 저축 목표 열기` : '돼지저금통, 저축 목표 없음. 저축 목표 열기');
  }
  // 스마트폰: 7일 안의 고정지출 알림
  const clock = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const when = diff => (diff === 0 ? '오늘' : `${diff}일 후`);
  function paintPhone() {
    const up = upcoming(), first = up[0];
    phone.innerHTML = `<span class="scr"><b class="clk">${clock()}</b>${first ? `<span class="noti"><i class="ic"></i><span><em>${when(first.diff)} ${esc(first.r.title)} 결제</em><b>${num(first.r.amount)}원</b></span></span>${up.length > 1 ? `<small class="more">외 ${up.length - 1}건</small>` : ''}` : '<span class="noti none"><span><em>7일 안에 결제할 게 없어요</em></span></span>'}</span><i class="cam"></i>`;
    label(phone, first ? `스마트폰, ${when(first.diff)} ${first.r.title} 결제 ${num(first.r.amount)}원${up.length > 1 ? ` 외 ${up.length - 1}건` : ''}` : '스마트폰, 7일 안에 결제 예정 없음');
  }
  // 영수증 꽂이: 읽었지만 등록하지 않은 영수증
  function paintSpike() {
    const ds = store.drafts(), n = ds.length, shown = Math.min(n, 7);
    spike.innerHTML = `<svg viewBox="0 0 100 124" aria-hidden="true"><ellipse cx="50" cy="114" rx="36" ry="8" fill="#6E4A2C"/><ellipse cx="50" cy="111" rx="36" ry="8" fill="#9C6C42"/><ellipse cx="50" cy="110" rx="30" ry="6" fill="#B3815A"/>
      <rect x="48.3" y="16" width="3.4" height="94" rx="1.6" fill="#B9BDC2"/>
      ${Array.from({ length: shown }, (_, i) => `<g transform="translate(50 ${102 - i * 11}) rotate(${(i % 2 ? 1 : -1) * (3 + (i * 7) % 6)})" class="slip"><path d="M-21 -8 H21 V8 L17 5.5 L13 8 L9 5.5 L5 8 L1 5.5 L-3 8 L-7 5.5 L-11 8 L-15 5.5 L-19 8 L-21 6Z" fill="#FCF9F0" stroke="#D3CCBA" stroke-width="1"/><path d="M-14 -3 H10 M-14 1 H4" stroke="#CFC7B4" stroke-width="1.4" stroke-linecap="round"/></g>`).join('')}
      <path d="M50 8 L47 18 H53Z" fill="#D8DBDF"/></svg>${n > 7 ? `<b class="pg">+${n - 7}</b>` : ''}`;
    const rv = ds.filter(d => (d.r.review || []).length).length;
    label(spike, n ? `영수증 꽂이, 등록하지 않은 영수증 ${n}장${rv ? `, 확인 필요 ${rv}장` : ''}. 영수증 스캔 열기` : '영수증 꽂이, 등록하지 않은 영수증 없음. 영수증 스캔 열기');
  }
  // 화분: 예산 대비 지출
  function paintPlant() {
    const p = plantState(); plant.dataset.s = p.s;
    label(plant, `화분, ${{ good: '싱싱함', ok: '보통', bad: '시들었음' }[p.s]}${p.pace == null ? ', 월 예산 없음' : ''}. 저축 목표에서 예산 보기`);
  }
  // 창문 빛: 현재 시각
  const hourNow = () => { const h = new URLSearchParams(location.search).get('hour'); return h !== null && h !== '' && !isNaN(+h) ? +h % 24 : new Date().getHours(); };   // ?hour=21 로 시간대를 미리 볼 수 있다
  const paintLight = () => { light.dataset.t = timeBand(hourNow()); };

  const paintAll = () => { paintCal(); paintCoffee(); paintCoins(); paintPig(); paintPhone(); paintSpike(); paintPlant(); paintLight(); };
  store.subscribe(paintAll); paintAll();
  setInterval(paintAll, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) paintAll(); });

  // 말풍선
  bindTip(cal, () => { const spent = sum(expenses(store.all().filter(t => t.date === todayStr()))); return `<b>오늘 지출 ${spent ? num(spent) + '원' : '없음'}</b><br><small>눌러서 가계부 달력 열기</small>`; });
  bindTip(coffee, () => { const c = cafeShare(); return c.cafe ? `<b>이번 달 카페 = 아메리카노 ${c.cups}잔</b><br>${num(c.cafe)}원 · 전체 지출의 ${(c.ratio * 100).toFixed(c.ratio < .1 ? 1 : 0)}%<br><small>컵이 가득 차면 25% · 눌러서 리포트 열기</small>` : '<b>이번 달 카페 지출이 없어요</b><br><small>눌러서 리포트 열기</small>'; });
  bindTip(coins, () => {
    const m = todayMoney();
    return m ? `<b>오늘 쓸 수 있는 돈 ${num(m.avail)}원</b><br>남은 예산 ${num(Math.max(0, m.remain + m.spentToday))}원 ÷ 남은 ${m.left}일 = 하루 ${num(m.base)}원${m.spentToday ? `<br>오늘 이미 ${num(m.spentToday)}원 썼어요` : ''}<br><small>동전 1개 = ${num(COIN)}원</small>` : '<b>월 예산을 정하면 오늘 쓸 수 있는 돈이 보여요</b><br><small>눌러서 저축 목표에서 정하기</small>';
  });
  bindTip(pig, () => { const g = store.goals()[0]; if (!g) return '<b>저축 목표가 없어요</b><br><small>눌러서 목표 만들기</small>'; const p = goalProgress(g); return `<b>${esc(g.name)} ${Math.floor(p.pct)}%</b><br>${num(p.saved)}원 / ${num(g.amount)}원<br><small>눌러서 저축 목표 열기</small>`; });
  bindTip(phone, () => { const up = upcoming(); return up.length ? up.slice(0, 3).map(u => `${when(u.diff)} ${esc(u.r.title)} ${num(u.r.amount)}원`).join('<br>') + `<br><small>${up[0].r.category === '구독' ? '눌러서 구독 탐정 열기' : '눌러서 가계부 달력 열기'}</small>` : '<b>7일 안에 결제할 고정지출이 없어요</b>'; });
  bindTip(spike, () => { const ds = store.drafts(), rv = ds.filter(d => (d.r.review || []).length).length; return ds.length ? `<b>등록하지 않은 영수증 ${ds.length}장</b>${rv ? `<br>확인이 필요한 것 ${rv}장` : ''}<br><small>눌러서 영수증 스캔 열기</small>` : '<b>꽂아 둔 영수증이 없어요</b><br>읽고 등록하지 않은 영수증이 여기 꽂혀요'; });
  bindTip(plant, () => {
    const p = plantState();
    if (p.pace == null) return '<b>화분은 보통 상태예요</b><br>월 예산을 정하면 지출에 따라 싱싱해지거나 시들어요<br><small>눌러서 저축 목표에서 정하기</small>';
    return `<b>${{ good: '싱싱해요', ok: '보통이에요', bad: '시들었어요' }[p.s]}</b><br>이번 달 변동지출 ${num(p.spent)}원 · 오늘까지 쓸 수 있는 예산의 ${Math.round(p.pace * 100)}%<br><small>90% 이하 싱싱 · 110% 초과 시듦</small>`;
  });

  // 연결: 눌러서 해당 기능으로
  cal.onclick = () => ctx.open('calendar', { date: todayStr() });
  coffee.onclick = () => ctx.open('report');
  coins.onclick = pig.onclick = plant.onclick = () => ctx.open('saving');
  spike.onclick = () => ctx.open('scan');
  phone.onclick = () => { const f = upcoming()[0]; ctx.open(f && f.r.category === '구독' ? 'subs' : 'calendar', f && f.r.category !== '구독' ? { date: todayStr() } : undefined); };
}
