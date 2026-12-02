// 공용 대화창(.pop-host/.pop, 스타일은 inside.css). 열려 있는 동안 지갑이 닫히지 않게 ctx.hold를 건다.
export function makeDialog(ctx, before) {
  return function dialog(html, setup, cls = '') {
    before && before();
    const host = document.createElement('div'); host.className = 'pop-host';
    host.innerHTML = `<section class="pop ${cls}" role="dialog" aria-modal="true">${html}</section>`;
    document.body.appendChild(host); ctx.hold && ctx.hold(true);
    const prev = document.activeElement;
    const close = () => { host.remove(); ctx.hold && ctx.hold(false); if (prev && prev.focus) prev.focus({ preventScroll: true }); };
    host.addEventListener('pointerdown', e => { if (e.target === host) close(); });
    host.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    host.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...host.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')], i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    setup(host.firstElementChild, close);
    (host.querySelector('input:not([type=file])') || host.querySelector('.pop-go') || host.querySelector('button')).focus({ preventScroll: true });
  };
}
