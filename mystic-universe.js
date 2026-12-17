/* On-demand 3D perspective scene. One capped canvas, no libraries or network APIs.
   All geometry lives in world space; projection and depth order follow camera orbit. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const root=$('hiddenUniverse'),canvas=$('universeCanvas'),stage=$('universeStage');
  const trigger=document.querySelector('.universe-trigger'), app=$('deviceWrapper');
  if(!root||!canvas||!stage||!trigger||!app)return;
  const detail=$('universeSealDetail'), loading=$('universeLoading');
  const sealNames=['Lanetli Göz','Hilal ve Yıldız','Kadim Elmas','Altı Köşeli Tılsım','Karanlık Asa','Üçlü Mühür'];
  const sealColors=['#c65e69','#e5b866','#71c49a','#76a8ed','#bb90df','#c4cdd7'];
  const palettes={
    light:{ring:'#e3bd79',soft:'#af8650',bright:'#fff1c4',smoke:'#e8c788',spark:'#fff0be'},
    dark:{ring:'#b9a1ed',soft:'#77549b',bright:'#e9dbff',smoke:'#b9a0e5',spark:'#e9d8ff'},
    kurt:{ring:'#df697b',soft:'#a13c50',bright:'#ffd1ba',smoke:'#ef737b',spark:'#ffb49c'}
  };
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>motion.matches||document.body.classList.contains('reduced-motion');
  const blocked=()=>document.body.classList.contains('ans-security-blocked')||document.body.classList.contains('ans-security-locked')||document.documentElement.classList.contains('security-locked-boot')||!$('mysticIntro')?.hidden;
  let ctx=null, opened=false, raf=0, last=0, phase=0, w=0,h=0,dpr=1, yaw=.36,pitch=-.37,zoom=1, hit=[], previousInert=false, opener=null;
  let hold=0, holdPointer=null, startX=0,startY=0;
  let pointerMoved=false, pointerPinched=false, lastDistance=0;
  const pointers=new Map();
  const TAU=Math.PI*2;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  let seed=7525;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const stars=Array.from({length:74},()=>({x:rand(),y:rand(),a:.12+rand()*.4,r:.25+rand()*.9}));
  const motes=Array.from({length:30},()=>({a:rand()*TAU,r:.6+rand()*2.05,y:(rand()-.5)*2.5,s:.4+rand()*1.3,p:rand()*TAU}));
  const rings=[
    {r:1.19,tilt:.18,twist:.2,ticks:40,weight:1.35},
    {r:1.58,tilt:1.04,twist:-.62,ticks:48,weight:1.1},
    {r:1.97,tilt:.82,twist:1.2,ticks:56,weight:1.0},
    {r:2.27,tilt:.55,twist:.28,ticks:0,weight:.7}
  ];
  const circle=Array.from({length:97},(_,i)=>[Math.cos(i*TAU/96),Math.sin(i*TAU/96)]);
  const assets={};let loaded=false,tintSmoke=null,tintKey='';
  function loadAssets(){
    if(loaded)return;loaded=true;
    for(const [key,src] of Object.entries({seals:'mystic-seals-v2.png',glass:'mystic-crystal-v2.png',smoke:'mystic-smoke-mask.png',dust:'mystic-dust-mask.png'})){
      const img=new Image();assets[key]=img;img.onload=()=>{if(opened)requestFrame()};img.src=src;
    }
  }
  const ready=img=>!!(img?.complete&&img.naturalWidth);
  function makeTint(palette){
    if(!ready(assets.smoke))return null;
    if(tintSmoke&&tintKey===palette.smoke)return tintSmoke;
    const c=document.createElement('canvas');c.width=c.height=192;
    const g=c.getContext('2d');if(!g)return null;
    g.drawImage(assets.smoke,0,0,192,192);g.globalCompositeOperation='source-in';
    const col=g.createLinearGradient(0,0,192,192);col.addColorStop(0,palette.bright);col.addColorStop(1,palette.smoke);
    g.fillStyle=col;g.fillRect(0,0,192,192);tintSmoke=c;tintKey=palette.smoke;return c;
  }
  function resize(){
    if(!opened||!ctx)return;
    const b=stage.getBoundingClientRect();
    if(b.width<1||b.height<1)return;
    const nw=Math.round(b.width),nh=Math.round(b.height);
    const nd=Math.min(devicePixelRatio||1,1.5,Math.sqrt(950000/(nw*nh)));
    if(nw!==w||nh!==h||nd!==dpr){w=nw;h=nh;dpr=nd;canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));}
    requestFrame();
  }
  function requestFrame(){
    if(opened&&ctx&&!document.hidden&&!raf&&detail.hidden)raf=requestAnimationFrame(tick);
  }
  function tick(now){
    raf=0;
    if(!opened||document.hidden||!ctx)return;
    const dt=last?Math.min(50,now-last):0;last=now;
    if(!reduced()&&detail.hidden)phase+=dt*.001;
    try{draw();}catch(e){loading.textContent='Evren çizilemedi. Kapatıp yeniden açabilirsin.';loading.hidden=false;return;}
    if(!reduced()&&detail.hidden)requestFrame();else last=0;
  }
  function draw(){
    if(!w||!h)return;
    const theme=document.documentElement.dataset.theme||'dark',p=palettes[theme]||palettes.dark;
    const base=Math.min(w,h)*.173*zoom,cx=w*.5,cy=h*.5;
    const sy=Math.sin(yaw),co=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const project=(x,y,z)=>{
      const xx=x*co+z*sy, zz=-x*sy+z*co;
      const yy=y*cp-zz*sp, depth=y*sp+zz*cp;
      const k=6.8/(6.8-depth);
      return {x:cx+xx*base*k,y:cy+yy*base*k,z:depth,k};
    };
    function ringPoint(r,c,s,tilt,twist){
      const x=r*c,y=r*s*Math.cos(tilt),z=r*s*Math.sin(tilt);
      const c2=Math.cos(twist),s2=Math.sin(twist);
      return project(x*c2-z*s2,y,x*s2+z*c2);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    // A calm field of faint stars and drifting embers behind the 3D scene.
    ctx.fillStyle=p.bright;
    for(const s of stars){ctx.globalAlpha=s.a;ctx.fillRect(s.x*w,s.y*h,s.r,s.r);}
    ctx.globalAlpha=1;
    const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,base*2.7);
    glow.addColorStop(0,p.soft+'28');glow.addColorStop(.47,p.soft+'13');glow.addColorStop(1,p.soft+'00');
    ctx.fillStyle=glow;ctx.fillRect(cx-base*2.7,cy-base*2.7,base*5.4,base*5.4);
    const projectedRings=rings.map((ring,i)=>{
      const tilt=ring.tilt+Math.sin(phase*.16+i)*.10,twist=ring.twist+phase*(i%2?-.065:.055);
      const points=circle.map(([c,s])=>ringPoint(ring.r,c,s,tilt,twist));
      const ticks=[];
      for(let j=0;j<ring.ticks;j++){
        const a=j*TAU/ring.ticks+phase*(i%2?-.15:.13);
        const c=Math.cos(a),s=Math.sin(a);
        ticks.push([ringPoint(ring.r,c,s,tilt,twist),ringPoint(ring.r+(j%4===0?.105:.05),c,s,tilt,twist)]);
      }
      return {ring,points,ticks};
    });
    const sigil=[];
    for(let t=0;t<2;t++){
      const corners=Array.from({length:3},(_,i)=>{const a=-Math.PI/2+t*Math.PI+i*TAU/3+phase*.08;return ringPoint(1.13,Math.cos(a),Math.sin(a),.18,.2);});
      for(let i=0;i<3;i++)sigil.push([corners[i],corners[(i+1)%3]]);
    }
    function traces(front){
      ctx.beginPath();
      for(const [a,b] of sigil){if(((a.z+b.z)*.5>=0)!==front)continue;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}
      ctx.strokeStyle=p.ring;ctx.globalAlpha=front?.48:.18;ctx.lineWidth=.9;ctx.stroke();
      for(const {ring,points,ticks} of projectedRings){
        ctx.beginPath();
        for(let i=1;i<points.length;i++){
          const a=points[i-1],b=points[i];
          if(((a.z+b.z)*.5>=0)!==front)continue;
          ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        }
        ctx.strokeStyle=p.soft;ctx.globalAlpha=front?.30:.14;ctx.lineWidth=ring.weight+3;ctx.stroke();
        ctx.strokeStyle=p.ring;ctx.globalAlpha=front?.88:.35;ctx.lineWidth=ring.weight;ctx.stroke();
        ctx.beginPath();
        for(const [a,b] of ticks){
          if(((a.z+b.z)*.5>=0)!==front)continue;
          ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        }
        ctx.globalAlpha=front?.64:.27;ctx.lineWidth=.9;ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    // Seals orbit a tilted ellipse; actual depth controls both scale and draw order.
    const seals=sealNames.map((_,i)=>{
      const a=phase*.27+i*TAU/6;
      const q=ringPoint(2.26,Math.cos(a),Math.sin(a),.55,.28);
      return {...q,i,size:clamp(base*.69*q.k,34,90)};
    }).sort((a,b)=>a.z-b.z);
    hit=[];
    function drawSeals(front){
      for(const s of seals){
        if((s.z>=0)!==front)continue;
        const radius=s.size*.49;
        ctx.globalAlpha=front?1:.72;
        ctx.beginPath();ctx.arc(s.x,s.y,radius*1.14,0,TAU);ctx.strokeStyle=sealColors[s.i];ctx.lineWidth=1;ctx.stroke();
        if(ready(assets.seals)){const cell=assets.seals.naturalWidth/6;ctx.drawImage(assets.seals,cell*s.i,0,cell,assets.seals.naturalHeight,s.x-s.size/2,s.y-s.size/2,s.size,s.size);}
        else{ctx.beginPath();ctx.arc(s.x,s.y,radius*.78,0,TAU);ctx.fillStyle=sealColors[s.i];ctx.fill();}
        hit.push({x:s.x,y:s.y,radius:Math.max(21,radius),i:s.i,z:s.z});
      }
      ctx.globalAlpha=1;
    }
    traces(false);drawSeals(false);
    // Central sphere: transparent glass with independently drifting smoke.
    const q=project(0,0,0),r=base*.77;
    const aura=ctx.createRadialGradient(q.x,q.y,r*.48,q.x,q.y,r*1.28);
    aura.addColorStop(0,p.bright+'12');aura.addColorStop(.7,p.soft+'19');aura.addColorStop(1,p.soft+'00');
    ctx.fillStyle=aura;ctx.beginPath();ctx.arc(q.x,q.y,r*1.28,0,TAU);ctx.fill();
    ctx.save();ctx.beginPath();ctx.arc(q.x,q.y,r*.98,0,TAU);ctx.clip();
    // A very light glass body keeps space visible through the sphere.
    const interior=ctx.createRadialGradient(q.x-r*.36,q.y-r*.46,r*.08,q.x,q.y,r);
    interior.addColorStop(0,p.bright+'0e');interior.addColorStop(.68,p.soft+'10');interior.addColorStop(1,p.soft+'40');
    ctx.fillStyle=interior;ctx.fillRect(q.x-r,q.y-r,2*r,2*r);
    const smoke=makeTint(p);
    if(smoke){
      ctx.save();ctx.translate(q.x+Math.sin(phase*.7)*r*.11,q.y+Math.cos(phase*.5)*r*.1);
      ctx.rotate(phase*.22);ctx.globalAlpha=.82;ctx.drawImage(smoke,-r*.77,-r*.77,r*1.54,r*1.54);ctx.restore();
    }
    if(ready(assets.dust)){ctx.save();ctx.translate(q.x,q.y);ctx.rotate(-phase*.12);ctx.globalAlpha=.50;ctx.drawImage(assets.dust,-r*.72,-r*.72,r*1.44,r*1.44);ctx.restore();}
    ctx.restore();
    if(ready(assets.glass))ctx.drawImage(assets.glass,q.x-r,q.y-r,r*2,r*2);
    else{ctx.beginPath();ctx.arc(q.x,q.y,r,0,TAU);ctx.strokeStyle=p.bright;ctx.lineWidth=1.2;ctx.stroke();}
    traces(true);drawSeals(true);
    // Sparse 3D particles and occasional fine electrical filaments.
    ctx.fillStyle=p.spark;
    for(const m of motes){
      const a=m.a+phase*.19,pt=project(m.r*Math.cos(a),m.y+Math.sin(phase*.7+m.p)*.2,m.r*Math.sin(a));
      if(pt.z<0&&Math.hypot(pt.x-cx,pt.y-cy)<r)continue;
      ctx.globalAlpha=.13+.24*(.5+.5*Math.sin(phase*1.2+m.p));ctx.beginPath();ctx.arc(pt.x,pt.y,Math.max(.4,m.s*pt.k),0,TAU);ctx.fill();
    }
    ctx.globalAlpha=1;
    const pulse=(Math.sin(phase*2.6)+1)/2;
    if(!reduced()&&pulse>.88){
      const a=phase*.9;ctx.beginPath();
      for(let i=0;i<4;i++){
        const t=a+i*.085,rr=1.78+(i%2)*.12;
        const pt=ringPoint(rr,Math.cos(t),Math.sin(t),.82,1.2);
        if(i)ctx.lineTo(pt.x,pt.y);else ctx.moveTo(pt.x,pt.y);
      }
      ctx.strokeStyle=p.bright;ctx.globalAlpha=(pulse-.88)*4;ctx.lineWidth=1.2;ctx.stroke();ctx.globalAlpha=1;
    }
  }
  function changeZoom(mult){zoom=clamp(zoom*mult,.64,1.65);requestFrame();}
  function reset(){yaw=.36;pitch=-.37;zoom=1;requestFrame();}
  function showSeal(i){
    if(!opened||i<0||i>=sealNames.length)return;
    $('universeSealName').textContent=sealNames[i];
    $('universeSealArt').style.setProperty('--universe-seal-position',(i*20)+'%');
    detail.hidden=false;
    if(raf){cancelAnimationFrame(raf);raf=0;}last=0;
    $('universeSealClose').focus({preventScroll:true});
  }
  function hideSeal(){
    if(detail.hidden)return;detail.hidden=true;canvas.focus({preventScroll:true});requestFrame();
  }
  function escape(){if(!detail.hidden)hideSeal();else close();}
  function cancelHold(){
    if(hold)clearTimeout(hold);hold=0;holdPointer=null;trigger.classList.remove('universe-holding');
  }
  function open(){
    if(opened||blocked()||app.inert)return;
    if(document.querySelector('.ios-modal-overlay.active,.ios-alert-overlay.active'))return;
    cancelHold();opener=document.activeElement;previousInert=app.inert;
    root.hidden=false;root.inert=false;opened=true;app.inert=true;
    document.body.classList.add('mystic-universe-open');
    detail.hidden=true;loading.hidden=true;phase=0;last=0;w=h=0;hit=[];reset();
    try{ctx=canvas.getContext('2d',{alpha:true,desynchronized:true});}catch(_){ctx=null;}
    if(!ctx){loading.textContent='Bu cihaz 3D sahneyi görüntüleyemiyor.';loading.hidden=false;}
    else{loadAssets();resize();requestFrame();}
    $('universeClose').focus({preventScroll:true});
  }
  function close(){
    cancelHold();if(!opened)return;
    opened=false;if(raf)cancelAnimationFrame(raf);raf=0;last=0;hit=[];pointers.clear();
    root.hidden=true;root.inert=true;detail.hidden=true;
    document.body.classList.remove('mystic-universe-open');
    app.inert=previousInert||blocked();
    // Drop the active render surface while closed; textures stay cached.
    canvas.width=1;canvas.height=1;w=h=0;ctx=null;
    if(opener?.isConnected&&!app.inert)opener.focus({preventScroll:true});opener=null;
  }
  trigger.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||opened||blocked()||app.inert)return;
    cancelHold();holdPointer=e.pointerId;startX=e.clientX;startY=e.clientY;
    try{trigger.setPointerCapture(e.pointerId);}catch(_){}
    trigger.classList.add('universe-holding');
    hold=setTimeout(()=>{hold=0;open();},3000);
  });
  trigger.addEventListener('pointermove',e=>{
    if(e.pointerId===holdPointer&&Math.hypot(e.clientX-startX,e.clientY-startY)>10)cancelHold();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])trigger.addEventListener(event,cancelHold);
  trigger.addEventListener('contextmenu',e=>e.preventDefault());
  trigger.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
  canvas.addEventListener('pointerdown',e=>{
    if(!opened||!detail.hidden)return;
    if(pointers.size===0){pointerMoved=false;pointerPinched=false;}
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY});
    try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    if(pointers.size===2){pointerPinched=true;const [a,b]=[...pointers.values()];lastDistance=Math.hypot(a.x-b.x,a.y-b.y);}
  });
  canvas.addEventListener('pointermove',e=>{
    const v=pointers.get(e.pointerId);if(!v)return;
    const dx=e.clientX-v.x,dy=e.clientY-v.y;v.x=e.clientX;v.y=e.clientY;
    if(Math.hypot(v.x-v.sx,v.y-v.sy)>6)pointerMoved=true;
    if(pointers.size===2){const [a,b]=[...pointers.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(lastDistance>0&&d>0)changeZoom(d/lastDistance);lastDistance=d;}
    else if(pointers.size===1&&pointerMoved){yaw+=dx*.009;pitch=clamp(pitch+dy*.009,-1.45,1.45);requestFrame();}
  });
  function pointerEnd(e,cancel){
    const v=pointers.get(e.pointerId);if(!v)return;
    pointers.delete(e.pointerId);lastDistance=0;
    if(cancel||pointerMoved||pointerPinched||pointers.size!==0)return;
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    const selected=[...hit].reverse().find(s=>Math.hypot(x-s.x,y-s.y)<=s.radius);
    if(selected)showSeal(selected.i);
  }
  canvas.addEventListener('pointerup',e=>pointerEnd(e,false));
  canvas.addEventListener('pointercancel',e=>pointerEnd(e,true));
  canvas.addEventListener('lostpointercapture',e=>pointerEnd(e,true));
  canvas.addEventListener('wheel',e=>{if(opened){e.preventDefault();changeZoom(Math.exp(-e.deltaY*.001));}},{passive:false});
  canvas.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft')yaw-=.15;else if(e.key==='ArrowRight')yaw+=.15;
    else if(e.key==='ArrowUp')pitch=clamp(pitch-.15,-1.45,1.45);else if(e.key==='ArrowDown')pitch=clamp(pitch+.15,-1.45,1.45);
    else if(e.key==='+'||e.key==='=')changeZoom(1.1);else if(e.key==='-')changeZoom(.91);
    else if(e.key==='Enter'){const s=[...hit].sort((a,b)=>b.z-a.z)[0];if(s)showSeal(s.i);}
    else return;e.preventDefault();requestFrame();
  });
  $('universeClose').addEventListener('click',close);
  $('universeZoomOut').addEventListener('click',()=>changeZoom(.88));$('universeZoomIn').addEventListener('click',()=>changeZoom(1.14));$('universeReset').addEventListener('click',reset);
  $('universeSealClose').addEventListener('click',hideSeal);
  detail.addEventListener('click',e=>{if(e.target===detail)hideSeal();});
  window.addEventListener('resize',resize,{passive:true});
  window.visualViewport?.addEventListener('resize',resize,{passive:true});
  if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(stage);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelHold();if(raf)cancelAnimationFrame(raf);raf=0;last=0;}else if(opened){resize();requestFrame();}});
  window.addEventListener('pagehide',close);
  if(motion.addEventListener)motion.addEventListener('change',requestFrame);else motion.addListener(requestFrame);
  window.HiddenUniverse={isOpen:()=>opened,close,escape};
})();
