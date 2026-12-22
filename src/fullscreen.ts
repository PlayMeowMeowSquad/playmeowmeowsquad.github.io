// PC·가로 화면: 세로 게임이 화면 가운데 좁은 띠로만 보인다 (CrazyGames PC 창에서 폭 260~370px)
// → 양옆 빈 곳에 '크게 보기(전체 화면)' 버튼을 띄운다. 전체 화면이 안 되는 곳(iframe이 막음)에서는 안 보인다.
import { CONFIG } from './data/config';
import { sound } from './audio';

export function initFullscreen(): void {
  const d = document as Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const can = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen);
  if (!can) return;
  const isFull = (): boolean => !!(d.fullscreenElement || d.webkitFullscreenElement);
  const btn = document.createElement('button');
  btn.id = 'fs-btn';
  btn.type = 'button';
  btn.className = 'pulse';
  document.body.appendChild(btn);
  const place = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const gameW = (CONFIG.width * h) / CONFIG.height;
    const side = (w - gameW) / 2;
    // 양옆 여백이 버튼보다 넓을 때만 (폰 세로 화면에는 안 뜸)
    const show = side >= 150;
    btn.hidden = !show;
    if (!show) return;
    btn.style.left = `${Math.round(w / 2 + gameW / 2 + Math.min(40, (side - 130) / 2))}px`;
    btn.innerHTML = isFull() ? '<b>⤡</b><span>작게 보기</span>' : '<b>⛶</b><span>크게 보기</span>';
    btn.classList.toggle('on', isFull());
  };
  btn.addEventListener('click', () => {
    sound.play('click');
    btn.classList.remove('pulse');
    try {
      if (isFull()) {
        if (d.exitFullscreen) void d.exitFullscreen(); else d.webkitExitFullscreen?.();
      } else if (root.requestFullscreen) void root.requestFullscreen().catch(() => { btn.hidden = true; });
      else root.webkitRequestFullscreen?.();
    } catch { btn.hidden = true; }
  });
  window.addEventListener('resize', place);
  document.addEventListener('fullscreenchange', place);
  document.addEventListener('webkitfullscreenchange', place);
  place();
  // 처음 20초만 살짝 흔들어 눈에 띄게
  setTimeout(() => btn.classList.remove('pulse'), 20000);
}
