import type { ObjType } from '../lib/types';
export function IconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <symbol id="i-galaxy" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-25 12 12)" fill="currentColor" opacity=".35" /><ellipse cx="12" cy="12" rx="4" ry="2" transform="rotate(-25 12 12)" fill="currentColor" /></symbol>
      <symbol id="i-globular" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".18" /><circle cx="12" cy="12" r="5" fill="currentColor" opacity=".5" /><circle cx="12" cy="12" r="2.2" fill="currentColor" /></symbol>
      <symbol id="i-open" viewBox="0 0 24 24"><g fill="currentColor"><circle cx="6" cy="8" r="1.8" /><circle cx="12" cy="5" r="1.4" /><circle cx="17" cy="9" r="2" /><circle cx="9" cy="14" r="1.5" /><circle cx="15" cy="16" r="1.7" /><circle cx="7" cy="19" r="1.2" /><circle cx="19" cy="18" r="1.2" /></g></symbol>
      <symbol id="i-nebula" viewBox="0 0 24 24"><path d="M4 15c-1-4 3-7 6-6 1-3 6-4 8-1 3 0 4 4 2 6 1 3-3 5-6 4-2 2-6 2-7 0-3 0-4-2-3-3z" fill="currentColor" opacity=".55" /><circle cx="12" cy="13" r="1.4" fill="currentColor" /></symbol>
      <symbol id="i-planetary" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="3" opacity=".8" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></symbol>
      <symbol id="i-double" viewBox="0 0 24 24"><circle cx="9" cy="12" r="4" fill="currentColor" /><circle cx="16.5" cy="10" r="2.3" fill="currentColor" opacity=".7" /></symbol>
      <symbol id="i-star" viewBox="0 0 24 24"><path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="currentColor" /></symbol>
      <symbol id="i-planet" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.5" fill="currentColor" /><ellipse cx="12" cy="12" rx="10.5" ry="3.2" fill="none" stroke="currentColor" strokeWidth="1.5" transform="rotate(-18 12 12)" /></symbol>
      <symbol id="i-moon" viewBox="0 0 24 24"><path d="M15 3a9 9 0 1 0 6 13A8 8 0 0 1 15 3z" fill="currentColor" /></symbol>
    </svg>
  );
}
export const Ic = ({ t, size }: { t: ObjType; size?: number }) => (
  <svg className="ic" aria-hidden="true" style={size ? { width: size, height: size, color: 'var(--ice)' } : undefined}><use href={`#i-${t}`} /></svg>
);
