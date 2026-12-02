// 말풍선: 마우스를 올리거나 키보드로 포커스하면 데이터 한 줄을 보여준다(지갑 속 물건과 책상 소품이 함께 쓴다).
let tip = null;
export const hideTip = () => { if (tip) { tip.remove(); tip = null; } };
export function showTip(node, html) {
  hideTip();
  tip = document.createElement('div'); tip.className = 'itip'; tip.setAttribute('role', 'tooltip'); tip.innerHTML = html; document.body.appendChild(tip);
  const r = node.getBoundingClientRect(), w = tip.offsetWidth; let y = r.top - tip.offsetHeight - 10; if (y < 8) y = r.bottom + 10;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = y + 'px';
}
export function bindTip(node, html) {
  node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(node, html(node)); });
  node.addEventListener('pointerleave', hideTip);
  node.addEventListener('focus', () => { if (node.matches(':focus-visible')) showTip(node, html(node)); });
  node.addEventListener('blur', hideTip);
}
