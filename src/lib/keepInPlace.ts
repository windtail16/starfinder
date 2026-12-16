/** 누른 요소를 화면의 같은 자리에 붙잡아 둠(ms 동안). 날짜를 바꾸면 위쪽 내용(날씨 등)이 늦게 줄거나 늘어
    화면이 튀는데, 브라우저의 스크롤 고정(scroll anchoring)이 못 잡는 경우가 있어 직접 맞춤.
    사용자가 직접 스크롤·터치·키를 누르면 바로 멈춤 */
const scroller = (el: Element): Element | null => {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const o = getComputedStyle(e).overflowY;
    if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e;
  }
  return null;
};
export function keepInPlace(el: Element, ms = 2500) {
  const box = scroller(el); // PC 오른쪽 단처럼 자체 스크롤 안이면 그 상자를, 아니면 페이지를 움직임
  // 브라우저의 스크롤 고정과 겹쳐 두 번 움직이지 않게, 그동안은 브라우저 쪽을 끔
  const host = (box ?? document.documentElement) as HTMLElement, prevAnchor = host.style.overflowAnchor;
  host.style.overflowAnchor = 'none';
  const y0 = el.getBoundingClientRect().top, t0 = performance.now();
  let stop = false, raf = 0;
  const quit = () => { stop = true; cancelAnimationFrame(raf); off(); };
  const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const off = () => { host.style.overflowAnchor = prevAnchor; evs.forEach(e => window.removeEventListener(e, quit, true)); };
  const tick = () => {
    if (stop) return;
    const d = el.getBoundingClientRect().top - y0;
    if (Math.abs(d) > 1) { if (box) box.scrollTop += d; else window.scrollBy(0, d); }
    if (performance.now() - t0 < ms) raf = requestAnimationFrame(tick); else off();
  };
  // 이번 클릭의 pointerdown이 끝난 뒤부터 사용자 입력을 지켜봄
  setTimeout(() => evs.forEach(e => window.addEventListener(e, quit, { capture: true, passive: true })), 0);
  raf = requestAnimationFrame(tick);
}
