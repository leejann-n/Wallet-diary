// 무지출 챌린지: 도장판, 연속 기록, 뱃지, 돼지 캐릭터
import { store } from '../store.js';
import { noSpend } from '../stats.js';
import { WEEK, daysIn, el, parseYmd, thisYm, todayStr } from '../util.js';

const BADGES = [3, 7, 14, 30];

// 돼지 캐릭터. mood: idle | happy | excited | sad
function pig(mood, crown) {
  const eyes = {
    idle: '<circle cx="62" cy="76" r="5" fill="#3b2a2a"/><circle cx="98" cy="76" r="5" fill="#3b2a2a"/>',
    happy: '<path d="M55 78q7-10 14 0M91 78q7-10 14 0" stroke="#3b2a2a" stroke-width="4.5" fill="none" stroke-linecap="round"/>',
    excited: '<circle cx="62" cy="75" r="8" fill="#3b2a2a"/><circle cx="98" cy="75" r="8" fill="#3b2a2a"/><circle cx="65" cy="72" r="3" fill="#fff"/><circle cx="101" cy="72" r="3" fill="#fff"/>',
    sad: '<path d="M54 74q8 6 16 0M90 74q8 6 16 0" stroke="#3b2a2a" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M64 82q-4 9 0 13q4-4 0-13z" fill="#7FB7E8" class="tear"/>',
  }[mood];
  const mouth = {
    idle: '<path d="M72 108q8 5 16 0" stroke="#3b2a2a" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
    happy: '<path d="M68 106q12 12 24 0" stroke="#3b2a2a" stroke-width="3.8" fill="none" stroke-linecap="round"/>',
    excited: '<path d="M66 104q14 20 28 0z" fill="#9C2F3F" stroke="#3b2a2a" stroke-width="3" stroke-linejoin="round"/><path d="M73 112q7 6 14 0" fill="#F28B9B"/>',
    sad: '<path d="M70 112q10-9 20 0" stroke="#3b2a2a" stroke-width="3.8" fill="none" stroke-linecap="round"/>',
  }[mood];
  const body = mood === 'sad' ? '#D9B7BE' : '#F7B3C0';
  const ears = mood === 'sad'
    ? '<path d="M38 44q-16 10-16 30q16-2 28-14z" fill="#C79DA6"/><path d="M122 44q16 10 16 30q-16-2-28-14z" fill="#C79DA6"/>'
    : '<path d="M42 38l-14 -16q-4 18 6 34z" fill="#F08CA0"/><path d="M118 38l14 -16q4 18 -6 34z" fill="#F08CA0"/>';
  return `<svg class="pig ${mood}" viewBox="0 0 160 170" role="img" aria-label="돼지 캐릭터">
    <ellipse cx="80" cy="160" rx="42" ry="7" fill="rgba(0,0,0,.14)"/>
    <g class="pig-body">
      ${ears}
      <ellipse cx="80" cy="92" rx="58" ry="54" fill="${body}"/>
      <ellipse cx="80" cy="92" rx="58" ry="54" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="3"/>
      <rect x="64" y="30" width="32" height="7" rx="3.5" fill="#B8566B"/>
      <ellipse cx="80" cy="30" rx="13" ry="13" fill="#F5C64B" class="coin"/><text x="80" y="35" text-anchor="middle" font-size="14" font-weight="800" fill="#9A6B0E">₩</text>
      ${eyes}
      <ellipse cx="80" cy="96" rx="20" ry="14" fill="#F08CA0"/><circle cx="73" cy="96" r="3.2" fill="#B8566B"/><circle cx="87" cy="96" r="3.2" fill="#B8566B"/>
      ${mouth}
      <ellipse cx="42" cy="98" rx="9" ry="6" fill="#F48FA3" opacity="${mood === 'sad' ? '.3' : '.8'}"/><ellipse cx="118" cy="98" rx="9" ry="6" fill="#F48FA3" opacity="${mood === 'sad' ? '.3' : '.8'}"/>
      <ellipse cx="50" cy="140" rx="11" ry="9" fill="${body}"/><ellipse cx="110" cy="140" rx="11" ry="9" fill="${body}"/>
      ${crown ? '<path d="M64 20l6 10 10-14 10 14 6-10v14H64z" fill="#F5C64B" stroke="#B88A1A" stroke-width="2" stroke-linejoin="round" transform="translate(0 -14)"/>' : ''}
    </g>
    ${mood === 'excited' ? '<g class="spark"><path d="M20 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#F5C64B"/><path d="M140 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#F5C64B"/><path d="M146 80l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#fff"/></g>' : ''}
  </svg>`;
}

const stamp = (rot, delay) => `<svg class="stamp" viewBox="0 0 60 60" style="--r:${rot}deg;--d:${delay}ms" aria-hidden="true">
  <circle cx="30" cy="30" r="27" fill="none" stroke="#C9372C" stroke-width="3.5"/><circle cx="30" cy="30" r="21.5" fill="none" stroke="#C9372C" stroke-width="1.6"/>
  <text x="30" y="35" text-anchor="middle" font-size="15" font-weight="900" fill="#C9372C" font-family="'Noto Sans KR','Malgun Gothic',sans-serif">무지출</text></svg>`;

