// 가계부 데이터 (localStorage). 화면은 이 모듈만 거쳐서 읽고 쓴다.
// 거래: { id, date:'YYYY-MM-DD', time?:'HH:MM', type:'수입'|'지출', amount, category, payment, store, memo,
//        fixed:boolean, mood:'만족'|'그냥'|'후회'|'없음', image?:string(dataURL) }
import { DEFAULT_CARDS } from './constants.js';
import { daysIn, pad, todayStr, ymAdd, ymOf, thisYm } from './util.js';

const KEY = 'wallet.v1';
const fresh = () => ({ v: 1, txs: [], cards: DEFAULT_CARDS.map(c => ({ ...c })), recurring: [], recDone: [], sample: false,
  budget: 0, goals: [], subChecks: {}, shop: [], pledges: {}, profile: { name: '', since: todayStr() }, scanDrafts: [] });   // scanDrafts: 읽었지만 아직 등록하지 않은 영수증 [{id,r,thumb,at}] / profile: 회원증 { name, since } / shop: 살 것 목록 [{id,name,amount,done,txId}] / pledges: 이번 달 다짐 { 'YYYY-MM': 글 } / budget: 월 변동지출 예산 / goals: 저축 목표 / subChecks: { 고정지출id: ['YYYY-MM', ...] } 그 달에 썼다고 체크한 구독

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) { const st = { ...fresh(), ...s }; if (!st.profile || !st.profile.since) st.profile = { name: '', ...st.profile, since: todayStr() }; return st; }
  } catch { /* 깨진 데이터는 새로 시작 */ }
  return fresh();
}

