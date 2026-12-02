// 정적 데모 모드용: 샘플 영수증(미리 준비한 인식 결과)과 브라우저 안 OCR(Tesseract.js).
export const SAMPLES = [
  { id: 1, img: 'samples/receipt-1.png', label: '문구점', r: {
    store: '한솔 문구', date: '2026-11-28', total: '23,400', supply: '21,273', vat: '2,127', payment: '신용카드', memo: '',
    items: [{ name: 'A4 복사용지 500매', qty: '1', price: '9,900', review: [] }, { name: '젤 볼펜 0.5 (3입)', qty: '2', price: '7,600', review: ['price'] },
      { name: '포스트잇 3x3', qty: '1', price: '3,800', review: [] }, { name: '스테이플러 심', qty: '1', price: '2,100', review: [] }],
    review: ['total'] } },
  { id: 2, img: 'samples/receipt-2.png', label: '카페', r: {
    store: '달빛 로스터리', date: '2026-11-30', total: '18,700', supply: '17,000', vat: '1,700', payment: '삼성카드', memo: '',
    items: [{ name: '아이스 아메리카노', qty: '2', price: '9,000', review: [] }, { name: '크루아상', qty: '1', price: '4,200', review: [] }, { name: '바닐라 라떼', qty: '1', price: '5,500', review: [] }],
    review: [] } },
  { id: 3, img: 'samples/receipt-3.png', label: '마트', r: {
    store: '초록마트 합정점', date: '2026-12-01', total: '31,080', supply: '28,270', vat: '2,810', payment: '현금', memo: '',
    items: [{ name: '무항생제 계란 30구', qty: '1', price: '8,900', review: [] }, { name: '국산 두부 300g', qty: '2', price: '5,200', review: [] }, { name: '방울토마토 500g', qty: '1', price: '6,900', review: [] },
      { name: '우유 1L', qty: '2', price: '5,600', review: [] }, { name: '봉지 라면 5입', qty: '1', price: '4,480', review: ['name'] }],
    review: ['date'] } },
];
// 샘플 3장의 가게 이름(영수증 이미지와 인식 결과가 같은지 확인용)은 tools/make_samples.py의 SAMPLES와 맞춘다.

const TESS_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
let tessP = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return tessP || (tessP = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = TESS_SRC;
    s.onload = () => res(window.Tesseract);
    s.onerror = () => { tessP = null; rej(new Error('OCR 엔진을 내려받지 못했어요. 인터넷 연결을 확인하거나 샘플 영수증을 써 보세요.')); };
    document.head.appendChild(s);
  }));
}

const NUM = /\d{1,3}(?:,\d{3})+|\d{3,}/g;
const toNum = s => +String(s).replace(/,/g, '');
const fmt = n => n.toLocaleString('ko-KR');

// 인식한 글자 → 영수증 값. 정확하지 않으니 일자·사용처·금액은 항상 '검토 필요'로 표시한다.
export function parseReceiptText(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let date = '';
  for (const l of lines) {
    const m = l.match(/(20\d{2}|\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    if (m) {
      const y = m[1].length === 2 ? '20' + m[1] : m[1], mo = +m[2], d = +m[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) { date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; break; }
    }
  }
  let total = 0;
  for (const l of lines) {
    if (/합\s*계|총\s*액|결제\s*금액|받을\s*금액|청구|total/i.test(l) && !/부가|공급/.test(l)) {
      const ns = (l.match(NUM) || []).map(toNum).filter(n => n < 100000000);
      if (ns.length) { total = ns[ns.length - 1]; break; }
    }
  }
  if (!total) { const all = lines.flatMap(l => (l.match(NUM) || []).map(toNum)).filter(n => n < 10000000 && n % 10 === 0); total = all.length ? Math.max(...all) : 0; }
  const store = lines.find(l => /[가-힣A-Za-z]{2,}/.test(l) && !/영수증|receipt|사업자|TEL|전화|주소|카드|승인/i.test(l)) || '';
  const items = [];
  for (const l of lines) {
    const m = l.match(/^(.{2,}?)\s+(\d{1,2})\s+(\d{1,3}(?:,\d{3})+|\d{3,})$/);
    if (m && !/합\s*계|부가|공급/.test(m[1])) items.push({ name: m[1], qty: m[2], price: fmt(toNum(m[3])), review: ['name', 'price'] });
  }
  const pay = /현금/.test(text) ? '현금' : /카드/.test(text) ? '신용카드' : '';
  return { store: store.slice(0, 30), date, total: total ? fmt(total) : '', supply: '', vat: '', payment: pay, memo: '', items, review: ['store', 'date', 'total'] };
}

export async function browserOcr(file, onProgress) {
  const T = await loadTesseract();
  const { data } = await T.recognize(file, 'kor', { logger: m => { if (m.status === 'recognizing text') onProgress && onProgress(Math.round(m.progress * 100)); else if (onProgress && /loading/.test(m.status)) onProgress(null, m.status); } });
  return parseReceiptText(data.text);
}
