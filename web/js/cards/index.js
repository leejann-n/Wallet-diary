import { mountReport } from './report.js';
import { mountChallenge } from './challenge.js';
import { mountSaving } from './saving.js';
import { mountSubs } from './subs.js';
// 카드 6장의 정의. mount(body, ctx)가 펼쳐진 화면의 내용을 채운다.
const G = d => `<svg class="logo" viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

function soon(title, line) {
  return body => {
    body.innerHTML = `<div class="empty-card"><b>${title}</b><span>${line}</span></div>`;
  };
}

export const CARDS = [
  { id: 'calendar', title: '가계부 달력', sub: '수입과 지출을 한눈에', color: '#2E7D5B',
    logo: G('<rect x="5" y="8" width="24" height="21" rx="3"/><path d="M5 14h24M11 5v6M23 5v6M11 20h3M17 20h3M11 25h3"/>'),
    mount: soon('가계부 달력', '준비 중입니다.') },
  { id: 'scan', title: '영수증 스캔', sub: '사진으로 바로 기록', color: '#27407A',
    logo: G('<path d="M6 11V8a2 2 0 0 1 2-2h3M23 6h3a2 2 0 0 1 2 2v3M28 23v3a2 2 0 0 1-2 2h-3M11 28H8a2 2 0 0 1-2-2v-3M6 17h22"/>'),
    mount: soon('영수증 스캔', '준비 중입니다.') },
  { id: 'report', title: '이달의 리포트', sub: '어디에 썼는지 돌아보기', color: '#7A3E8E',
    logo: G('<path d="M6 28V6M6 28h22"/><rect x="11" y="16" width="4" height="9"/><rect x="18" y="11" width="4" height="14"/><rect x="25" y="19" width="3" height="6"/>'),
    mount: mountReport },
  { id: 'challenge', title: '무지출 챌린지', sub: '안 쓴 날을 모아요', color: '#D2493F',
    logo: G('<circle cx="17" cy="17" r="11"/><path d="M11 17.5l4 4 8-9"/>'),
    mount: mountChallenge },
  { id: 'saving', title: '저축 목표', sub: '모으는 재미', color: '#B9851F',
    logo: G('<path d="M7 18c0-5 4-9 10-9s10 4 10 9-4 8-10 8c-1.5 0-3-.3-4-.7L9 27l.7-4.2C8 21.6 7 19.9 7 18z"/><circle cx="21.5" cy="16" r=".8"/><path d="M15 9V6"/>'),
    mount: mountSaving },
  { id: 'subs', title: '구독 탐정', sub: '새는 구독료 찾기', color: '#39414B',
    logo: G('<circle cx="15" cy="15" r="8"/><path d="M21 21l7 7"/>'),
    mount: mountSubs },
];
