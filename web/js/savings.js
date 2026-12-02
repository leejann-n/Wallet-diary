// 저축 목표 계산: 매월 (월 예산 - 그 달 변동지출)이 자동으로 쌓이고, 수동 적립이 더해진다.
import { store } from './store.js';
import { habit, sum } from './stats.js';
import { daysIn, parseYmd, todayStr, ymAdd, ymOf } from './util.js';

// asOf 날짜까지 그 달에 쌓인 금액. 이번 달은 예산을 지난 날짜만큼만 인정해서(일할) 월초에 몰아서 적립된 것처럼 보이지 않게 한다.
export function monthPool(ym, today = todayStr(), asOf = today) {
  const budget = store.budget(), asYm = ymOf(asOf);
  if (!budget || ym > asYm || ym > ymOf(today)) return 0;
  if (ym < asYm) return Math.max(0, Math.round(budget - sum(habit(store.inMonth(ym)))));
  const day = +asOf.slice(8), spent = sum(habit(store.inMonth(ym).filter(t => t.date <= asOf)));
  return Math.max(0, Math.round(budget * day / daysIn(ym) - spent));
}

export function goalProgress(g, today = todayStr()) {
  const cur = ymOf(today), goals = store.goals();
  let auto = 0;
  if (g.auto) {
    for (let ym = ymOf(g.start); ym <= cur; ym = ymAdd(ym, 1)) {
      const n = goals.filter(x => x.auto && ymOf(x.start) <= ym).length || 1;   // 자동 적립 목표가 여럿이면 똑같이 나눈다
      const pool = ym === ymOf(g.start) ? Math.max(0, monthPool(ym, today) - monthPool(ym, today, g.start)) : monthPool(ym, today);   // 목표를 만든 날 이전에 쌓인 돈은 받지 않는다
      auto += pool / n;
    }
  }
  auto = Math.round(auto);
  const manual = g.deposits.reduce((a, d) => a + d.amount, 0), saved = auto + manual;
  const pct = g.amount ? Math.min(100, saved / g.amount * 100) : 0, remaining = Math.max(0, g.amount - saved);
  const elapsed = Math.max(1, Math.round((parseYmd(today) - parseYmd(g.start)) / 86400000) + 1), perDay = saved / elapsed;
  let eta = null;
  if (remaining === 0) eta = 'done';
  else if (perDay > 0) { const d = parseYmd(today); d.setDate(d.getDate() + Math.ceil(remaining / perDay)); eta = d; }
  return { auto, manual, saved, pct, remaining, perDay, eta };
}

export function etaText(g, p, today = todayStr()) {
  const verb = g.theme === 'trip' ? '출발 가능' : '목표 달성';
  if (p.eta === 'done') return g.theme === 'trip' ? '출발할 준비 완료!' : '목표를 달성했어요!';
  if (!p.eta) return '아직 쌓이는 속도가 없어요. 월 예산을 정하거나 적립해 보세요.';
  const sameYear = p.eta.getFullYear() === +today.slice(0, 4);
  return `이 속도면 ${sameYear ? '' : p.eta.getFullYear() + '년 '}${p.eta.getMonth() + 1}월 ${p.eta.getDate()}일에 ${verb}!`;
}