let state = load();
const subs = new Set();
const notify = () => subs.forEach(f => f());
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { window.dispatchEvent(new CustomEvent('wallet-save-failed', { detail: e })); }   // 저장 공간이 가득 차도 화면은 멈추지 않는다
  notify();
}
const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const store = {
  subscribe(f) { subs.add(f); return () => subs.delete(f); },
  all() { return state.txs; },
  inMonth(ym) { return state.txs.filter(t => ymOf(t.date) === ym).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))); },
  get(id) { return state.txs.find(t => t.id === id); },
  add(t) {
    const tx = { id: newId(), time: '', memo: '', fixed: false, mood: '없음', payment: 'cash', ...t, amount: Math.round(Number(t.amount) || 0) };
    state.txs.push(tx); save(); return tx;
  },
  update(id, patch) {
    const t = state.txs.find(x => x.id === id); if (!t) return null;
    Object.assign(t, patch); if ('amount' in patch) t.amount = Math.round(Number(patch.amount) || 0);
    save(); return t;
  },
  remove(id) { state.txs = state.txs.filter(t => t.id !== id); save(); },

  cards() { return state.cards; },
  methods() { return [...state.cards.map(c => ({ id: c.id, name: c.name, color: c.color })), { id: 'cash', name: '현금', color: '#6B7A72' }, { id: 'bank', name: '계좌이체', color: '#3F6E5C' }]; },
  methodName(id) { return (this.methods().find(m => m.id === id) || { name: id || '-' }).name; },
  addCard(name, color) { const c = { id: 'card-' + newId(), name, color }; state.cards.push(c); save(); return c; },

  recurring() { return state.recurring; },
  addRecurring(r) { const x = { id: 'r' + newId(), start: thisYm(), ...r }; state.recurring.push(x); this.ensureRecurring(); return x; },
  removeRecurring(id) { state.recurring = state.recurring.filter(r => r.id !== id); save(); },

  // 고정지출: 시작 월부터 이번 달까지, 지난 날짜의 것을 자동 등록한다. 한 번 등록한 것은 지워도 다시 만들지 않는다.
  ensureRecurring(today = todayStr()) {
    let changed = false;
    const nowYm = ymOf(today), day = +today.slice(8);
    for (const r of state.recurring) {
      for (let ym = r.start; ym <= nowYm; ym = ymAdd(ym, 1)) {
        const d = Math.min(r.day, daysIn(ym));
        if (ym === nowYm && d > day) continue;
        const id = `rec-${r.id}-${ym}`;
        if (state.recDone.includes(id)) continue;
        state.recDone.push(id);
        state.txs.push({ id, date: `${ym}-${pad(d)}`, time: '', type: r.type || '지출', amount: r.amount, category: r.category, payment: r.payment || 'bank', store: r.title, memo: '', fixed: true, mood: '없음' });
        changed = true;
      }
    }
    if (changed) save();
  },

  // 저축 목표 / 월 예산
  budget() { return state.budget || 0; },
  setBudget(n) { state.budget = Math.max(0, Math.round(Number(n) || 0)); save(); },
  goals() { return state.goals; },
  addGoal(g) { const x = { id: 'g' + newId(), deposits: [], auto: true, celebrated: false, start: todayStr(), ...g, amount: Math.round(Number(g.amount) || 0) }; state.goals.push(x); save(); return x; },
  addDeposit(id, amount, date = todayStr()) { const g = state.goals.find(x => x.id === id); if (!g) return; g.deposits.push({ date, amount: Math.round(Number(amount) || 0) }); save(); },
  markCelebrated(id) { const g = state.goals.find(x => x.id === id); if (g && !g.celebrated) { g.celebrated = true; save(); } },

  // 구독 사용 체크
  subUsed(id, ym) { return (state.subChecks[id] || []).includes(ym); },
  toggleSubUsed(id, ym) {
    const a = state.subChecks[id] || (state.subChecks[id] = []);
    const i = a.indexOf(ym); if (i >= 0) a.splice(i, 1); else a.push(ym);
    save();
  },

  // 메모장: 살 것(체크리스트) / 이번 달 다짐(월별 자유 메모 — 달이 바뀌면 지난 달 글은 자연스럽게 보관함이 된다)
  shopList() { return state.shop; },
  addShop(name, amount) {
    const n = String(name || '').trim().slice(0, 60); if (!n) return null;
    const x = { id: 's' + newId(), name: n, amount: Math.max(0, Math.round(Number(amount) || 0)), done: false, txId: '' };
    state.shop.push(x); save(); return x;
  },
  removeShop(id) { state.shop = state.shop.filter(x => x.id !== id); save(); },
  moveShop(id, dir) {
    const i = state.shop.findIndex(x => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= state.shop.length) return;
    [state.shop[i], state.shop[j]] = [state.shop[j], state.shop[i]]; save();
  },
  setShopDone(id, done, txId = '') { const x = state.shop.find(y => y.id === id); if (x) { x.done = !!done; x.txId = txId; save(); } },
  pledge(ym = thisYm()) { return state.pledges[ym] || ''; },
  setPledge(ym, text) { if (text) state.pledges[ym] = String(text).slice(0, 2000); else delete state.pledges[ym]; save(); },
  pledgeArchive(ym = thisYm()) { return Object.keys(state.pledges).filter(k => k < ym && state.pledges[k].trim()).sort().reverse().map(k => ({ ym: k, text: state.pledges[k] })); },

  // 읽었지만 아직 등록하지 않은 영수증(OCR 결과 보관). 등록하거나 직접 지우면 없어진다. 최대 5장.
  drafts() { return state.scanDrafts; },
  addDraft(r, thumb) { const d = { id: 'd' + newId(), r, thumb: thumb || '', at: todayStr() }; state.scanDrafts.push(d); while (state.scanDrafts.length > 5) state.scanDrafts.shift(); save(); return d.id; },
  removeDraft(id) { state.scanDrafts = state.scanDrafts.filter(d => d.id !== id); save(); },

  // 회원증 / 목표 사진
  profile() { const first = state.txs.reduce((m, t) => (t.date < m ? t.date : m), state.profile.since); return { name: state.profile.name || '', since: first }; },
  setName(n) { state.profile.name = String(n || '').trim().slice(0, 20); save(); },
  setGoalPhoto(id, url) { const g = state.goals.find(x => x.id === id); if (g) { if (url) g.photo = url; else delete g.photo; save(); } },

  isSample() { return state.sample; },
  // 백업: 전체 상태를 복사해 내보내고, 검증을 마친 데이터로 통째로 바꾼다.
  exportState() { return JSON.parse(JSON.stringify(state)); },
  storageBytes() { return JSON.stringify(state).length * 2; },   // localStorage는 글자당 2바이트로 센다
  importState(data) {
    state = { ...fresh(), ...data, v: 1 };
    if (!state.profile || !state.profile.since) state.profile = { name: '', ...state.profile, since: todayStr() };
    save(); this.ensureRecurring();
  },
  replaceAll(data) {
    const keep = { shop: state.shop.length ? state.shop : (data.shop || []), pledges: Object.keys(state.pledges).length ? state.pledges : (data.pledges || {}), scanDrafts: state.scanDrafts };   // 직접 쓴 메모는 샘플로 덮지 않는다
    state = { ...fresh(), ...data, ...keep, profile: state.profile, v: 1 }; save(); this.ensureRecurring();
  },
  reset() { state = fresh(); save(); },
};

store.ensureRecurring();
