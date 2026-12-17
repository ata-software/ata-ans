/* Single composited wallpaper renderer. The SVG is the no-canvas fallback.
   The blurred copy is sampled from the same frame and painted only into
   visible glass bounds. No per-message backdrop-filter or animation clocks. */
(() => {
  'use strict';
  const frame = document.getElementById('iphoneFrame');
  const fallback = frame?.querySelector('svg.mystic-wallpaper');
  const chat = document.getElementById('chatViewport');
  const archive = document.getElementById('archiveModal');
  const archiveSheet = archive?.querySelector('.archive-sheet');
  const archiveList = document.getElementById('archiveList');
  if (!frame || !fallback || !chat || !window.Path2D || !window.ResizeObserver) return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const soft = document.createElement('canvas');
  const softCtx = soft.getContext('2d', { alpha: false });
  if (!ctx || !softCtx) return;
  // Reuse the existing blurred frame and a small scratch buffer for book cards.
  const cardSoft = document.createElement('canvas');
  const cardCtx = cardSoft.getContext('2d', {alpha:false});
  canvas.className = 'mystic-wall-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const source = new Image();
  source.src = 'arkaplan.webp';
  const W = 736, H = 945;
  let frostedSource;
  // Blur the original bitmap only once. No downsampled sharp pixels or
  // repeated per-frame readbacks: the soft rings share the sharp ring clock.
  function makeFrostedSource() {
    const c = document.createElement('canvas');
    c.width=W; c.height=H;
    const g=c.getContext('2d',{alpha:false,willReadFrequently:true});
    if (!g) return source;
    const hasNativeFilter = 'filter' in g;
    if (hasNativeFilter) g.filter='blur(5px)';
    if (hasNativeFilter && g.filter==='blur(5px)') {
      // Keep a same-coordinate base behind the blurred edge pixels.
      g.filter='none'; g.drawImage(source,0,0,W,H);
      g.filter='blur(5px)'; g.drawImage(source,0,0,W,H); g.filter='none';
      return c;
    }
    g.drawImage(source,0,0,W,H);
    const image=g.getImageData(0,0,W,H), a=image.data;
    let tmp=new Uint8ClampedArray(a.length);
    // Three separable box filters approximate Gaussian blur (sigma ~4.3).
    const pass=(src,dst,vertical,r)=>{
      const lines=vertical?W:H, len=vertical?H:W, step=vertical?W*4:4;
      for(let l=0;l<lines;l++){
        const base=vertical?l*4:l*W*4;
        let rr=0,gg=0,bb=0;
        for(let k=-r;k<=r;k++){
          let i=base+Math.max(0,Math.min(len-1,k))*step;
          rr+=src[i];gg+=src[i+1];bb+=src[i+2];
        }
        for(let x=0;x<len;x++){
          let i=base+x*step;
          dst[i]=rr/(2*r+1);dst[i+1]=gg/(2*r+1);dst[i+2]=bb/(2*r+1);dst[i+3]=255;
          let add=base+Math.min(len-1,x+r+1)*step,sub=base+Math.max(0,x-r)*step;
          rr+=src[add]-src[sub];gg+=src[add+1]-src[sub+1];bb+=src[add+2]-src[sub+2];
        }
      }
    };
    for(const r of [4,4,4]){pass(a,tmp,false,r);pass(tmp,a,true,r);}
    g.putImageData(image,0,0);return c;
  }
  const annulus = (x, y, outer, inner = 0) => {
    const p = new Path2D();
    p.arc(x, y, outer, 0, Math.PI * 2);
    if (inner) { p.moveTo(x + inner, y); p.arc(x, y, inner, 0, Math.PI * 2, true); }
    return p;
  };
  const layers = [
    [annulus(373,442,309,253),373,442,40000,1],
    [annulus(373,442,253,215),373,442,30000,-1],
    [annulus(372.5,441.5,178),372.5,441.5,20000,1]
  ];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const select = '.ios-status-bar,.ios-nav-bar,.ios-composer,.welcome-card,.message-date-separator span,.composer-card,.chat-bubble,.typing-bubble';
  let cardMask = null;
  let mask = null, maskDirty = true, trackUntil = 0, raf = 0, last = 0, phase = 0, ready = false;
  let pw = 0, ph = 0, cssW = 0, cssH = 0;
  const paused = () => document.hidden || motion.matches ||
    document.body.classList.contains('reduced-motion') ||
    document.body.classList.contains('mystic-universe-open') ||
    document.body.classList.contains('ans-security-blocked') ||
    document.body.classList.contains('ans-security-locked') ||
    document.documentElement.classList.contains('security-locked-boot') ||
    document.documentElement.classList.contains('a1q-page-hidden');
  const kick = () => { if (ready && !raf && !document.hidden) raf = requestAnimationFrame(tick); };
  const invalidate = () => { maskDirty = true; kick(); };
  const animateLayout = () => { trackUntil = performance.now() + 550; invalidate(); };
  const rounded = (path, x, y, w, h, r) => {
    r = Math.max(0, Math.min(r, w/2, h/2));
    if (path.roundRect) { path.roundRect(x,y,w,h,r); return; }
    path.moveTo(x+r,y); path.arcTo(x+w,y,x+w,y+h,r); path.arcTo(x+w,y+h,x,y+h,r);
    path.arcTo(x,y+h,x,y,r); path.arcTo(x,y,x+w,y,r); path.closePath();
  };
  function computeMask() {
    const bounds = canvas.getBoundingClientRect();
    const scroll = chat.getBoundingClientRect();
    const path = new Path2D();
    cardMask = null;
    let count = 0;
    const sx = pw / bounds.width, sy = ph / bounds.height;
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
    for (const e of frame.querySelectorAll(select)) {
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const inside = chat.contains(e);
      const left = Math.max(r.left,bounds.left,inside?scroll.left:-Infinity);
      const top = Math.max(r.top,bounds.top,inside?scroll.top:-Infinity);
      const right = Math.min(r.right,bounds.right,inside?scroll.right:Infinity);
      const bottom = Math.min(r.bottom,bounds.bottom,inside?scroll.bottom:Infinity);
      if (right <= left || bottom <= top) continue;
      const rad = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0;
      rounded(path,(left-bounds.left)*sx,(top-bounds.top)*sy,(right-left)*sx,(bottom-top)*sy,rad*Math.min(sx,sy));
      count++;
    }
    // The drawer is outside the frame. Include its visible bounds in the
    // same low-resolution frosted pass; do not sample a live CSS backdrop.
    if (archiveSheet && archive.classList.contains('active')) {
      const r = archiveSheet.getBoundingClientRect();
      const left = Math.max(r.left,bounds.left), top = Math.max(r.top,bounds.top);
      const right = Math.min(r.right,bounds.right), bottom = Math.min(r.bottom,bounds.bottom);
      if (right > left && bottom > top) {
        rounded(path,(left-bounds.left)*sx,(top-bounds.top)*sy,(right-left)*sx,(bottom-top)*sy,20*Math.min(sx,sy));
        count++;
      }
    }
    if (cardCtx && archiveList && archive?.classList.contains('active')) {
      const clip = archiveList.getBoundingClientRect();
      const cards = new Path2D();
      let visible = 0;
      for (const row of archiveList.querySelectorAll('.archive-row')) {
        const r = row.getBoundingClientRect();
        const l = Math.max(r.left,clip.left,bounds.left), t = Math.max(r.top,clip.top,bounds.top);
        const right = Math.min(r.right,clip.right,bounds.right), b = Math.min(r.bottom,clip.bottom,bounds.bottom);
        if (right <= l || b <= t) continue;
        rounded(cards,(l-bounds.left)*sx,(t-bounds.top)*sy,(right-l)*sx,(b-t)*sy,3*Math.min(sx,sy));
        visible++;
      }
      if (visible) cardMask = cards;
    }
    mask = count ? path : null;
    maskDirty = false;
  }
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    if (w === cssW && h === cssH) return true;
    cssW = w; cssH = h;
    // Cap device pixel work; preserve detail on normal mobile screen sizes.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(950000/(w*h)));
    pw = Math.max(1,Math.round(w*dpr)); ph = Math.max(1,Math.round(h*dpr));
    canvas.width = pw; canvas.height = ph;
    soft.width = Math.max(1,Math.round(pw / 2));
    soft.height = Math.max(1,Math.round(ph / 2));
    ctx.imageSmoothingEnabled = softCtx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    softCtx.imageSmoothingQuality = 'medium';
    if (cardCtx) {
      cardSoft.width=Math.max(1,Math.round(pw/6));
      cardSoft.height=Math.max(1,Math.round(ph/6));
      cardCtx.imageSmoothingEnabled=true;
      cardCtx.imageSmoothingQuality='medium';
    }
    maskDirty = true;
    return true;
  }
  function paint(target, bitmap, sx, sy) {
    const scale = Math.max(pw/W,ph/H), ox = (pw-W*scale)/2, oy = (ph-H*scale)/2;
    target.setTransform(scale*sx,0,0,scale*sy,ox*sx,oy*sy);
    target.drawImage(bitmap,0,0,W,H);
    for (const [path,x,y,period,direction] of layers) {
      target.save(); target.clip(path,'evenodd'); target.translate(x,y);
      target.rotate((phase%period)/period * Math.PI*2*direction);
      target.drawImage(bitmap,-x,-y,W,H); target.restore();
    }
    target.setTransform(1,0,0,1,0,0);
  }
  function render(now) {
    if (!size()) return;
    paint(ctx,source,1,1);
    if (maskDirty || now < trackUntil) computeMask();
    if (mask) {
      paint(softCtx,frostedSource,soft.width/pw,soft.height/ph);
      ctx.save(); ctx.clip(mask); ctx.drawImage(soft,0,0,pw,ph); ctx.restore();
      // Only visible book cards get the extra softened sample. The underlying
      // animation phase, tint alpha, and all other glass surfaces stay unchanged.
      if (cardMask && cardCtx) {
        cardCtx.drawImage(soft,0,0,cardSoft.width,cardSoft.height);
        ctx.save(); ctx.clip(cardMask); ctx.drawImage(cardSoft,0,0,pw,ph); ctx.restore();
      }
    }
  }
  function tick(now) {
    raf = 0;
    if (document.hidden) { last = 0; return; }
    const stopped = paused();
    if (!last || now-last >= 15 || maskDirty) {
      if (!stopped && last) phase += Math.min(now-last,100);
      last = now;
      try { render(now); } catch (_) { ready = false; canvas.remove(); frame.classList.remove('mystic-canvas-active'); return; }
    }
    if (!stopped || now < trackUntil) kick();
    else last = 0;
  }
  function start() {
    if (ready) return;
    frame.insertBefore(canvas,fallback.nextSibling);
    ready = true;
    try { frostedSource=makeFrostedSource(); render(performance.now()); } catch (_) { ready = false; canvas.remove(); return; }
    frame.classList.add('mystic-canvas-active');
    const observer = new ResizeObserver(animateLayout);
    observer.observe(frame); observer.observe(chat);
    for(const bar of frame.querySelectorAll('.ios-status-bar,.ios-nav-bar,.ios-composer')) observer.observe(bar);
    const content = document.getElementById('chatContent');
    const composer = document.getElementById('iosComposer');
    if(content) observer.observe(content);
    if(composer) observer.observe(composer);
    new MutationObserver(animateLayout).observe(chat,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden']});
    new MutationObserver(invalidate).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme']});
    new MutationObserver(invalidate).observe(document.body,{attributes:true,attributeFilter:['class']});
    // Recompute during the short slide, then cache the mask until layout changes.
    if (archive) new MutationObserver(animateLayout).observe(archive,{attributes:true,attributeFilter:['class']});
    if (archiveList) {
      archiveList.addEventListener('scroll',invalidate,{passive:true});
      observer.observe(archiveList);
      new MutationObserver(invalidate).observe(archiveList,{childList:true,subtree:true});
    }
    chat.addEventListener('scroll',invalidate,{passive:true});
    window.addEventListener('resize',animateLayout,{passive:true});
    window.visualViewport?.addEventListener('resize',animateLayout,{passive:true});
    document.addEventListener('visibilitychange',()=>{last=0; invalidate();});
    if (motion.addEventListener) motion.addEventListener('change',invalidate);
    else motion.addListener(invalidate);
    kick();
  }
  if (source.complete && source.naturalWidth) start();
  else source.addEventListener('load',start,{once:true});
})();
