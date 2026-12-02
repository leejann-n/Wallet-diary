// 집계 함수. 화면(리포트)과 AI 해설 요약이 같은 숫자를 쓰도록 한 곳에 모아 둔다.
import { WEEK, parseYmd, ymAdd } from './util.js';
import { store } from './store.js';

export const expenses = list => list.filter(t => t.type === '지출');
// 월세·구독처럼 매달 자동으로 나가는 돈은 소비 습관이 아니므로 요일/기분/자주 간 곳 통계에서는 뺀다.
export const habit = list => expenses(list).filter(t => !t.fixed);
export const sum = list => list.reduce((a, t) => a + t.amount, 0);

export function monthTotals(ym) {
  const list = store.inMonth(ym);
  const income = sum(list.filter(t => t.type === '수입')), expense = sum(expenses(list));
  return { income, expense, balance: income - expense, count: list.length };
}

export function byCategory(list) {
  const m = {};
  expenses(list).forEach(t => { m[t.category] = (m[t.category] || 0) + t.amount; });
  return Object.entries(m).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
}

export function byWeekday(list) {
  const out = WEEK.map(name => ({ name, amount: 0, count: 0 }));
  habit(list).forEach(t => { const o = out[parseYmd(t.date).getDay()]; o.amount += t.amount; o.count++; });
  return out;
}

const BANDS = [['새벽', 0, 5], ['아침', 6, 10], ['점심', 11, 14], ['오후', 15, 17], ['저녁', 18, 21], ['밤', 22, 23]];
export function byTimeBand(list) {
  const out = BANDS.map(([name]) => ({ name, amount: 0, count: 0 }));
  habit(list).forEach(t => {
    if (!t.time) return;
    const h = +t.time.slice(0, 2), i = BANDS.findIndex(([, lo, hi]) => h >= lo && h <= hi);
    if (i >= 0) { out[i].amount += t.amount; out[i].count++; }
  });
  return out;
}

export function moodStats(list) {
  const m = { 만족: { count: 0, amount: 0 }, 그냥: { count: 0, amount: 0 }, 후회: { count: 0, amount: 0 }, 없음: { count: 0, amount: 0 } };
  habit(list).forEach(t => { const o = m[t.mood] || m.없음; o.count++; o.amount += t.amount; });
  return m;
}

export function topStores(list, n = 5) {
  const m = {};
  habit(list).forEach(t => { const o = m[t.store || '(이름 없음)'] ||= { store: t.store || '(이름 없음)', count: 0, amount: 0 }; o.count++; o.amount += t.amount; });
  return Object.values(m).sort((a, b) => b.count - a.count || b.amount - a.amount).slice(0, n);
}

export function vsPrev(ym) {
  const cur = byCategory(store.inMonth(ym)), prev = byCategory(store.inMonth(ymAdd(ym, -1)));
  const cm = Object.fromEntries(cur.map(c => [c.name, c.amount])), pm = Object.fromEntries(prev.map(c => [c.name, c.amount]));
  const names = [...new Set([...Object.keys(cm), ...Object.keys(pm)])];
  const cats = names.map(name => ({ name, cur: cm[name] || 0, prev: pm[name] || 0, diff: (cm[name] || 0) - (pm[name] || 0) })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const total = sum(cur.map(c => ({ amount: c.amount }))), ptotal = sum(prev.map(c => ({ amount: c.amount })));
  return { total, prevTotal: ptotal, diff: total - ptotal, pct: ptotal ? Math.round((total - ptotal) / ptotal * 100) : null, cats };
}

// AI에 보내는 요약. 개별 거래(사용처·금액·메모 원문 목록)는 넣지 않고 집계 값만 보낸다.
export function buildSummary(ym) {
  const list = store.inMonth(ym), v = vsPrev(ym);
  return {
    month: ym,
    totalExpense: sum(expenses(list)),
    fixedExpense: sum(expenses(list).filter(t => t.fixed)),   // 월세·구독 등 매달 자동으로 나가는 돈(요일/기분/사용처 통계에서는 제외됨)
    categories: byCategory(list).map(c => ({ name: c.name, amount: c.amount })),
    weekday: byWeekday(list).map(w => ({ day: w.name, amount: w.amount, count: w.count })),
    timeBand: byTimeBand(list).map(b => ({ band: b.name, amount: b.amount, count: b.count })),
    vsLastMonth: { diff: v.diff, pct: v.pct, categories: v.cats.slice(0, 5).map(c => ({ name: c.name, diff: c.diff })) },
    mood: Object.fromEntries(Object.entries(moodStats(list)).map(([k, o]) => [k, { count: o.count, amount: o.amount }])),
    topStores: topStores(list, 5),
  };
}

/* ---------- 무지출 ---------- */
// 지출 0원인 날: 고정지출(월세·구독 등 자동 등록분)은 세지 않는다. 첫 거래 기록일 전과 오늘 이후는 세지 않는다.
export function noSpend(today) {
  const all = store.all();
  if (!all.length) return { days: [], current: 0, best: 0, todaySpent: false, prevStreak: 0, first: '' };
  const spent = new Set(habit(all).map(t => t.date));
  const first = all.reduce((m, t) => (t.date < m ? t.date : m), all[0].date);
  const days = [];
  for (let d = parseYmd(first); ymdLocal(d) <= today; d.setDate(d.getDate() + 1)) { const date = ymdLocal(d); days.push({ date, none: !spent.has(date) }); }
  let best = 0, run = 0;
  days.forEach(x => { run = x.none ? run + 1 : 0; best = Math.max(best, run); });
  const last = days[days.length - 1], todaySpent = !!last && !last.none;
  let current = 0;
  for (let i = days.length - 1; i >= 0 && days[i].none; i--) current++;
  let prevStreak = 0;           // 오늘 지출로 끊겼을 때, 어제까지 이어지던 기록
  if (todaySpent) for (let i = days.length - 2; i >= 0 && days[i].none; i--) prevStreak++;
  return { days, current, best, todaySpent, prevStreak, first };
}
const ymdLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
