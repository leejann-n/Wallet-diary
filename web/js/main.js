import { initWallet } from './wallet.js';
import { initNotes } from './notes.js';
import { initInside } from './inside.js';
import { initProps } from './props.js';
import { store } from './store.js';
import { makeSample } from './seed.js';
import { monthTotals } from './stats.js';
import { $, thisYm, won } from './util.js';
import { env } from './env.js';

const ctx = {
  loadSample() { store.replaceAll(makeSample()); },
};
const wallet = initWallet(ctx);
initNotes();
initInside(ctx);
initProps(ctx);

// 지갑 겉면의 잔액(가죽에 각인된 느낌)
function paintBalance() {
  const t = monthTotals(thisYm());
  $('#balance').textContent = t.count ? (t.balance < 0 ? '-' : '') + won(Math.abs(t.balance)) : '-';
}
store.subscribe(paintBalance);
paintBalance();

$('#seedBtn').onclick = () => {
  if (store.all().length && !store.isSample() && !confirm('지금 기록한 거래가 샘플 데이터로 바뀝니다. 계속할까요?')) return;
  ctx.loadSample();
};
$('#resetBtn').onclick = () => { if (confirm('모든 거래와 메모를 지울까요? 되돌릴 수 없습니다.')) store.reset(); };

// 정적 데모(GitHub Pages): 처음 방문하면 빈 지갑 대신 샘플 데이터를 바로 채운다. 한 번만 하므로 '초기화' 뒤에는 다시 채우지 않는다.
env.ready.then(() => {
  if (!env.demo || localStorage.getItem('wallet.demoSeeded')) return;
  localStorage.setItem('wallet.demoSeeded', '1');
  if (!store.all().length) ctx.loadSample();
});
