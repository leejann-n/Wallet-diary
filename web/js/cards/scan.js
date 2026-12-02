// 영수증 스캔: 사진 선택 -> 서버(/api/scan, 기존 OCR 재사용) -> 확인·수정 -> 가계부에 등록
import { store } from '../store.js';
import { EXPENSE_CATS, MOODS, MOOD_ICON } from '../constants.js';
import { guessCategory, guessPayment } from '../guess.js';
import { el, esc, todayStr, won } from '../util.js';
import { env, setDemo } from '../env.js';
import { SAMPLES, browserOcr } from '../demo.js';

const FIELD_NAME = { store: '사용처', date: '일자', total: '금액' };

async function thumbnail(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.6);   // localStorage 용량을 아끼려고 작게 줄여 저장한다
}

export function mountScan(body, ctx) {
  const root = el('<div class="scn"></div>');
  body.innerHTML = ''; body.appendChild(root);
  let state = 'idle', file = null, url = '', thumb = '', r = null, err = '', keyOk = true, mood = '없음', checked = new Set(), saved = null, token = 0, acked = false, draftId = '', sampleId = 0, ocrNote = '', prog = '';
  // 서버가 있으면 키 설정 여부를 확인하고, 없으면(정적 데모) 샘플 영수증과 브라우저 OCR을 쓴다.
  env.ready.then(() => {
    if (env.demo) { if (state === 'idle') paint(); return; }
    return fetch('api/status').then(x => x.json()).then(s => { keyOk = !!s.key_set; if (state === 'idle') paint(); }).catch(() => { setDemo(); if (state === 'idle') paint(); });
  });

  const reset = () => { draft = {}; draftId = ''; sampleId = 0; ocrNote = ''; prog = ''; token++; if (url) URL.revokeObjectURL(url); state = 'idle'; file = null; url = ''; thumb = ''; r = null; err = ''; mood = '없음'; checked = new Set(); saved = null; acked = false; paint(); };

  function pick(f) {
    if (!f) return;
    if (!f.type.startsWith('image/')) { err = '이미지 파일(JPG, PNG 등)만 올릴 수 있어요.'; paint(); return; }
    token++; if (url) URL.revokeObjectURL(url);
    file = f; sampleId = 0; ocrNote = ''; url = URL.createObjectURL(f); state = 'ready'; err = ''; r = null; checked = new Set(); mood = '없음'; paint();
  }

  async function pickSample(n) {
    try {
      const s = SAMPLES.find(x => x.id === n), blob = await (await fetch(s.img)).blob();
      pick(new File([blob], `receipt-${n}.png`, { type: 'image/png' })); sampleId = n; read();
    } catch { err = '샘플 이미지를 불러오지 못했어요.'; paint(); }
  }

  async function read() {
    const my = ++token; state = 'reading'; err = ''; ocrNote = ''; prog = ''; paint();
    try {
      let rr, th;
      if (!env.demo) {
        const fd = new FormData(); fd.append('image', file);
        let res;
        try { res = await fetch('api/scan', { method: 'POST', body: fd }); } catch (e) { setDemo(); return read(); }   // 서버 연결이 끊기면 데모 방식으로 계속한다
        const [data, t2] = await Promise.all([res.json().catch(() => ({})), thumbnail(file).catch(() => '')]);
        if (my !== token) return;
        if (!res.ok) throw new Error(data.error || '영수증을 읽지 못했어요.');
        rr = data.receipt; th = t2;
      } else if (sampleId) {
        const [t2] = await Promise.all([thumbnail(file).catch(() => ''), new Promise(ok => setTimeout(ok, 900))]);
        if (my !== token) return;
        rr = JSON.parse(JSON.stringify(SAMPLES.find(x => x.id === sampleId).r)); th = t2;   // 미리 준비한 인식 결과
      } else {
        const [t2, got] = await Promise.all([thumbnail(file).catch(() => ''), browserOcr(file, (p, s) => {
          if (my !== token) return; prog = p == null ? '한국어 인식 데이터를 내려받는 중이에요 (처음 한 번, 30초 안팎)' : `글자를 읽는 중이에요 ${p}%`;
          const el2 = root.querySelector('.rp-sub'); if (el2) el2.textContent = prog;
        })]);
        if (my !== token) return;
        rr = got; th = t2; ocrNote = '브라우저에서 읽은 결과라 정확도가 낮을 수 있어요. 일자·사용처·금액을 영수증과 꼭 대조해 주세요.';
      }
      r = rr; thumb = th; state = 'result'; checked = new Set(); draftId = store.addDraft(r, th);   // 등록 전에 닫아도 읽은 결과가 사라지지 않게 보관한다
    } catch (e) {
      if (my !== token) return;
      err = e.message; state = 'ready';
    }
    paint();
  }

  const flagged = () => ['store', 'date', 'total'].filter(k => (r.review || []).includes(k));

  // 읽었지만 등록하지 않은 영수증 목록(지갑 책상의 영수증 꽂이와 같은 데이터)
  const draftsHtml = () => {
    const ds = store.drafts(); if (!ds.length) return '';
    return `<section class="scn-drafts"><h4>아직 등록하지 않은 영수증 ${ds.length}장</h4><ul>${ds.map(d => `<li data-id="${d.id}">${/^data:image\//.test(d.thumb) ? `<img src="${d.thumb}" alt="">` : '<i class="noimg"></i>'}<span><b>${esc(d.r.store || '사용처 없음')}</b><small>${esc(d.r.date || '일자 없음')} · ${esc(d.r.total || '-')}원${(d.r.review || []).length ? ' · 확인이 필요해요' : ''}</small></span><button type="button" class="btn primary" data-resume>이어서 확인</button><button type="button" class="btn" data-del>삭제</button></li>`).join('')}</ul></section>`;
  };

  const readingText = () => (env.demo ? (sampleId ? '미리 준비한 인식 결과를 불러오고 있어요.' : '브라우저 안에서 글자를 읽어요. 잠시 걸릴 수 있어요.') : '글자를 두 번 읽어 서로 맞는지 확인하고 있어요. 10~20초 걸릴 수 있어요.');
  const demoNote = () => env.demo ? '<p class="demo-note">데모 버전: 정확한 OCR은 로컬 실행 시 사용 가능</p>' : '';
  const samplesHtml = () => env.demo ? `<section class="scn-samples"><h4>샘플 영수증으로 해 보기</h4><p>누르면 미리 준비한 인식 결과로 확인 화면까지 진행해요.</p><div>${SAMPLES.map(s => `<button type="button" data-sample="${s.id}"><img src="${s.img}" alt=""><span>${esc(s.label)}</span></button>`).join('')}</div></section>` : '';
  function paint() { paintBody(); root.insertAdjacentHTML('beforeend', demoNote()); root.querySelectorAll('[data-sample]').forEach(b => b.onclick = () => pickSample(+b.dataset.sample)); }

  function paintBody() {
    if (state === 'idle') {
      root.innerHTML = `<div class="scn-idle">
        <label class="drop" id="drop"><input type="file" accept="image/*" id="file" hidden>
          <svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 20V14a4 4 0 0 1 4-4h6M40 10h6a4 4 0 0 1 4 4v6M50 44v6a4 4 0 0 1-4 4h-6M24 54h-6a4 4 0 0 1-4-4v-6M10 32h44"/></svg>
          <b>영수증 사진을 끌어다 놓거나 눌러서 선택하세요</b><span>${env.demo ? '직접 올린 사진은 브라우저에서 읽어요(정확도 낮음).' : 'JPG, PNG · 15MB 이하.'} 읽은 뒤에 확인하고 고칠 수 있어요.</span></label>
        ${samplesHtml()}
        ${draftsHtml()}
        ${err ? `<p class="scn-err">${esc(err)}</p>` : ''}
        ${keyOk || env.demo ? '' : '<p class="scn-err">서버에 OpenAI 키가 없어 읽을 수 없어요. 프로젝트 폴더의 .env 파일에 OPENAI_API_KEY=... 를 넣고 서버를 다시 실행해 주세요.</p>'}</div>`;
      const drop = root.querySelector('#drop');
      root.querySelectorAll('.scn-drafts li').forEach(li => {
        li.querySelector('[data-resume]').onclick = () => {
          const d = store.drafts().find(x => x.id === li.dataset.id); if (!d) return;
          r = d.r; thumb = d.thumb; url = d.thumb; draftId = d.id; state = 'result'; checked = new Set(); mood = '없음'; err = ''; draft = {}; paint();
        };
        li.querySelector('[data-del]').onclick = () => { store.removeDraft(li.dataset.id); paint(); };
      });
      root.querySelector('#file').onchange = e => pick(e.target.files[0]);
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); pick(e.dataTransfer.files[0]); };
      return;
    }
    const head = `<div class="scn-img ${state === 'reading' ? 'busy' : ''}"><img src="${url}" alt="영수증 원본"><span class="beam"></span></div>`;
    if (state === 'ready' || state === 'reading') {
      root.innerHTML = `<div class="scn-two">${head}<div class="scn-side">
        <h4>${state === 'reading' ? '영수증을 읽는 중이에요' : '이 사진을 읽을까요?'}</h4>
        <p class="rp-sub">${state === 'reading' ? readingText() : '읽은 결과는 등록하기 전에 직접 확인하고 고칠 수 있어요.'}</p>
        ${err ? `<p class="scn-err">${esc(err)}</p>` : ''}
        <div class="row"><button class="btn primary" id="go" ${state === 'reading' ? 'disabled' : ''}>${err ? '다시 읽기' : '읽기 시작'}</button><button class="btn" id="again" ${state === 'reading' ? 'disabled' : ''}>다른 사진</button></div></div></div>`;
      root.querySelector('#go').onclick = read; root.querySelector('#again').onclick = reset;
      return;
    }
    if (state === 'done') {
      root.innerHTML = `<div class="scn-done"><div class="ok">✓</div><h4>가계부에 등록했어요</h4>
        <p><b>${esc(saved.store || saved.category)}</b> · ${saved.date} · ${won(saved.amount)} · ${esc(saved.category)}</p>
        <div class="row"><button class="btn primary" id="toCal">달력에서 보기</button><button class="btn" id="toRep">이달의 리포트 보기</button><button class="btn" id="more">다른 영수증 스캔</button></div></div>`;
      root.querySelector('#toCal').onclick = () => ctx.open('calendar', { date: saved.date });
      root.querySelector('#toRep').onclick = () => ctx.open('report');
      root.querySelector('#more').onclick = reset;
      return;
    }

    // result: 확인·수정
    const d0 = draft, date = d0.date ?? (/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : ''), total = (d0.total ?? (r.total || '')).replace(/\D/g, '');
    const cat = guessCategory(r.store), pay = guessPayment(r.payment);
    const fl = flagged();
    const fld = (k, label, input) => {
      const f = fl.includes(k), done = checked.has(k);
      return `<div class="fld ${f ? (done ? 'done' : 'todo') : ''}" data-k="${k}"><span class="bar"></span><div><div class="fh"><label for="f-${k}">${label}</label>${f ? `<label class="fck"><input type="checkbox" data-ck="${k}" ${done ? 'checked' : ''}> 확인</label>` : ''}</div>${input}<small class="fn">${f ? (done ? '확인함' : '영수증과 대조해 주세요') : ''}</small></div></div>`;
    };
    root.innerHTML = `<div class="scn-two">${head}<form class="scn-side" id="rf">
      <h4>읽은 결과를 확인해 주세요</h4>
      ${ocrNote ? `<p class="scn-warn">${esc(ocrNote)}</p>` : ''}
      ${fl.length ? '<p class="scn-warn">빨간 항목은 읽기가 애매했어요. 영수증과 대조해 ‘확인’을 눌러야 등록할 수 있어요.</p>' : '<p class="rp-sub">값이 맞는지 한 번 보고 등록하세요.</p>'}
      <div class="two">${fld('date', '일자', `<input id="f-date" name="date" type="date" max="${todayStr()}" value="${date}">`)}
        ${fld('total', '금액(원)', `<input id="f-total" name="total" inputmode="numeric" value="${total ? (+total).toLocaleString() : ''}">`)}</div>
      ${fld('store', '사용처', `<input id="f-store" name="store" maxlength="30" value="${esc(d0.store ?? r.store)}">`)}
      <div class="two"><label class="plain">추정 카테고리<select name="category">${EXPENSE_CATS.map(c => `<option ${c.name === (rf().category || cat) ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <label class="plain">결제수단<select name="payment">${store.methods().map(m => `<option value="${m.id}" ${m.id === (rf().payment || pay) ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div>
      <label class="plain">메모<input name="memo" maxlength="60" value="${esc(rf().memo ?? memoOf(r))}"></label>
      ${r.supply || r.vat ? `<p class="rp-note">${[r.supply && `공급가액 ${esc(r.supply)}원`, r.vat && `부가세 ${esc(r.vat)}원`].filter(Boolean).join(' · ')}은 참고용이에요. 최종 결제 금액을 등록해요.</p>` : ''}
      ${r.items && r.items.length ? `<details class="its"><summary>읽은 품목 ${r.items.length}개</summary><ul>${r.items.map(i => `<li class="${(i.review || []).length ? 'rv' : ''}"><span>${esc(i.name || '(이름 없음)')}</span><small>${esc(i.qty || '-')}개</small><b>${esc(i.price || '-')}원</b></li>`).join('')}</ul></details>` : ''}
      <div class="moods"><small>쓸 때 기분은? (선택)</small><div>${['만족', '그냥', '후회'].map(k => `<button type="button" data-mo="${k}" class="mo ${mood === k ? 'on' : ''}">${MOOD_ICON[k]} ${k}</button>`).join('')}</div></div>
      <label class="ack"><input type="checkbox" id="ack" ${acked ? 'checked' : ''}> 일자·사용처·금액을 영수증과 대조했어요</label>
      <div class="row"><button class="btn primary" id="reg" type="submit">가계부에 등록</button><button class="btn" type="button" id="again">다른 사진</button></div>
      <p class="rp-note" id="hint"></p></form></div>`;
    const f = root.querySelector('#rf');
    const gate = () => {
      const open = flagged().filter(k => !checked.has(k)), emptyField = flagged().filter(k => !valueOf(k));
      f.querySelectorAll('[data-ck]').forEach(c => { c.disabled = !valueOf(c.dataset.ck); });
      acked = root.querySelector('#ack').checked;
      root.querySelector('#reg').disabled = open.length > 0 || !acked;
      root.querySelector('#hint').textContent = open.length ? `확인하지 않은 항목: ${open.map(k => FIELD_NAME[k]).join(', ')}${emptyField.length ? ' (비어 있는 항목은 값을 먼저 채워 주세요)' : ''}` : !acked ? '읽은 값이 영수증과 맞는지 보고 체크해 주세요. 비슷한 글자는 잘못 읽을 수 있어요.' : '';
    };
    const valueOf = k => (f.elements[k].value || '').trim();
    root.querySelector('#ack').onchange = gate;
    f.querySelectorAll('[data-ck]').forEach(c => c.onchange = () => { c.checked ? checked.add(c.dataset.ck) : checked.delete(c.dataset.ck); keep(); paint(); });
    f.querySelectorAll('input[name],select[name]').forEach(i => i.addEventListener('input', () => { if (!valueOf(i.name) && checked.has(i.name)) checked.delete(i.name); gate(); }));
    f.querySelectorAll('[data-mo]').forEach(b => b.onclick = () => { mood = mood === b.dataset.mo ? '없음' : b.dataset.mo; f.querySelectorAll('[data-mo]').forEach(x => x.classList.toggle('on', x.dataset.mo === mood)); });
    root.querySelector('#again').onclick = reset;
    function keep() { draft = { category: f.category.value, payment: f.payment.value, memo: f.memo.value, store: f.store.value, date: f.date.value, total: f.total.value }; }
    gate();
    f.onsubmit = e => {
      e.preventDefault();
      if (flagged().some(k => !checked.has(k)) || !root.querySelector('#ack').checked) return;
      const amount = +f.total.value.replace(/\D/g, ''), d = f.date.value;
      if (!amount || !d) { root.querySelector('#hint').textContent = '일자와 금액은 꼭 필요해요.'; return; }
      const tx = store.add({ date: d, type: '지출', amount, category: f.category.value, payment: f.payment.value, store: f.store.value.trim(), memo: f.memo.value.trim(), mood, image: thumb });
      saved = tx; state = 'done'; draft = {}; if (draftId) { store.removeDraft(draftId); draftId = ''; } paint();
    };
  }

  // 확인 체크를 누르면 화면을 다시 그리므로, 그때까지 고친 값을 잠시 보관한다
  let draft = {};
  const rf = () => draft;
  const memoOf = rc => { const names = (rc.items || []).map(i => i.name).filter(Boolean); return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` 외 ${names.length - 3}건` : '') : ''; };
  paint();
}
