// 지갑: 마우스를 올리거나(터치는 탭) 열면 카드가 나오고, 카드를 누르면 펼쳐지고, 닫으면 지갑으로 돌아간다.
import { CARDS } from './cards/index.js';

const $ = s => document.querySelector(s);

export function initWallet(ctx) {
  const wallet = $('#wallet'), list = $('#cards'), stage = document.querySelector('.stage'), host = $('#sheetHost');
  let busy = false, openSheetId = null;

  CARDS.forEach((c, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'card'; b.dataset.id = c.id; b.style.setProperty('--i', i);
    b.style.background = `linear-gradient(145deg, ${c.color}, color-mix(in srgb, ${c.color} 62%, #000))`;
    b.setAttribute('aria-label', c.title);
    b.innerHTML = `<span class="chip"></span>${c.logo}<span class="name">${c.title}</span><span class="sub">${c.sub}</span><span class="shine"></span>`;
    b.onclick = e => { e.stopPropagation(); openCard(c, b); };
    li.appendChild(b); list.appendChild(li);
  });

  const setOpen = on => {
    wallet.classList.toggle('open', on); stage.classList.toggle('is-open', on);
    wallet.setAttribute('aria-expanded', String(on));
    wallet.setAttribute('aria-label', on ? '지갑 닫기' : '지갑 열기');
  };
  const isOpen = () => wallet.classList.contains('open');

  // 마우스: 올리면 열리고 벗어나면 닫힌다. 터치/키보드: 탭하거나 Enter로 열고 닫는다.
  wallet.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !openSheetId) setOpen(true); });
  wallet.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !openSheetId) setOpen(false); });
  wallet.addEventListener('click', () => { if (!openSheetId) setOpen(!isOpen()); });
  wallet.addEventListener('keydown', e => {
    if (e.target === wallet && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(!isOpen()); }
    if (e.key === 'Escape') { if (openSheetId) closeCard(); else setOpen(false); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openSheetId) closeCard(); });

  let closeFn = null;
  function openCard(c, btn) {
    if (busy || openSheetId) return;
    busy = true; openSheetId = c.id;
    host.hidden = false; host.innerHTML = '';
    const sheet = document.createElement('section');
    sheet.className = 'sheet'; sheet.style.setProperty('--card', c.color);
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', c.title);
    sheet.innerHTML = `<header class="sheet-head"><h2>${c.title}</h2><button type="button" id="sheetClose">닫기</button></header><div class="sheet-body"></div>`;
    host.appendChild(sheet);
    const body = sheet.querySelector('.sheet-body');
    c.mount(body, ctx);

    const from = btn.getBoundingClientRect(), to = sheet.getBoundingClientRect();
    const tf = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
    btn.style.visibility = 'hidden';
    sheet.style.transition = 'none'; sheet.style.transform = tf; sheet.style.opacity = '.2';
    sheet.getBoundingClientRect();
    sheet.style.transition = ''; sheet.style.transform = 'none'; sheet.style.opacity = '1';
    setTimeout(() => { busy = false; sheet.querySelector('#sheetClose').focus(); }, 460);

    closeFn = () => {
      if (busy) return; busy = true;
      const back = btn.getBoundingClientRect(), now = sheet.getBoundingClientRect();
      sheet.style.transform = `translate(${back.left - now.left}px, ${back.top - now.top}px) scale(${back.width / now.width}, ${back.height / now.height})`;
      sheet.style.opacity = '.2';
      setTimeout(() => {
        host.hidden = true; host.innerHTML = ''; btn.style.visibility = '';
        openSheetId = null; busy = false; closeFn = null;
        setOpen(false);                       // 카드가 지갑 속으로 쏙 들어간다
        ctx.onClose && ctx.onClose(c.id);
      }, 460);
    };
    sheet.querySelector('#sheetClose').onclick = closeCard;
  }
  function closeCard() { closeFn && closeFn(); }

  return { setOpen, openCardById: id => { const c = CARDS.find(x => x.id === id); const b = list.querySelector(`[data-id=${id}]`); setOpen(true); setTimeout(() => openCard(c, b), 550); } };
}
