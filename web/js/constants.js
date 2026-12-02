export const EXPENSE_CATS = [
  { name: '식비', icon: '🍚' }, { name: '카페', icon: '☕' }, { name: '배달', icon: '🛵' }, { name: '교통', icon: '🚌' },
  { name: '쇼핑', icon: '🛍️' }, { name: '구독', icon: '📺' }, { name: '경조사', icon: '💌' }, { name: '의료', icon: '💊' },
  { name: '주거/통신', icon: '🏠' }, { name: '기타', icon: '🧾' },
];
export const INCOME_CATS = [{ name: '월급', icon: '💼' }, { name: '용돈', icon: '🎁' }, { name: '기타', icon: '🧾' }];
export const catIcon = (name, type = '지출') => ((type === '수입' ? INCOME_CATS : EXPENSE_CATS).find(c => c.name === name) || { icon: '🧾' }).icon;
export const MOODS = ['만족', '그냥', '후회', '없음'];
export const MOOD_ICON = { 만족: '😊', 그냥: '😐', 후회: '😭', 없음: '' };
export const DEFAULT_CARDS = [{ id: 'card-shinhan', name: '신한카드', color: '#2563C9' }, { id: 'card-kakao', name: '카카오뱅크 체크', color: '#E0B100' }];