const medal = (n, got) => `<div class="medal ${got ? 'got' : 'lock'}" title="${n}일 연속 ${got ? '달성' : '도전 중'}">
  <svg viewBox="0 0 80 100" aria-hidden="true"><path d="M24 4h14l8 30H30zM56 4H42l-8 30h16z" fill="${got ? '#C9372C' : '#B7BEB9'}"/>
    <circle cx="40" cy="62" r="30" fill="${got ? 'url(#g)' : '#C9CFCB'}" stroke="${got ? '#B88A1A' : '#AAB1AD'}" stroke-width="3"/>
    <circle cx="40" cy="62" r="23" fill="none" stroke="${got ? '#fff' : '#B7BEB9'}" stroke-width="1.5" opacity=".7"/>
    <text x="40" y="70" text-anchor="middle" font-size="22" font-weight="900" fill="${got ? '#8A5F08' : '#9AA29D'}">${n}</text>
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE38A"/><stop offset="1" stop-color="#E0A526"/></linearGradient></defs></svg>
  ${got ? '<span class="shine"></span>' : ''}<b>${n}일 연속</b><small>${got ? '획득!' : '아직이에요'}</small></div>`;

export function mountChallenge(body) {
  const root = el('<div class="ch"></div>');
  body.innerHTML = ''; body.appendChild(root);
  let first = true, lastKey = '';
  const off = store.subscribe(() => { if (root.isConnected) paint(); else off(); });

  function paint() {
    const today = todayStr(), info = noSpend(today);
    const key = JSON.stringify([info.current, info.best, info.todaySpent, info.days.length]);
    if (key === lastKey && !first) return;     // 무지출과 상관없는 변경(예: 태그 달기)에는 다시 그리지 않는다
    lastKey = key;
    if (!info.days.length) { root.innerHTML = '<div class="empty-card"><b>아직 기록이 없어요</b><span>거래를 기록하면 안 쓴 날이 도장으로 찍혀요. 지갑 아래의 샘플 데이터로 먼저 둘러볼 수 있어요.</span></div>'; return; }

    const sad = info.todaySpent && info.prevStreak > 0, mood = sad ? 'sad' : info.current >= 3 ? 'excited' : info.current >= 1 ? 'happy' : 'idle';
    const say = sad ? `앗, 오늘 지출이 생겼어요… ${info.prevStreak}일 기록이 끊겼어요.`
      : info.todaySpent ? '오늘은 썼지만 괜찮아요. 내일부터 다시 시작해요!'
      : info.current >= 7 ? `${info.current}일째 무지출! 대단해요, 이대로 쭉 가요!`
      : info.current >= 3 ? `${info.current}일 연속이에요! 오늘도 지갑은 닫아 둬요.`
      : info.current >= 1 ? '좋은 시작이에요. 오늘도 안 쓰면 연속 기록이 이어져요.' : '오늘 하루 지갑을 닫아 볼까요?';

    const ym = thisYm(), [y, m] = ym.split('-').map(Number), lead = new Date(y, m - 1, 1).getDay(), total = daysIn(ym);
    const byDate = Object.fromEntries(info.days.map(d => [d.date, d]));
    let cells = '', k = 0;
    for (let i = 0; i < lead; i++) cells += '<i class="blank"></i>';
    for (let d = 1; d <= total; d++) {
      const date = `${ym}-${String(d).padStart(2, '0')}`, x = byDate[date], future = date > today, isToday = date === today;
      const cls = future ? 'future' : !x ? 'before' : x.none ? 'none' : 'spent';
      cells += `<div class="day ${cls} ${isToday ? 'today' : ''}" title="${date}"><span class="n">${d}</span>${x && x.none ? stamp(((d * 37) % 17) - 8, Math.min(k++ * 170, 2400)) : ''}</div>`;
    }
    root.innerHTML = `<div class="ch-top">
        <div class="ch-pig ${mood}"><div class="bubble">${say}</div>${pig(mood, info.current >= 7)}</div>
        <div class="ch-nums">
          <div><span>현재 연속</span><b>${info.current}<small>일</small></b></div>
          <div><span>최고 연속</span><b>${info.best}<small>일</small></b></div>
          <p>${info.current === 0 && !info.todaySpent ? '오늘 안 쓰면 1일이 돼요.' : info.todaySpent ? '고정지출(월세·구독 등)은 지출에 세지 않아요.' : '고정지출(월세·구독 등)은 지출에 세지 않아요.'}</p>
        </div></div>
      <section class="ch-sec"><h4>${y}년 ${m}월 도장판</h4>
        <div class="board ${first ? 'play' : ''}"><div class="wk">${WEEK.map(w => `<span>${w}</span>`).join('')}</div><div class="grid">${cells}</div></div>
        <p class="rp-note">지출이 0원인 날마다 도장이 찍혀요.</p></section>
      <section class="ch-sec"><h4>뱃지</h4><div class="medals">${BADGES.map(n => medal(n, info.best >= n)).join('')}</div>
        <p class="rp-note">지금까지의 최고 연속 기록으로 받아요.</p></section>`;
    first = false;
  }
  paint();
}
