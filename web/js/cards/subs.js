// 구독 탐정: 고정지출 중 '구독'만 모아서 보여 주고, 3개월 연속 사용 체크가 없는 구독을 수배 전단으로 지목한다.
import { store } from '../store.js';
import { el, esc, thisYm, won, ymAdd } from '../util.js';
import { UNITS, convert, unitById } from './report-text.js';

const glass = (cls = '') => `<svg class="glass ${cls}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="26" cy="26" r="17" fill="rgba(255,255,255,.55)" stroke="#3b2a1a" stroke-width="5"/>
  <path d="M38 38l20 20" stroke="#3b2a1a" stroke-width="8" stroke-linecap="round"/><path d="M17 20a11 11 0 0 1 9-7" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;

export function mountSubs(body) {
  const root = el('<div class="sb"></div>');
  body.innerHTML = ''; body.appendChild(root);
  let unit = 'chicken';
  const off = store.subscribe(() => { if (root.isConnected) paint(); else off(); });

  function paint() {
    const ym = thisYm(), months = [ymAdd(ym, -2), ymAdd(ym, -1), ym];
    const subs = store.recurring().filter(r => r.category === '구독');
    if (!subs.length) { root.innerHTML = '<div class="empty-card"><b>등록된 구독이 없어요</b><span>고정지출 중 카테고리가 ‘구독’인 항목이 여기에 모여요. 지갑 아래의 샘플 데이터로 먼저 둘러볼 수 있어요.</span></div>'; return; }

    const totalM = subs.reduce((a, s) => a + s.amount, 0);
    // 3개월 연속 체크가 없는 구독. 아직 3개월이 안 된 구독은 지목하지 않는다.
    const suspects = subs.filter(s => s.start <= months[0] && months.every(m => !store.subUsed(s.id, m)));
    const saveYear = suspects.reduce((a, s) => a + s.amount * 12, 0), u = unitById(unit), c = convert(saveYear, u);

    root.innerHTML = `
      <div class="sb-top">${glass('scan')}<div><h4>구독 탐정</h4><p>${suspects.length ? `수상한 구독 <b>${suspects.length}개</b>를 찾았어요.` : '수상한 구독이 없어요. 모두 꾸준히 쓰고 있네요!'}</p></div>
        <div class="sb-total"><span>전체 구독료</span><b>월 ${won(totalM)}</b><small>1년이면 ${won(totalM * 12)}</small></div></div>

      <section class="sb-sec"><h5>용의자</h5>
        ${suspects.length ? `<div class="posters">${suspects.map((s, i) => `<article class="poster" style="--tilt:${i % 2 ? 1.4 : -1.6}deg">
            <div class="p-title">수배</div><div class="p-photo">${glass()}<span>${esc(s.title.slice(0, 1))}</span></div>
            <dl><div><dt>용의자</dt><dd>${esc(s.title)}</dd></div><div><dt>혐의</dt><dd>3개월 무단 결제</dd></div><div><dt>피해 예상</dt><dd class="amt">1년이면 ${won(s.amount * 12)}</dd></div></dl>
            <p class="p-note">사용하고 있다면 아래 목록에서 ‘이번 달 사용했어요’를 눌러 혐의를 풀어 주세요.</p></article>`).join('')}</div>
          <div class="sb-save"><span>지목된 구독을 해지하면 1년에 <b>${won(saveYear)}</b> 절약</span><span class="eq">= ${u.icon} ${u.name} <b>${c.shown}${u.counter}</b></span>
            <div class="chips">${UNITS.map(x => `<button class="chip ${x.id === unit ? 'on' : ''}" data-u="${x.id}">${x.icon} ${x.name}</button>`).join('')}</div></div>`
          : '<p class="rp-note">3개월 연속으로 사용 체크가 없는 구독이 생기면 여기에 수배 전단이 붙어요.</p>'}
      </section>

      <section class="sb-sec"><h5>내 구독 ${subs.length}개</h5>
        <p class="rp-note" style="margin:-4px 0 10px">실제로 썼는지는 가계부만으로 알 수 없어요. 이번 달에 썼다면 체크해 주세요.</p>
        <ul class="sb-list">${subs.map(s => {
          const used = store.subUsed(s.id, ym), sus = suspects.includes(s);
          return `<li class="${sus ? 'sus' : ''}"><div class="nm"><b>${esc(s.title)}</b><small>매월 ${s.day}일</small></div>
            <div class="mo">월 ${won(s.amount)}</div><div class="yr">연 ${won(s.amount * 12)}</div>
            <div class="dots" title="최근 3개월 사용 체크">${months.map(m => `<i class="${store.subUsed(s.id, m) ? 'on' : ''}" title="${m}"></i>`).join('')}</div>
            <button class="used ${used ? 'on' : ''}" data-id="${s.id}" aria-pressed="${used}">${used ? '✓ 이번 달 사용했어요' : '이번 달 사용했어요'}</button></li>`;
        }).join('')}</ul></section>`;

    root.querySelectorAll('.used').forEach(b => b.onclick = () => store.toggleSubUsed(b.dataset.id, ym));
    root.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { unit = b.dataset.u; paint(); });
  }
  paint();
}
