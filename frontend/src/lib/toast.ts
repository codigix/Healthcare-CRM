/**
 * One standard "saved / failed" message for the whole ERP: a toast at the top right that disappears by itself.
 *   toast.success('Visit saved successfully')   green, 4 s
 *   toast.error('Could not save')               red, 6 s (stays longer so it can be read)
 *   toast.info('...')                           blue
 * It builds its own element on the page, so it needs no provider and no change to any layout. Safe to call from any
 * client code; on the server it does nothing.
 */
type Kind = 'success' | 'error' | 'info';

const COLORS: Record<Kind, { bg: string; bd: string; fg: string; icon: string }> = {
  success: { bg: '#e9f7ee', bd: '#2e9d57', fg: '#14532d', icon: '#2e9d57' },
  error: { bg: '#fdeceb', bd: '#d32f2f', fg: '#7f1d1d', icon: '#d32f2f' },
  info: { bg: '#eaf4fd', bd: '#1e9bea', fg: '#0d3b6e', icon: '#1e9bea' },
};
const ICONS: Record<Kind, string> = {
  success: '<path d="M20 6 9 17l-5-5" />',
  error: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>',
};

const HOST_ID = 'medixpro-toasts';
const STYLE_ID = 'medixpro-toasts-css';

function host(): HTMLElement {
  let h = document.getElementById(HOST_ID);
  if (!h) {
    h = document.createElement('div'); h.id = HOST_ID; h.setAttribute('aria-live', 'polite');
    h.style.cssText = 'position:fixed;top:72px;right:16px;z-index:100000;display:flex;flex-direction:column;gap:8px;width:min(380px,calc(100vw - 32px));pointer-events:none';
    document.body.appendChild(h);
  }
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID;
    s.textContent = '@keyframes mxToastIn{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}@keyframes mxToastOut{to{opacity:0;transform:translateX(24px)}}@media (prefers-reduced-motion:reduce){#' + HOST_ID + ' > div{animation:none!important}}';
    document.head.appendChild(s);
  }
  return h;
}

function show(kind: Kind, message: string, ms?: number) {
  if (typeof document === 'undefined' || !message) return;
  const c = COLORS[kind]; const el = document.createElement('div');
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status'); el.setAttribute('data-testid', `toast-${kind}`);
  el.style.cssText = `pointer-events:auto;display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:${c.bg};border:1px solid ${c.bd};border-left:5px solid ${c.bd};color:${c.fg};font-size:13px;line-height:1.35;box-shadow:0 6px 20px rgba(0,0,0,.18);border-radius:4px;animation:mxToastIn .22s ease-out`;
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('width', '20'); icon.setAttribute('height', '20');
  icon.setAttribute('fill', 'none'); icon.setAttribute('stroke', c.icon); icon.setAttribute('stroke-width', '2.4'); icon.setAttribute('stroke-linecap', 'round'); icon.setAttribute('stroke-linejoin', 'round');
  icon.style.flex = 'none'; icon.innerHTML = ICONS[kind];
  const text = document.createElement('span'); text.style.cssText = 'flex:1;font-weight:600'; text.textContent = message; // textContent: never HTML
  const close = document.createElement('button'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.textContent = '×';
  close.style.cssText = `flex:none;border:0;background:transparent;color:${c.fg};font-size:18px;line-height:1;cursor:pointer;padding:0 2px`;
  el.append(icon, text, close);
  const h = host(); h.appendChild(el);
  while (h.children.length > 4) h.firstElementChild?.remove(); // never pile up
  let timer: ReturnType<typeof setTimeout>;
  const dismiss = () => { clearTimeout(timer); el.style.animation = 'mxToastOut .18s ease-in forwards'; setTimeout(() => el.remove(), 180); };
  close.addEventListener('click', dismiss);
  const arm = () => { timer = setTimeout(dismiss, ms ?? (kind === 'error' ? 6000 : 4000)); };
  el.addEventListener('mouseenter', () => clearTimeout(timer)); el.addEventListener('mouseleave', arm); // hover keeps it open
  arm();
}

export const toast = {
  success: (message: string, ms?: number) => show('success', message, ms),
  error: (message: string, ms?: number) => show('error', message, ms),
  info: (message: string, ms?: number) => show('info', message, ms),
};
