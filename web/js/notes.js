// 지갑 왼쪽 책상의 메모장 2개: "살 것"(체크리스트) / "이번 달 다짐"(자유 메모).
// 작은 메모장은 미리보기이고, 누르면 크게 펼쳐져서 편집한다. 데이터는 store.js(localStorage)에 저장된다.
import { store } from './store.js';
import { $, esc, thisYm, todayStr } from './util.js';
import { EXPENSE_CATS } from './constants.js';
import { guessCategory } from './guess.js';

const num = n => Math.round(n).toLocaleString('ko-KR');
const monthLabel = ym => `${ym.slice(0, 4)}년 ${+ym.slice(5)}월`;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initNotes() {
  const pads = $('#pads'), layer = $('#padHost');
  pads.innerHTML = `
    <button type="button" class="pad pad-buy" aria-haspopup="dialog" aria-label="살 것 메모장 열기"><i class="spiral" aria-hidden="true"></i><div class="pv"></div></button>
    <button type="button" class="pad pad-pledge" aria-haspopup="dialog" aria-label="이번 달 다짐 메모장 열기"><i class="clip" aria-hidden="true"></i><div class="pv"></div></button>`;
  const buyBtn = $('.pad-buy', pads), pledgeBtn = $('.pad-pledge', pads);

  // ── 작은 메모장(미리보기) ──
  function paintPads() {
    const list = store.shopList(), left = list.filter(x => !x.done);
    const total = left.reduce((s, x) => s + x.amount, 0);
    $('.pv', buyBtn).innerHTML = `<h3>살 것${left.length ? `<em>${left.length}</em>` : ''}</h3>` + (list.length
      ? `<ul>${list.slice(0, 4).map(x => `<li class="${x.done ? 'done' : ''}"><b aria-hidden="true">${x.done ? '✓' : ''}</b><span>${esc(x.name)}</span></li>`).join('')}</ul>${list.length > 4 ? `<small>외 ${list.length - 4}개</small>` : ''}${total ? `<p class="sum">예상 ${num(total)}원</p>` : ''}`
      : `<p class="blank">살 것을 적어 두세요</p>`);
    const text = store.pledge().trim();
    $('.pv', pledgeBtn).innerHTML = `<h3>이번 달 다짐</h3>` + (text ? `<p class="hand">${esc(text)}</p>` : `<p class="blank">${+thisYm().slice(5)}월의 다짐을<br>적어 보세요</p>`);
  }
  store.subscribe(paintPads); paintPads();

  // ── 크게 펼친 메모장 ──
  let open = null;   // { kind, btn, el, ym, timer, asking:{id,step}, view }
  const reply = {};

  function openPad(kind, btn) {
    if (open) return;
    layer.hidden = false;
    layer.innerHTML = `<section class="pad-big ${kind}" role="dialog" aria-modal="true" aria-labelledby="padTitle">
      <i class="${kind === 'buy' ? 'spiral' : 'clip'}" aria-hidden="true"></i>
      <header><h2 id="padTitle">${kind === 'buy' ? '살 것' : '이번 달 다짐'}</h2><button type="button" class="pad-x">닫기</button></header>
      <div class="pb" aria-live="polite"></div></section>`;
    const big = $('.pad-big', layer);
    open = { kind, btn, el: big, ym: thisYm(), timer: 0, asking: null, view: 'main' };
    render();
    const from = btn.getBoundingClientRect(), to = big.getBoundingClientRect();
    if (!reduced()) big.animate([
      { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px,${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width},${from.height / to.height}) rotate(-2deg)`, opacity: .55 },
      { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
    focusFirst();
  }

  function closePad() {
    if (!open) return;
    flushPledge();
    const { el: big, btn } = open; open = null;
    const done = () => { layer.hidden = true; layer.innerHTML = ''; btn.focus({ preventScroll: true }); };
    if (reduced()) return done();
    const from = btn.getBoundingClientRect(), to = big.getBoundingClientRect();
    big.animate([{ transform: 'none', opacity: 1 },
      { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px,${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width},${from.height / to.height})`, opacity: 0 }],
      { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = done;
  }

  const focusFirst = () => {   // 다짐은 바로 쓸 수 있게 글칸에, 살 것은 첫 체크칸에(없으면 추가 입력칸)
    if (!open) return;
    const t = ['textarea', '.back', '.chk:not(:disabled)', '.add input', '.pad-x'].map(q => open.el.querySelector(q)).find(Boolean);
    if (t) t.focus({ preventScroll: true });
  };

  function render() {
    if (!open) return;
    const body = $('.pb', open.el);
    body.innerHTML = open.kind === 'buy' ? buyHtml() : open.view === 'archive' ? archiveHtml() : pledgeHtml();
    if (open.kind === 'pledge' && open.view === 'main') {
      const ta = $('textarea', body);
      ta.oninput = () => { clearTimeout(open.timer); $('.saved', body).textContent = '쓰는 중…'; open.timer = setTimeout(flushPledge, 350); };
      ta.onblur = flushPledge;
    }
  }

  // 살 것 ───────────────────────────────
  function buyHtml() {
    const list = store.shopList(), left = list.filter(x => !x.done), total = left.reduce((s, x) => s + x.amount, 0);
    const rows = list.map((x, i) => {
      if (open.asking && open.asking.id === x.id) return `<li class="ask" data-id="${x.id}">${askHtml(x)}</li>`;
      return `<li class="${x.done ? 'done' : ''}" data-id="${x.id}">
        <button type="button" class="chk" data-act="check" role="checkbox" aria-checked="${x.done}" aria-label="${esc(x.name)} 체크" ${x.txId ? 'disabled title="가계부에 등록된 항목이에요"' : ''}>${x.done ? '✓' : ''}</button>
        <span class="nm">${esc(x.name)}${x.txId ? '<small class="reg">등록됨</small>' : ''}</span>
        <span class="amt">${x.amount ? num(x.amount) + '원' : ''}</span>
        <span class="tools"><button type="button" data-act="up" aria-label="${esc(x.name)} 위로" ${i === 0 ? 'disabled' : ''}>▲</button><button type="button" data-act="down" aria-label="${esc(x.name)} 아래로" ${i === list.length - 1 ? 'disabled' : ''}>▼</button><button type="button" data-act="del" aria-label="${esc(x.name)} 삭제">삭제</button></span></li>`;
    }).join('');
    return `${reply.msg ? `<p class="toast">${reply.msg}</p>` : ''}
      <ul class="shop">${rows || '<li class="empty">아직 적은 게 없어요. 아래에 살 것을 적어 보세요.</li>'}</ul>
      <form class="add" autocomplete="off"><input name="name" maxlength="60" placeholder="살 것" aria-label="살 것 이름" required>
        <input name="amount" type="number" min="0" step="100" inputmode="numeric" placeholder="예상 금액(선택)" aria-label="예상 금액(선택)"><button type="submit">추가</button></form>
      <p class="total">남은 것 예상 합계 <b>${num(total)}</b>원${list.length - left.length ? `<small>구매 완료 ${list.length - left.length}개</small>` : ''}</p>`;
  }

  function askHtml(x) {
    if (open.asking.step === 'ask') return `<p class="q">‘${esc(x.name)}’을(를) 가계부에 지출로 등록할까요?</p>
      <div class="row"><button type="button" class="go" data-act="yes">예, 등록할게요</button><button type="button" data-act="no">아니요, 체크만</button><button type="button" data-act="cancel">취소</button></div>`;
    const cat = guessCategory(x.name), meths = store.methods();
    return `<form class="reg-form" data-id="${x.id}"><p class="q">금액과 분류를 확인해 주세요</p>
      <label>금액(원)<input name="amount" type="number" min="1" step="1" inputmode="numeric" value="${x.amount || ''}" required></label>
      <label>카테고리<select name="category">${EXPENSE_CATS.map(c => `<option ${c.name === cat ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
      <label>결제수단<select name="payment">${meths.map(m => `<option value="${esc(m.id)}" ${m.id === 'cash' ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
      <div class="row"><button type="submit" class="go">${monthLabel(todayStr().slice(0, 7)).slice(6)} ${+todayStr().slice(8)}일 지출로 등록</button><button type="button" data-act="cancel">취소</button></div></form>`;
  }

  // 이번 달 다짐 ──────────────────────────
  function pledgeHtml() {
    const arch = store.pledgeArchive(open.ym).length;
    return `<label class="month" for="pledgeText">${monthLabel(open.ym)}</label>
      <textarea id="pledgeText" class="lined" rows="9" maxlength="2000" placeholder="이번 달엔 이렇게 쓰고 싶어요…" spellcheck="false">${esc(store.pledge(open.ym))}</textarea>
      <p class="foot"><span class="saved" aria-live="polite">${store.pledge(open.ym) ? '저장됨' : ''}</span>
      <button type="button" class="link" data-act="archive" ${arch ? '' : 'disabled'}>지난 다짐 ${arch ? arch + '개 ' : ''}보기</button></p>`;
  }
  function archiveHtml() {
    const a = store.pledgeArchive(open.ym);
    return `<button type="button" class="link back" data-act="back">← 이번 달 다짐으로</button>
      <ul class="archive">${a.map(x => `<li><h3>${monthLabel(x.ym)}</h3><p class="hand">${esc(x.text)}</p></li>`).join('') || '<li class="empty">보관된 지난 다짐이 없어요.</li>'}</ul>`;
  }
  function flushPledge() {
    if (!open || open.kind !== 'pledge' || open.view !== 'main') return;
    clearTimeout(open.timer);
    const ta = $('textarea', open.el); if (!ta) return;
    if (ta.value !== store.pledge(open.ym)) store.setPledge(open.ym, ta.value.replace(/\s+$/, ''));
    const s = $('.saved', open.el); if (s) s.textContent = ta.value.trim() ? '저장됨' : '';
  }

  // ── 이벤트 ──
  buyBtn.onclick = () => openPad('buy', buyBtn);
  pledgeBtn.onclick = () => openPad('pledge', pledgeBtn);
  layer.addEventListener('pointerdown', e => { if (e.target === layer) closePad(); });
  layer.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); closePad(); return; }
    if (e.key !== 'Tab' || !open) return;
    const f = [...open.el.querySelectorAll('button:not([disabled]), input, select, textarea')];
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  layer.addEventListener('click', e => {
    if (!open) return;
    if (e.target.closest('.pad-x')) return closePad();
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = (b.closest('[data-id]') || {}).dataset?.id, act = b.dataset.act, x = store.shopList().find(y => y.id === id);
    reply.msg = '';
    if (act === 'archive') { open.view = 'archive'; flushPledge(); render(); return focusFirst(); }
    if (act === 'back') { open.view = 'main'; render(); return focusFirst(); }
    if (!x) return;
    if (act === 'check') {
      if (x.done) store.setShopDone(id, false); else open.asking = { id, step: 'ask' };
    } else if (act === 'yes') open.asking.step = 'form';
    else if (act === 'no') { store.setShopDone(id, true); open.asking = null; }
    else if (act === 'cancel') open.asking = null;
    else if (act === 'up' || act === 'down') store.moveShop(id, act === 'up' ? -1 : 1);
    else if (act === 'del') { store.removeShop(id); if (open.asking && open.asking.id === id) open.asking = null; }
    render();
    const li = open.el.querySelector(`[data-id="${id}"]`);
    const keep = li && (li.querySelector(`[data-act="${act}"]:not([disabled])`) || li.querySelector('.go, input, .chk'));
    if (keep) keep.focus({ preventScroll: true });
  });

  layer.addEventListener('submit', e => {
    e.preventDefault(); if (!open) return;
    const f = e.target, d = Object.fromEntries(new FormData(f));
    if (f.classList.contains('add')) {
      if (!store.addShop(d.name, d.amount)) return;
      render(); const n = $('.add input[name=name]', open.el); n.focus(); n.scrollIntoView({ block: 'nearest' });
    } else if (f.classList.contains('reg-form')) {
      const x = store.shopList().find(y => y.id === f.dataset.id), amount = Math.round(Number(d.amount));
      if (!x || !(amount > 0)) return;
      const tx = store.add({ date: todayStr(), type: '지출', amount, category: d.category, payment: d.payment, store: x.name, memo: '살 것 메모에서 등록' });
      store.setShopDone(x.id, true, tx.id); open.asking = null;
      reply.msg = `‘${esc(x.name)}’ ${num(amount)}원을 오늘 지출로 등록했어요.`;
      render();
    }
  });
}
