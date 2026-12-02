// 이달의 리포트에 쓰는 글감: 환산 단위, 연호, 그리고 AI가 실패했을 때 보여 줄 미리 써 둔 해설.

export const UNITS = [
  { id: 'chicken', icon: '🍗', name: '치킨', price: 20000, counter: '마리' },
  { id: 'netflix', icon: '📺', name: '넷플릭스', price: 13500, counter: '개월' },
  { id: 'jeju', icon: '✈️', name: '제주 왕복 항공권', price: 120000, counter: '장' },
  { id: 'americano', icon: '☕', name: '아이스 아메리카노', price: 4500, counter: '잔' },
  { id: 'gukbap', icon: '🍲', name: '국밥', price: 10000, counter: '그릇' },
  { id: 'movie', icon: '🎬', name: '영화 티켓', price: 14000, counter: '장' },
  { id: 'kimbap', icon: '🍙', name: '삼각김밥', price: 1500, counter: '개' },
  { id: 'pizza', icon: '🍕', name: '피자 한 판', price: 25000, counter: '판' },
  { id: 'taxi', icon: '🚕', name: '택시 기본요금', price: 4800, counter: '번' },
  { id: 'book', icon: '📚', name: '책', price: 16000, counter: '권' },
  { id: 'dosirak', icon: '🍱', name: '편의점 도시락', price: 5500, counter: '개' },
  { id: 'ramen', icon: '🍜', name: '라면', price: 1200, counter: '봉지' },
];
export const unitById = id => UNITS.find(u => u.id === id);

// 카테고리마다 가장 와닿는 기본 단위
export const AUTO_UNIT = { 배달: 'chicken', 카페: 'americano', 식비: 'gukbap', 교통: 'taxi', 쇼핑: 'jeju', 구독: 'netflix', 경조사: 'pizza', 의료: 'dosirak', '주거/통신': 'netflix', 기타: 'gukbap' };
export const CAT_LABEL = { 배달: '배달비', 카페: '카페값', 식비: '식비', 교통: '교통비', 쇼핑: '쇼핑비', 구독: '구독료', 경조사: '경조사비', 의료: '의료비', '주거/통신': '주거·통신비', 기타: '기타 지출' };

export function convert(amount, unit) {
  const n = amount / unit.price;
  const shown = n >= 10 ? String(Math.round(n)) : (Math.round(n * 10) / 10).toString();
  return { n, shown, count: Math.floor(n) };
}

export const TONES = [
  { id: 'basic', label: '기본' },
  { id: 'sillok', label: '📜 조선왕조실록' },
  { id: 'sports', label: '🎙 스포츠 중계' },
  { id: 'coach', label: '😈 독설 코치' },
];

// 연호(간지)와 달 이름: 실록 말투에서 모델이 연도를 지어내지 않도록 우리가 계산해서 보낸다.
const GAN = '갑을병정무기경신임계', JI = '자축인묘진사오미신유술해';
const MONTH_HAN = ['', '정월', '이월', '삼월', '사월', '오월', '유월', '칠월', '팔월', '구월', '시월', '십일월', '십이월'];
export function eraLabels(ym) {
  const [y, m] = ym.split('-').map(Number);
  return { yearLabel: `${GAN[(y - 4) % 10]}${JI[(y - 4) % 12]}년`, monthLabel: MONTH_HAN[m] };
}

const wonText = n => Math.round(n).toLocaleString('ko-KR') + '원';

// AI 연결이 안 될 때: 통계(buildSummary 결과)에서 눈에 띄는 사실을 골라 미리 써 둔 문장에 끼운다.
export function fallbackInsight(s, tone) {
  const top = s.categories.find(c => c.name !== '주거/통신') || s.categories[0];   // 월세 같은 고정비는 '많이 쓴 곳'에서 제외
  const peak = [...s.weekday].sort((a, b) => b.amount - a.amount)[0];
  const regret = s.mood['후회'] || { amount: 0, count: 0 };
  const regretPct = s.totalExpense ? Math.round(regret.amount / s.totalExpense * 100) : 0;
  const pct = s.vsLastMonth.pct;
  const delivery = s.categories.find(c => c.name === '배달');
  const store = s.topStores[0];
  const { yearLabel, monthLabel } = eraLabels(s.month);

  let title = '꾸준한 생활인';
  if (!top) title = '아직 기록이 없는 분';
  else if (peak && peak.day === '화' && peak.amount > 0 && peak.amount >= s.totalExpense * 0.2) title = '화요일의 편의점 탐험가';
  else if (delivery && top.name === '배달') title = '배달 앱 단골 VIP';
  else if (top.name === '카페') title = '카페인 수집가';
  else if (regretPct >= 25) title = '충동과 후회 사이의 줄타기 선수';
  else if (pct !== null && pct < 0) title = '지갑 지킴이';

  if (!top) return { title, body: '이번 달 지출 기록이 아직 없어요.', advice: '오늘 쓴 돈부터 하나 기록해 보세요.', offline: true };

  const facts = {
    top: `${top.name}에 ${wonText(top.amount)}`,
    peak: peak && peak.amount > 0 ? `${peak.day}요일` : '',
    delta: pct === null ? '' : pct >= 0 ? `지난달보다 ${pct}% 늘었어요` : `지난달보다 ${-pct}% 줄었어요`,
    regret: regretPct ? `후회한 지출은 전체의 ${regretPct}%` : '',
    store: store ? `${store.store}에 ${store.count}번` : '',
  };
  const adviceTop = top.name === '배달' ? '배달 주문 횟수를 주 2번으로 줄여 보세요.' : top.name === '카페' ? '카페는 주 3번까지만, 나머지는 텀블러로 버텨 보세요.' : '가장 큰 지출 항목 하나만 다음 달 한도를 정해 보세요.';

  const T = {
    basic: {
      body: `가장 많이 쓴 곳은 ${facts.top}이에요. ${facts.peak ? `${facts.peak}에 지출이 가장 몰렸고, ` : ''}${facts.delta || '지난달 기록은 아직 없어요'}. ${facts.regret ? facts.regret + '이에요.' : ''}`.trim(),
      advice: adviceTop,
    },
    sillok: {
      body: `${yearLabel} ${monthLabel}, 왕이 ${facts.top}을 쓰시니 곳간이 ${pct !== null && pct > 0 ? '크게 비었더라' : '그나마 버티더라'}. ${facts.store ? `${facts.store} 행차하셨으니 ` : ''}${facts.peak ? `${facts.peak}에 재물이 가장 많이 빠져나갔다 하더라.` : '사관이 이를 기록하노라.'}`,
      advice: `다음 달에는 ${top.name}을 줄이시옵소서.`,
    },
    sports: {
      body: `자, ${top.name} 종목에서 ${wonText(top.amount)}! 압도적인 1위입니다! ${facts.peak ? `${facts.peak}요일에 지출이 폭발했어요!` : ''} ${facts.delta ? `${facts.delta}!` : ''}`.replace(/\s+/g, ' ').trim(),
      advice: `다음 달에는 ${top.name} 지출을 수비 모드로 전환해 봅시다!`,
    },
    coach: {
      body: `${top.name}에 ${wonText(top.amount)}? 그게 당신의 우선순위군요. ${facts.peak ? `${facts.peak}요일마다 지갑이 열리는 건 우연이 아닙니다. ` : ''}${facts.regret ? facts.regret + '이면 스스로도 알고 있다는 뜻이죠.' : ''}`.trim(),
      advice: `${top.name} 한도를 정하고, 넘으면 그 주는 쉬세요.`,
    },
  };
  return { title, ...(T[tone] || T.basic), offline: true };
}
