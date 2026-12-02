// 가계부 달력: 월간 달력(날짜별 수입/지출), 월 요약과 지난달 대비, 날짜 상세(추가·수정·삭제), 자주 쓰는 지출 원터치 추가
import { store } from '../store.js';
import { EXPENSE_CATS, INCOME_CATS, MOODS, MOOD_ICON, catIcon } from '../constants.js';
import { byCategory, expenses, monthTotals, sum, vsPrev } from '../stats.js';
import { WEEK, daysIn, el, esc, pad, thisYm, todayStr, won, ymAdd, ymOf } from '../util.js';

const compact = n => n >= 100000 ? (n / 10000).toFixed(n >= 1000000 ? 0 : 1).replace(/\.0$/, '') + '만' : n.toLocaleString();

export function mountCalendar(body, ctx) {
  const today = todayStr();
  const startDate = ctx.params && ctx.params.date;
  let ym = startDate ? ymOf(startDate) : thisYm(), sel = startDate || (ymOf(today) === ym ? today : null), mode = 'list', editId = null;
  const root = el('<div class="cal"></div>');
  body.innerHTML = ''; body.appendChild(root);
  const off = store.subscribe(() => { if (root.isConnected) paint(); else off(); });

  /* 자주 쓰는 지출: 최근 90일 동안 같은 사용처+같은 금액이 3번 이상 나온 것(고정지출 제외) */
  function frequent() {
    const from = (() => { const d = new Date(); d.setDate(d.getDate() - 90); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
    const m = {};
    store.all().filter(t => t.type === '지출' && !t.fixed && t.store && t.date >= from).forEach(t => {
      const k = t.store + '|' + t.amount, o = m[k] ||= { n: 0, last: t };
      o.n++; if (t.date >= o.last.date) o.last = t;
    });
    return Object.values(m).filter(o => o.n >= 3).sort((a, b) => b.n - a.n).slice(0, 5).map(o => o.last);
  }

  function paint() {
    const tot = monthTotals(ym), v = vsPrev(ym), list = store.inMonth(ym), [y, m] = ym.split('-').map(Number);
    const byDay = {};
    list.forEach(t => { const o = byDay[t.date] ||= { in: 0, out: 0 }; if (t.type === '수입') o.in += t.amount; else o.out += t.amount; });
    const outs = Object.values(byDay).map(o => o.out).filter(Boolean).sort((a, b) => a - b), ref = outs.length ? outs[Math.floor(outs.length * 0.9)] || outs[outs.length - 1] : 1;

    const lead = new Date(y, m - 1, 1).getDay();
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<i class="blank"></i>';
    for (let d = 1; d <= daysIn(ym); d++) {
      const date = `${ym}-${pad(d)}`, o = byDay[date], a = o && o.out ? Math.min(1, o.out / ref) : 0;
      cells += `<button class="cd ${date === sel ? 'sel' : ''} ${date === today ? 'today' : ''}" data-date="${date}" style="--a:${(a * 0.6).toFixed(2)}" aria-label="${m}월 ${d}일">
        <span class="n">${d}</span>${o && o.in ? `<span class="in">+${compact(o.in)}</span>` : ''}${o && o.out ? `<span class="out">-${compact(o.out)}</span>` : ''}</button>`;
    }
    const pct = v.pct, up = v.diff > 0;
    const catChips = v.cats.filter(c => c.diff).slice(0, 4).map(c => `<span class="dl ${c.diff > 0 ? 'up' : 'dn'}">${esc(c.name)} ${c.diff > 0 ? '▲' : '▼'} ${won(Math.abs(c.diff))}</span>`).join('');

    root.innerHTML = `
      <div class="cal-sum">
        <div class="cal-nav"><button class="rp-arrow" data-d="-1" aria-label="이전 달">‹</button><h3>${y}년 ${m}월</h3><button class="rp-arrow" data-d="1" aria-label="다음 달" ${ym >= thisYm() ? 'disabled' : ''}>›</button></div>
        <div class="sum-grid">
          <div><span>수입</span><b class="in">${won(tot.income)}</b></div>
          <div><span>지출</span><b class="out">${won(tot.expense)}</b></div>
          <div><span>잔액</span><b>${tot.balance < 0 ? '-' : ''}${won(Math.abs(tot.balance))}</b></div>
          <div><span>지난달 대비 지출</span><b class="${up ? 'out' : 'in'}">${v.prevTotal ? (up ? '+' : '-') + won(Math.abs(v.diff)) : '-'}</b><small>${pct === null ? '지난달 기록이 없어요' : `${pct >= 0 ? '+' : ''}${pct}%`}</small></div>
        </div>
        ${catChips ? `<div class="dls">${catChips}</div>` : ''}
      </div>
      <div class="cal-main">
        <section class="cal-grid" aria-label="달력">
          <div class="wk">${WEEK.map(w => `<span>${w}</span>`).join('')}</div><div class="days">${cells}</div>
          ${list.length ? '<p class="rp-note">지출이 많은 날일수록 칸이 진해져요.</p>' : '<p class="cal-none">이 달에는 기록이 없어요. 날짜를 눌러 거래를 추가해 보세요.</p>'}
        </section>
        <aside class="cal-panel" id="calPanel"></aside>
      </div>`;
    root.querySelectorAll('.rp-arrow').forEach(b => b.onclick = () => { ym = ymAdd(ym, +b.dataset.d); sel = ymOf(today) === ym ? today : null; mode = 'list'; paint(); });
    root.querySelectorAll('.cd').forEach(b => b.onclick = () => { sel = b.dataset.date; mode = 'list'; paint(); });
    panel(root.querySelector('#calPanel'));
  }

  function panel(box) {
    if (!sel) { box.innerHTML = '<div class="pn-empty"><b>날짜를 눌러 보세요</b><span>그날의 거래를 보고 추가·수정할 수 있어요.</span></div>'; return; }
    if (mode === 'form') return form(box);
    const list = store.inMonth(ymOf(sel)).filter(t => t.date === sel), exp = sum(expenses(list)), inc = sum(list.filter(t => t.type === '수입'));
    const freq = frequent();
    box.innerHTML = `<div class="pn-head"><h4>${+sel.slice(5, 7)}월 ${+sel.slice(8)}일 (${WEEK[new Date(sel + 'T00:00').getDay()]})</h4><span>${inc ? `<b class="in">+${won(inc)}</b> ` : ''}${exp ? `<b class="out">-${won(exp)}</b>` : list.length ? '' : '기록 없음'}</span></div>
      ${freq.length ? `<div class="freq"><small>자주 쓰는 지출 · 눌러서 바로 추가</small><div>${freq.map((t, i) => `<button class="chip" data-f="${i}">${catIcon(t.category)} ${esc(t.store)} ${t.amount.toLocaleString()}원</button>`).join('')}</div></div>` : ''}
      <ul class="tx">${list.map(t => `<li data-id="${t.id}">
          <span class="ic">${catIcon(t.category, t.type)}</span>
          <span class="mid"><b>${esc(t.store || t.category)}</b><small>${esc(t.category)} · ${esc(store.methodName(t.payment))}${t.memo ? ' · ' + esc(t.memo) : ''}</small>
            <span class="tags">${t.fixed ? '<em class="bd">고정지출</em>' : ''}${t.mood && t.mood !== '없음' ? `<em class="mood">${MOOD_ICON[t.mood]} ${t.mood}</em>` : ''}${t.image ? `<img class="th" src="${t.image}" alt="영수증" title="영수증 보기">` : ''}</span></span>
          <b class="${t.type === '수입' ? 'in' : 'out'}">${t.type === '수입' ? '+' : '-'}${won(t.amount)}</b>
          <span class="act"><button class="link" data-e="${t.id}">수정</button><button class="link" data-x="${t.id}">삭제</button></span></li>`).join('')}</ul>
      ${list.length ? '' : '<p class="pn-none">이 날은 기록이 없어요.</p>'}
      <button class="btn primary add" id="addTx">+ 거래 추가</button>`;
    box.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const t = freq[+b.dataset.f]; store.add({ date: sel, type: '지출', amount: t.amount, category: t.category, store: t.store, payment: t.payment, memo: '', mood: t.mood }); });
    box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { editId = b.dataset.e; mode = 'form'; paint(); });
    box.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const t = store.get(b.dataset.x); if (confirm(`'${t.store || t.category}' ${won(t.amount)} 거래를 삭제할까요?`)) store.remove(t.id); });
    box.querySelectorAll('.th').forEach(img => img.onclick = () => { const o = el(`<div class="lightbox" role="dialog" aria-label="영수증 원본"><img src="${img.src}" alt="영수증"></div>`); o.onclick = () => o.remove(); body.appendChild(o); });
    box.querySelector('#addTx').onclick = () => { editId = null; mode = 'form'; paint(); };
  }

  function form(box) {
    const t = editId ? store.get(editId) : null;
    let type = t ? t.type : '지출', mood = t ? t.mood : '없음';
    const cats = () => (type === '수입' ? INCOME_CATS : EXPENSE_CATS).map(c => `<option ${t && t.category === c.name ? 'selected' : ''}>${c.name}</option>`).join('');
    box.innerHTML = `<form class="tx-form"><h4>${t ? '거래 수정' : `${+sel.slice(5, 7)}월 ${+sel.slice(8)}일 거래 추가`}</h4>
      <div class="seg" role="group" aria-label="구분"><button type="button" data-ty="지출" class="${type === '지출' ? 'on' : ''}">지출</button><button type="button" data-ty="수입" class="${type === '수입' ? 'on' : ''}">수입</button></div>
      <label>금액<input name="amount" inputmode="numeric" required value="${t ? t.amount.toLocaleString() : ''}" placeholder="0"></label>
      <label>사용처<input name="store" maxlength="30" value="${t ? esc(t.store) : ''}" placeholder="예: 스타벅스"></label>
      <div class="two"><label>카테고리<select name="category">${cats()}</select></label>
        <label>결제수단<select name="payment">${store.methods().map(m => `<option value="${m.id}" ${t && t.payment === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div>
      <label>메모<input name="memo" maxlength="60" value="${t ? esc(t.memo) : ''}"></label>
      <div class="moods" ${type === '수입' ? 'hidden' : ''}><small>쓸 때 기분은?</small><div>${['만족', '그냥', '후회'].map(k => `<button type="button" data-mo="${k}" class="mo ${mood === k ? 'on' : ''}" aria-pressed="${mood === k}">${MOOD_ICON[k]} ${k}</button>`).join('')}</div></div>
      ${t ? '' : '<label class="ck"><input type="checkbox" name="fixed"> 매달 같은 날 자동으로 등록 (월세·통신비·구독료)</label>'}
      <div class="row"><button class="btn primary" type="submit">${t ? '저장' : '추가'}</button><button type="button" class="btn" id="cancel">취소</button></div></form>`;
    const f = box.querySelector('form');
    box.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { type = b.dataset.ty; box.querySelectorAll('[data-ty]').forEach(x => x.classList.toggle('on', x === b)); f.category.innerHTML = cats(); box.querySelector('.moods').hidden = type === '수입'; });
    box.querySelectorAll('[data-mo]').forEach(b => b.onclick = () => { mood = mood === b.dataset.mo ? '없음' : b.dataset.mo; box.querySelectorAll('[data-mo]').forEach(x => { x.classList.toggle('on', x.dataset.mo === mood); x.setAttribute('aria-pressed', x.dataset.mo === mood); }); });
    box.querySelector('#cancel').onclick = () => { mode = 'list'; editId = null; paint(); };
    f.onsubmit = e => {
      e.preventDefault();
      const amount = +f.amount.value.replace(/\D/g, '');
      if (!amount) { f.amount.focus(); return; }
      const data = { date: t ? t.date : sel, type, amount, store: f.store.value.trim(), category: f.category.value, payment: f.payment.value, memo: f.memo.value.trim(), mood: type === '수입' ? '없음' : mood };
      mode = 'list';
      if (t) store.update(t.id, data);
      else if (f.fixed && f.fixed.checked) store.addRecurring({ title: data.store || data.category, amount, category: data.category, payment: data.payment, type, day: +sel.slice(8), start: ymOf(sel) });
      else store.add(data);
      editId = null; paint();
    };
    f.amount.focus();
  }

  paint();
}
