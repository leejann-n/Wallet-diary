// 지갑 카드 앞면에 찍히는 한 줄 요약. 기존 계산 함수를 읽기만 하고 데이터는 바꾸지 않는다.
import { store } from './store.js';
import { expenses, sum, vsPrev, noSpend } from './stats.js';
import { goalProgress } from './savings.js';
import { thisYm, todayStr, ymAdd } from './util.js';

const num = n => Math.round(n).toLocaleString('ko-KR');

export function cardSummaries() {
  const today = todayStr(), ym = thisYm();
  const out = {};

  const spentToday = sum(expenses(store.all().filter(t => t.date === today)));
  out.calendar = spentToday ? `오늘 -${num(spentToday)}` : '오늘 지출 없음';

  const scanned = store.all().filter(t => t.image).length;
  out.scan = scanned ? `스캔 ${scanned}장` : '영수증 0장';

  const v = vsPrev(ym), day = +today.slice(8);
  const up = v.cats.filter(c => c.prev > 0 && c.diff > 0).sort((a, b) => b.diff / b.prev - a.diff / a.prev)[0];
  if (!v.total) out.report = '기록 없음';
  else if (day >= 10 && up) out.report = `${up.name} +${Math.round(up.diff / up.prev * 100)}%`;   // 월초에는 지난달 전체와 비교하면 오해를 부르므로 합계만 보여준다
  else out.report = `지출 ${num(v.total)}`;

  const ns = noSpend(today);
  out.challenge = !store.all().length ? '오늘부터 시작' : ns.current ? `연속 ${ns.current}일` : '오늘은 지출 있음';

  const g = store.goals()[0];
  out.saving = g ? `${g.dest || g.name} ${Math.floor(goalProgress(g, today).pct)}%` : '목표 만들기';

  const months = [ymAdd(ym, -2), ymAdd(ym, -1), ym];
  const subs = store.recurring().filter(r => r.category === '구독');
  const suspects = subs.filter(s => s.start <= months[0] && months.every(m => !store.subUsed(s.id, m)));
  out.subs = !subs.length ? '구독 없음' : suspects.length ? `용의자 ${suspects.length}명` : '용의자 없음';
  return out;
}
