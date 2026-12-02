// 샘플 데이터: 최근 3개월, 배달·카페 지출이 많은 직장인. 같은 날짜에는 항상 같은 결과가 나오도록 시드를 고정한다.
import { DEFAULT_CARDS } from './constants.js';
import { pad, parseYmd, todayStr, ymAdd, ymd, ymOf } from './util.js';

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function makeSample(today = todayStr()) {
  const R = rng(20260311), p = x => R() < x, pick = a => a[Math.floor(R() * a.length)];
  const between = (lo, hi, step = 100) => Math.round((lo + R() * (hi - lo)) / step) * step;
  const time = (h, m = 0) => `${pad(Math.min(23, h + (R() < .5 ? 0 : 1)))}:${pad(Math.floor((m + R() * 40) % 60))}`;
  const moodOf = w => { const x = R(); let a = 0; for (const [k, v] of Object.entries(w)) { a += v; if (x < a) return k; } return '없음'; };

  const SH = DEFAULT_CARDS[0].id, KK = DEFAULT_CARDS[1].id;
  const txs = [];
  let n = 0;
  const add = (date, o) => txs.push({ id: 's' + (++n), date, time: '', memo: '', fixed: false, mood: '없음', payment: SH, type: '지출', ...o });

  const startYm = ymAdd(ymOf(today), -2);
  for (let d = parseYmd(startYm + '-01'); ymd(d) <= today; d.setDate(d.getDate() + 1)) {
    const date = ymd(d), dow = d.getDay(), dom = d.getDate(), wk = dow >= 1 && dow <= 5;
    if (dom === 1) add(date, { type: '수입', amount: 3200000, category: '월급', store: '(주)한빛소프트', payment: 'bank' });
    if (dom === 14 && p(.6)) add(date, { type: '수입', amount: 100000, category: '용돈', store: '부모님', payment: 'bank' });
    // 무지출 데이: 주말 38%, 평일 6%는 아무것도 쓰지 않는다
    const gap = Math.round((parseYmd(today) - d) / 86400000);
    const runMid = d.getMonth() === parseYmd(today).getMonth() - 1 + (parseYmd(today).getMonth() === 0 ? 12 : 0) && dom >= 10 && dom <= 17;   // 지난달에 8일 연속 무지출
    if (gap <= 4 || runMid) continue;                                  // 최근 5일(오늘 포함)은 아직 안 쓴 상태
    if (p(wk ? .06 : .38)) continue;
    const M = w => moodOf(w);
    if (wk) {
      if (p(.7)) add(date, { category: '교통', store: '지하철', amount: 2800, time: '08:' + pad(Math.floor(R() * 40)), mood: M({ 그냥: .85 }) });
      if (p(.9)) add(date, { category: '식비', store: pick(['한솥도시락', '김밥천국', '국밥집 24시', '서브웨이', '회사 앞 백반집']), amount: between(8000, 13000), time: time(12, 0), mood: M({ 만족: .4, 그냥: .45, 후회: .05 }) });
      if (p(.8)) {
        const star = p(.6);
        add(date, { category: '카페', store: star ? '스타벅스' : pick(['이디야커피', '메가커피', '컴포즈커피']), amount: star ? 4500 : between(2000, 5500), time: time(13, 0), payment: p(.4) ? KK : SH, mood: M({ 만족: .35, 그냥: .5, 후회: .05 }) });
      }
      const conv = dow === 2 ? 1.7 : .2;   // 화요일 편의점 몰림
      for (let k = 0; k < 2; k++) if (p(k === 0 ? Math.min(conv, .95) : Math.max(0, conv - 1) )) add(date, { category: '식비', store: pick(['GS25', 'CU', '세븐일레븐']), amount: between(3000, 9500, 100), time: time(21, 0), payment: p(.5) ? KK : SH, mood: M({ 후회: .45, 그냥: .4, 만족: .1 }) });
      if (p(.5)) add(date, { category: '배달', store: pick(['배달의민족 BHC치킨', '쿠팡이츠 맘스터치', '배달의민족 엽기떡볶이', '요기요 도미노피자', '배달의민족 족발집']), amount: between(15000, 32000, 500), time: time(19, 30), mood: M({ 후회: .4, 만족: .35, 그냥: .2 }) });
    } else {
      if (p(.8)) add(date, { category: '식비', store: pick(['고깃집', '파스타집', '초밥집', '쌀국수집']), amount: between(12000, 38000, 500), time: time(18, 0), mood: M({ 만족: .6, 그냥: .3 }) });
      if (p(.55)) add(date, { category: '카페', store: pick(['스타벅스', '블루보틀', '동네 로스터리']), amount: pick([4500, 6000, 6500]), time: time(14, 0), mood: M({ 만족: .5, 그냥: .4 }) });
      if (p(.55)) add(date, { category: '배달', store: pick(['배달의민족 BHC치킨', '요기요 도미노피자', '쿠팡이츠 맘스터치']), amount: between(16000, 34000, 500), time: time(19, 0), mood: M({ 후회: .35, 만족: .4, 그냥: .2 }) });
      if (p(.2)) add(date, { category: '쇼핑', store: pick(['쿠팡', '무신사', '올리브영']), amount: between(12000, 89000, 1000), time: time(15, 0), mood: M({ 후회: .45, 만족: .35, 그냥: .15 }) });
    }
    if (p(.02)) add(date, { category: '의료', store: pick(['동네 약국', '이비인후과']), amount: between(5000, 30000, 500), time: time(10, 0), mood: '그냥' });
    if (p(.012)) add(date, { category: '경조사', store: '축의금', amount: pick([50000, 100000]), mood: '없음' });
  }
  // 모든 쇼핑 중 일부는 큰 금액
  txs.filter(t => t.category === '쇼핑').slice(0, 3).forEach((t, i) => { t.amount = [159000, 89000, 129000][i]; t.mood = i === 1 ? '만족' : '후회'; });

  // 약 12%는 감정 태그 없음
  txs.forEach(t => { if (t.type === '지출' && p(.12)) t.mood = '없음'; });

  // 현금: 지난달에 용돈 8만원을 현금으로 받고 소액을 현금으로 썼다(지갑 속 지폐 장수 계산용). 난수를 쓰지 않아 위의 샘플은 그대로다.
  const cm = ymAdd(startYm, 1);
  [[cm + '-05', { type: '수입', category: '용돈', store: '명절 용돈(현금)', amount: 80000 }], [cm + '-12', { category: '식비', store: '포장마차 떡볶이', amount: 12000 }],
    [cm + '-19', { category: '쇼핑', store: '동네 꽃집', amount: 14500 }], [cm + '-23', { category: '교통', store: '택시', amount: 5500 }]]
    .forEach(([date, o], i) => txs.push({ id: 'sc' + (i + 1), date, time: '', memo: '', fixed: false, mood: '없음', type: '지출', payment: 'cash', ...o }));

  const recurring = [
    ['월세', 450000, '주거/통신', 1, 'bank'], ['통신비', 55000, '주거/통신', 10, SH],
    ['넷플릭스', 13500, '구독', 5, SH], ['유튜브 프리미엄', 14900, '구독', 12, SH], ['쿠팡와우', 7890, '구독', 18, SH],
    ['헬스장', 50000, '구독', 3, SH], ['멜론', 10900, '구독', 20, SH],
  ].map(([title, amount, category, day, payment], i) => ({ id: 'rs' + i, title, amount, category, day, payment, start: startYm }));

  // 구독 사용 체크: 넷플릭스·유튜브는 꾸준히, 쿠팡와우는 최근 두 달만. 헬스장·멜론은 한 번도 안 써서 '용의자'가 된다.
  const m0 = startYm, m1 = ymAdd(startYm, 1), m2 = ymAdd(startYm, 2);
  const subChecks = { rs2: [m0, m1, m2], rs3: [m0, m1, m2], rs4: [m1, m2], rs5: [], rs6: [] };
  const goals = [
    { id: 'gs1', name: '오사카 여행', dest: '오사카', theme: 'trip', amount: 1500000, auto: true, celebrated: false, start: startYm + '-01',
      deposits: [{ date: ymAdd(startYm, 1) + '-03', amount: 100000 }, { date: ymAdd(startYm, 2) + '-02', amount: 50000 }] },
    { id: 'gs2', name: '비상금 통장', theme: 'pig', amount: 1000000, auto: false, celebrated: false, start: startYm + '-01',
      deposits: [{ date: startYm + '-20', amount: 200000 }, { date: ymAdd(startYm, 1) + '-20', amount: 300000 }, { date: ymAdd(startYm, 2) + '-01', amount: 100000 }] },
  ];
  const shop = [{ id: 'sh1', name: '샴푸', amount: 9800, done: false, txId: '' }, { id: 'sh2', name: '계란 한 판', amount: 7500, done: false, txId: '' }, { id: 'sh3', name: '건전지', amount: 0, done: false, txId: '' }];
  const pledges = { [ymAdd(startYm, 2)]: '배달은 주 1회만!\n카페는 텀블러 챙기기' };
  return { txs, cards: DEFAULT_CARDS.map(c => ({ ...c })), recurring, recDone: [], sample: true, budget: 1200000, goals, subChecks, shop, pledges };
}
