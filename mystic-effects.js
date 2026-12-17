/* Decorative interaction only. No camera, microphone, network or chat data. */
(() => {
  'use strict';
  const frame = document.getElementById('iphoneFrame'), avatar = document.getElementById('liveEyeAvatar');
  if (!frame || !avatar) return;
  const body = document.body, root = document.documentElement;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const active = () => !document.hidden && !media.matches &&
    !body.classList.contains('reduced-motion') &&
    !body.classList.contains('ans-security-blocked') &&
    !body.classList.contains('ans-security-locked') &&
    !root.classList.contains('security-locked-boot') &&
    !root.classList.contains('a1q-page-hidden') &&
    !window.A1Q?.isCountingDown?.() && !window.A1Q?.isLocked?.();
  let gazeRaf = 0, relax = 0, errorTimer = 0, px = 0, py = 0;
  const neutral = () => { avatar.style.setProperty('--gaze-x','0px');avatar.style.setProperty('--gaze-y','0px'); };
  const track = e => {
    if(!active()) return;
    px=e.clientX;py=e.clientY;
    if(!gazeRaf) gazeRaf=requestAnimationFrame(()=>{
      gazeRaf=0;
      if(!active()) return neutral();
      const r=avatar.getBoundingClientRect(), dx=px-(r.left+r.width/2),dy=py-(r.top+r.height/2);
      const length=Math.hypot(dx,dy)||1, amount=Math.min(1,length/120);
      avatar.style.setProperty('--gaze-x', (5*dx/length*amount).toFixed(2)+'px');
      avatar.style.setProperty('--gaze-y', (3.3*dy/length*amount).toFixed(2)+'px');
    });
    clearTimeout(relax);relax=setTimeout(neutral,1300);
  };
  frame.addEventListener('pointermove',track,{passive:true});
  frame.addEventListener('pointerdown',track,{passive:true});
  frame.addEventListener('pointerleave',neutral,{passive:true});
  const fields=['questionInput','petitionInput'].map(id=>document.getElementById(id)).filter(Boolean);
  const focus = () => body.classList.toggle('mystic-input-active', fields.includes(document.activeElement));
  fields.forEach(e=>{e.addEventListener('focus',focus);e.addEventListener('blur',()=>setTimeout(focus,0));});
  function reset() {
    if(active()) return;
    neutral();if(body.classList.contains('mystic-eye-error')) body.classList.remove('mystic-eye-error');
    if(gazeRaf) cancelAnimationFrame(gazeRaf);gazeRaf=0;
  }
  const observer = new MutationObserver(reset);
  observer.observe(body,{attributes:true,attributeFilter:['class']});
  observer.observe(root,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',reset);
  media.addEventListener?.('change',reset);
  window.MysticEffects = {
    reply(failed) {
      if(!active()) return;
      clearTimeout(errorTimer);body.classList.toggle('mystic-eye-error',!!failed);
      if(failed) errorTimer=setTimeout(()=>body.classList.remove('mystic-eye-error'),1400);

    }
  };
})();
