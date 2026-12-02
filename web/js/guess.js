// 사용처 이름으로 카테고리를 추정하고, OCR이 읽은 결제수단 문구를 등록된 결제수단에 맞춘다.
import { store } from './store.js';

const RULES = [
  ['배달', /배달의민족|배민|쿠팡이츠|요기요|땡겨요/],
  ['카페', /스타벅스|이디야|메가커피|컴포즈|투썸|할리스|커피|카페|블루보틀|빽다방|로스터리/],
  ['교통', /지하철|버스|택시|카카오\s?T|주유|주차|철도|코레일|KTX|SRT|고속|톨게이트|하이패스/i],
  ['의료', /약국|병원|의원|치과|한의원|클리닉|이비인후과|피부과|안과/],
  ['구독', /넷플릭스|유튜브|멜론|쿠팡와우|왓챠|티빙|디즈니|스포티파이|헬스장|피트니스/],
  ['주거/통신', /KT|SKT|LG\s?U|통신|관리비|월세|전기|가스|수도|임대/i],
  ['쇼핑', /쿠팡|무신사|올리브영|다이소|이마트|롯데마트|홈플러스|백화점|마켓컬리|11번가|G마켓|옥션|문구|서점|교보|알라딘|아울렛|ZARA|유니클로/i],
  ['경조사', /축의|조의|부의|경조/],
  ['식비', /GS25|CU|세븐일레븐|이마트24|편의점|식당|분식|김밥|국밥|치킨|피자|한솥|서브웨이|맘스터치|롯데리아|맥도날드|버거|고깃집|파스타|초밥|쌀국수|백반|반점|족발|보쌈|마트|베이커리|빵|도시락/],
];

export function guessCategory(name) {
  const t = String(name || '');
  const hit = RULES.find(([, re]) => re.test(t));
  return hit ? hit[0] : '기타';
}

export function guessPayment(text) {
  const t = String(text || ''), methods = store.methods();
  const byName = methods.find(m => t && t.includes(m.name));
  if (byName) return byName.id;
  if (/현금/.test(t)) return 'cash';
  if (/이체|계좌/.test(t)) return 'bank';
  const card = store.cards()[0];
  return /카드|체크|신용/.test(t) && card ? card.id : (card ? card.id : 'cash');
}
