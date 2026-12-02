// 이달의 리포트: 1) 지출 환산기  2) AI 소비 해설  3) 감정 태그 결산
import { store } from '../store.js';
import { MOOD_ICON, catIcon } from '../constants.js';
import { buildSummary, byCategory, expenses, habit, monthTotals, moodStats, sum } from '../stats.js';
import { el, esc, hash, thisYm, won, ymAdd } from '../util.js';
import { env } from '../env.js';
import { AUTO_UNIT, CAT_LABEL, TONES, UNITS, convert, eraLabels, fallbackInsight, unitById } from './report-text.js';

const MAX_ICONS = 24;

export function mountReport(body, ctx) {
  let ym = thisYm(), unitChoice = 'auto', tone = 'basic', tok = 0;
  const root = el('<div class="report"></div>');
  body.innerHTML = ''; body.appendChild(root);
  const off = store.subscribe(() => { if (root.isConnected) paint(false); else off(); });

  function paint(regenInsight = true) {
    const keepScroll = body.scrollTop;
    const list = store.inMonth(ym), tot = monthTotals(ym);
    const [y, m] = ym.split('-');
    root.innerHTML = `
      <div class="rp-nav">
        <button class="rp-arrow" data-d="-1" aria-label="이전 달">‹</button>
        <h3>${y}년 ${+m}월</h3>
        <button class="rp-arrow" data-d="1" aria-label="다음 달" ${ym >= thisYm() ? 'disabled' : ''}>›</button>
        <span class="rp-sum">지출 <b class="out">${won(tot.expense)}</b> · 수입 <b class="in">${won(tot.income)}</b></span>
      </div>`;
    root.querySelectorAll('.rp-arrow').forEach(b => b.onclick = () => { ym = ymAdd(ym, +b.dataset.d); paint(); });
    if (!expenses(list).length) {
      root.appendChild(el(`<div class="rp-empty"><b>이 달에는 지출 기록이 없어요</b><span>거래를 기록하거나 샘플 데이터를 불러와 리포트를 확인해 보세요.</span>${ctx.loadSample ? '<button class="btn primary" id="rpSample">샘플 데이터 불러오기</button>' : ''}</div>`));
      const b = root.querySelector('#rpSample'); if (b) b.onclick = () => ctx.loadSample();
      return;
    }
    const s1 = el('<section class="rp-sec"></section>'), s2 = el('<section class="rp-sec"></section>'), s3 = el('<section class="rp-sec"></section>');
    root.append(s1, s2, s3);
    converter(s1, list); mood(s3, list);
    if (regenInsight) insight(s2); else if (lastInsightHTML) { s2.innerHTML = lastInsightHTML; bindInsight(s2); } else insight(s2);
    body.scrollTop = keepScroll;
  }

  /* ---------- 1. 지출 환산기 ---------- */
  function converter(sec, list) {
    const cats = byCategory(list).slice(0, 6);
    sec.innerHTML = `<h4>지출 환산기</h4><p class="rp-sub">쓴 돈이 무엇이었는지 와닿는 단위로 바꿔 봤어요.</p>
      <div class="chips" role="group" aria-label="환산 단위">
        <button class="chip ${unitChoice === 'auto' ? 'on' : ''}" data-u="auto">자동</button>
        ${UNITS.map(u => `<button class="chip ${unitChoice === u.id ? 'on' : ''}" data-u="${u.id}">${u.icon} ${u.name}</button>`).join('')}
      </div><div class="cv-list"></div>`;
    const box = sec.querySelector('.cv-list');
    cats.forEach(c => {
      const u = unitById(unitChoice === 'auto' ? (AUTO_UNIT[c.name] || 'gukbap') : unitChoice);
      const u2 = unitById(u.id === 'netflix' ? 'chicken' : 'netflix');
      const a = convert(c.amount, u), b = convert(c.amount, u2);
      const shownIcons = Math.min(a.count, MAX_ICONS);
      const row = el(`<div class="cv-row">
        <div class="cv-head"><span>${catIcon(c.name)} ${esc(c.name)}</span><b>${won(c.amount)}</b></div>
        <div class="cv-eq">이번 달 ${esc(CAT_LABEL[c.name] || c.name)} = ${u.icon} ${u.name} <b>${a.shown}${u.counter}</b> = ${u2.icon} ${u2.name} <b>${b.shown}${u2.counter}</b></div>
        <div class="cv-icons" aria-hidden="true">${a.count === 0 ? `<span class="faint" style="--d:0ms">${u.icon}</span>` : Array.from({ length: shownIcons }, (_, i) => `<span style="--d:${Math.min(i * 40, 900)}ms">${u.icon}</span>`).join('')}${a.count > MAX_ICONS ? `<em class="more">×${a.count}</em>` : ''}</div>
      </div>`);
      box.appendChild(row);
    });
    sec.querySelectorAll('.chip').forEach(b => b.onclick = () => { unitChoice = b.dataset.u; converter(sec, list); });
    // 화면에 보일 때 아이콘이 촤라락 쌓인다
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('go'); io.unobserve(e.target); } }), { root: body, threshold: .3 });
    sec.querySelectorAll('.cv-icons').forEach(n => io.observe(n));
  }

  /* ---------- 2. AI 소비 해설 ---------- */
  let lastInsightHTML = '';
  function insight(sec) {
    sec.innerHTML = `<h4>AI 소비 해설</h4><p class="rp-sub">거래 원문은 보내지 않고, 합계·요일·시간대 같은 요약 통계만 사용해요.</p>
      <div class="chips tones" role="group" aria-label="해설 말투">${TONES.map(t => `<button class="chip ${tone === t.id ? 'on' : ''}" data-t="${t.id}">${t.label}</button>`).join('')}</div>
      <div class="ins-box" aria-live="polite"></div>`;
    sec.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tone = b.dataset.t; insight(sec); });
    generate(sec, false);
  }
  function bindInsight(sec) {
    sec.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tone = b.dataset.t; insight(sec); });
    const r = sec.querySelector('#insRegen'); if (r) r.onclick = () => generate(sec, true);
  }
  async function generate(sec, force) {
    const box = sec.querySelector('.ins-box'), my = ++tok;
    const summary = buildSummary(ym), ckey = `insight:${ym}:${tone}:${hash(JSON.stringify(summary))}`;   // 같은 달+같은 말투(+같은 통계)는 캐시
    const show = (r, note) => {
      box.innerHTML = `<div class="ins-title">“${esc(r.title)}”</div><p class="ins-body">${esc(r.body)}</p><p class="ins-advice"><b>다음 달 조언</b> ${esc(r.advice)}</p>
        <div class="ins-foot">${note ? `<span class="warn">${esc(note)}</span>` : ''}<button class="link" id="insRegen">다시 생성</button></div>`;
      sec.querySelector('#insRegen').onclick = () => generate(sec, true);
      lastInsightHTML = sec.innerHTML;
    };
    if (!force) { try { const c = JSON.parse(localStorage.getItem(ckey)); if (c) return show(c, ''); } catch { /* 캐시 없음 */ } }
    await env.ready;
    if (my !== tok) return;
    if (env.demo) return show(fallbackInsight(summary, tone), '데모 버전: AI 대신 통계로 미리 써둔 문구를 골라 보여줘요. 톤도 바꿔 볼 수 있어요.');
    box.innerHTML = '<div class="ins-wait"><i></i><i></i><i></i> 소비 패턴을 읽는 중이에요</div>';
    try {
      const res = await fetch('api/insight', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tone, stats: { ...summary, ...eraLabels(ym) } }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '해설을 만들지 못했어요.');
      if (my !== tok) return;
      localStorage.setItem(ckey, JSON.stringify(data));
      show(data, '');
    } catch (e) {
      if (my !== tok) return;
      show(fallbackInsight(summary, tone), `AI 연결에 실패해 기본 문구를 보여드려요. (${e instanceof TypeError ? '서버에 연결할 수 없어요' : e.message})`);
    }
  }

  /* ---------- 3. 감정 태그 결산 ---------- */
  function mood(sec, list) {
    const ex = habit(list), ms = moodStats(list), tagged = ex.filter(t => t.mood !== '없음');
    const untagged = ex.filter(t => t.mood === '없음');
    const taggedAmt = sum(tagged) || 1;
    let html = '<h4>감정 태그 결산</h4><p class="rp-sub">쓸 때의 기분을 붙여 두면 어떤 소비가 아쉬웠는지 보여요.</p>';

    if (ex.length && untagged.length / ex.length > 0.3) {
      html += `<div class="md-nudge"><b>감정 태그를 붙여주세요</b><span>태그가 없는 지출이 ${untagged.length}건(${Math.round(untagged.length / ex.length * 100)}%) 있어요. 아래에서 바로 달 수 있어요.</span>
        <div class="md-untagged">${untagged.slice(-6).reverse().map(t => `<div class="md-row" data-id="${t.id}"><span class="d">${t.date.slice(5)}</span><span class="s">${esc(t.store)}</span><b>${won(t.amount)}</b>
          <span class="tg">${['만족', '그냥', '후회'].map(k => `<button class="tag" data-m="${k}" title="${k}">${MOOD_ICON[k]}</button>`).join('')}</span></div>`).join('')}</div></div>`;
    }

    const pct = k => Math.round(ms[k].amount / taggedAmt * 100);
    html += `<div class="md-bar" role="img" aria-label="만족 ${pct('만족')}%, 그냥 ${pct('그냥')}%, 후회 ${pct('후회')}%">
        ${['만족', '그냥', '후회'].map(k => `<i class="m-${k}" style="flex:${Math.max(ms[k].amount, 0.0001)}"></i>`).join('')}</div>
      <div class="md-legend">${['만족', '그냥', '후회'].map(k => `<div class="m-${k}"><span>${MOOD_ICON[k]} ${k}</span><b>${pct(k)}%</b><small>${won(ms[k].amount)} · ${ms[k].count}건</small></div>`).join('')}</div>
      ${ms['없음'].count ? `<p class="rp-note">태그 없음 ${ms['없음'].count}건(${won(ms['없음'].amount)})은 비율에서 뺐어요.</p>` : ''}`;

    const regret = tagged.filter(t => t.mood === '후회').sort((a, b) => b.amount - a.amount).slice(0, 5);
    html += '<h5>😭 후회 지출 TOP 5</h5>' + (regret.length
      ? `<ol class="md-list">${regret.map(t => `<li><span class="s">${esc(t.store)}<small>${t.date.slice(5)} · ${esc(t.category)}</small></span><b>${won(t.amount)}</b><em>이것만 안 샀어도 ${won(t.amount)}</em></li>`).join('')}</ol>
         <p class="rp-note">TOP 5만 아꼈어도 <b>${won(sum(regret))}</b>이에요.</p>` : '<p class="rp-note">후회로 표시한 지출이 아직 없어요.</p>');

    const good = tagged.filter(t => t.mood === '만족' && !t.fixed).sort((a, b) => a.amount - b.amount).slice(0, 5);
    html += '<h5>😊 가성비 최고 만족 지출</h5>' + (good.length
      ? `<ol class="md-list">${good.map(t => `<li><span class="s">${esc(t.store)}<small>${t.date.slice(5)} · ${esc(t.category)}</small></span><b>${won(t.amount)}</b><em>작게 쓰고 크게 만족</em></li>`).join('')}</ol>` : '<p class="rp-note">만족으로 표시한 지출이 아직 없어요.</p>');

    const cat = {};
    tagged.forEach(t => { const o = cat[t.category] ||= { name: t.category, n: 0, all: 0, regret: 0 }; o.n++; o.all += t.amount; if (t.mood === '후회') o.regret += t.amount; });
    const cr = Object.values(cat).filter(c => c.n >= 3).map(c => ({ ...c, ratio: Math.round(c.regret / c.all * 100) })).sort((a, b) => b.ratio - a.ratio).slice(0, 5);
    html += '<h5>카테고리별 후회 비율</h5>' + (cr.length
      ? `${cr[0].ratio > 0 ? `<p class="md-lead">${esc(cr[0].name)}의 <b>${cr[0].ratio}%</b>를 후회하고 있어요.</p>` : ''}
         <div class="md-cats">${cr.map(c => `<div><span>${catIcon(c.name)} ${esc(c.name)}</span><div class="bar"><i style="width:${c.ratio}%"></i></div><b>${c.ratio}%</b></div>`).join('')}</div>`
      : '<p class="rp-note">비교할 만큼 태그가 모이면 보여드릴게요.</p>');

    sec.innerHTML = html;
    sec.querySelectorAll('.md-row').forEach(r => r.querySelectorAll('.tag').forEach(b => b.onclick = () => store.update(r.dataset.id, { mood: b.dataset.m })));
  }

  paint();
}
