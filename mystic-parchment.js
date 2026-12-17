/* Local, paginated PNG parchment exports; no network or background work. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('parchmentPreview'), canvas = $('parchmentCanvas');
  const sheet = document.querySelector('#archiveModal .archive-sheet');
  if (!panel || !canvas || !sheet) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const download = $('parchmentDownload'), pageLabel = $('parchmentPage'), saveStatus=$('parchmentSaveStatus');
  const prev = $('parchmentPrev'), next = $('parchmentNext');
  const COLUMN = 720, W = COLUMN * 2, LEFT = 64, RIGHT = 656, LIMIT = 41, STEP = 31;
  let pages = [], index = 0, title = '', date = '', href = '', revision = 0, opener = null;
  let pngBlob=null, pngName='', sharing=false;
  const bodyFont = '25px Georgia, "Times New Roman", serif';
  const replyFont = '700 30px "Canela Bark","Sahir Handwriting","Noto Naskh Arabic","Geeza Pro",Georgia,serif';
  const loadReplyFont=()=>document.fonts?.load?Promise.allSettled([
    document.fonts.load('700 30px "Canela Bark"','Türkçe Çağrı Şükrü'),
    document.fonts.load('30px "Sahir Handwriting"','Türkçe Çağrı Şükrü')
  ]):Promise.resolve();
  const labelFont = 'bold 18px system-ui, sans-serif';
  // Same six-colour sprite and sequence as the live chat.
  const sealSprite = new Image();
  let sealState='idle';
  function prepareSeals(){
    if(sealState!=='idle'||!pages.some(spread=>spread.some(col=>col.some(line=>line.seal>=0))))return;
    sealState='loading';
    sealSprite.onload=()=>{sealState='ready';if(!panel.hidden)render();};
    sealSprite.onerror=()=>{sealState='failed';if(!panel.hidden)render();};
    sealSprite.src='mystic-seals-v2.png';
  }
  function drawSeal(n,x,y){
    if(sealState==='ready'){
      const cell=sealSprite.naturalWidth/6;
      ctx.drawImage(sealSprite,n*cell,0,cell,sealSprite.naturalHeight,x,y,32,32);
    }else if(sealState==='failed'){
      ctx.save();ctx.fillStyle=['#a33240','#b5842c','#3d875e','#376ea7','#8351a7','#808991'][n];
      ctx.beginPath();ctx.arc(x+16,y+16,14,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff3dd';ctx.font='bold 20px Georgia, serif';ctx.textAlign='center';ctx.fillText('✧',x+16,y+23);ctx.restore();
    }
  }
  function wrap(value, maxWidth) {
    const lines = [];
    for (const text of String(value ?? '').replace(/\r\n?/g,'\n').split('\n')) {
      let line = '';
      for (const word of text.split(/\s+/u)) {
        if (!word) continue;
        const test = line ? line+' '+word : word;
        if (ctx.measureText(test).width <= maxWidth) {line=test;continue;}
        if (line) {lines.push(line);line='';}
        if (ctx.measureText(word).width <= maxWidth) {line=word;continue;}
        for(const char of Array.from(word)){
          if(line && ctx.measureText(line+char).width>maxWidth){lines.push(line);line='';}
          line+=char;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  function paginate(messages) {
    const result = []; let page = [], sealOrdinal=0;
    const flush=()=>{if(page.length){result.push(page);page=[];}};
    for(const [i,m] of messages.entries()){
      const marked=!m.isUser&&(typeof m.hasSeal==='boolean'?m.hasSeal:(i>0&&!messages[i-1].isUser));
      const seal=marked?sealOrdinal++%6:-1;
      ctx.font=m.isUser?bodyFont:replyFont;
      const lines=wrap(String(m.text ?? '').replaceAll('ATA ANS','الساحر'),RIGHT-LEFT);
      const label=(m.isUser?'SORU':'الساحر')+(m.timeStr?'  •  '+m.timeStr:'');
      let pos=0;
      while(pos<lines.length){
        if(page.length>LIMIT-3)flush();
        page.push({kind:'label',text:label+(pos?'  (devam)':''),user:!!m.isUser,seal:pos===0?seal:-1});
        const n=Math.min(lines.length-pos,LIMIT-page.length);
        for(let i=0;i<n;i++)page.push({kind:'line',text:lines[pos++],user:!!m.isUser});
        if(pos<lines.length)flush();
        else if(page.length<LIMIT)page.push({kind:'space'});
      }
    }
    flush();
    // A single exported PNG holds two former pages, read left to right.
    const spreads=[];
    for(let i=0;i<result.length;i+=2)spreads.push([result[i],result[i+1]||[]]);
    return spreads;
  }
  function ornament(x,y){
    ctx.save();ctx.translate(x,y);ctx.strokeStyle='#88512f';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(-24,0);ctx.lineTo(-8,0);ctx.moveTo(8,0);ctx.lineTo(24,0);
    ctx.moveTo(0,-7);ctx.lineTo(7,0);ctx.lineTo(0,7);ctx.lineTo(-7,0);ctx.closePath();ctx.stroke();ctx.restore();
  }
  function drawBlackEyes(x,y,width){
    ctx.save();ctx.translate(x,y);ctx.scale(width/120,width/120);
    ctx.strokeStyle='#121212';ctx.fillStyle='#121212';ctx.lineWidth=3.6;
    ctx.lineJoin='round';ctx.lineCap='round';
    // Identical brow and closed-eye geometry to the navigation icon.
    ctx.beginPath();
    ctx.moveTo(5,14);ctx.quadraticCurveTo(26,3,51,14);
    ctx.moveTo(69,14);ctx.quadraticCurveTo(94,3,115,14);
    ctx.moveTo(5,30);ctx.quadraticCurveTo(29,47,53,30);
    ctx.moveTo(15,36);ctx.lineTo(11,41);
    ctx.moveTo(26,39);ctx.lineTo(25,45);
    ctx.moveTo(40,37);ctx.lineTo(43,42);
    ctx.stroke();
    ctx.beginPath();ctx.moveTo(67,31);ctx.quadraticCurveTo(93,8,115,31);
    ctx.quadraticCurveTo(91,53,67,31);ctx.closePath();ctx.stroke();
    ctx.save();ctx.clip();
    ctx.lineWidth=2;ctx.beginPath();ctx.arc(91,30,12.3,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(91,16);ctx.bezierCurveTo(84.5,23,84.5,37,91,44);
    ctx.bezierCurveTo(97.5,37,97.5,23,91,16);ctx.closePath();ctx.fill();
    ctx.restore();ctx.restore();
  }
  function release() {
    if(href){if(href.startsWith('blob:'))URL.revokeObjectURL(href);href='';}
    pngBlob=null;pngName='';download.disabled=true;download.setAttribute('aria-disabled','true');
    saveStatus.hidden=true;saveStatus.textContent='';
  }
  function render() {
    if(!pages.length)return;
    const job=++revision;release();
    const [leftPage,rightPage]=pages[index];
    // Always keep the full two-column parchment size, even for short chats.
    const H=286+LIMIT*STEP;
    canvas.width=W;canvas.height=H;
    const paper=ctx.createLinearGradient(0,0,W,H);
    paper.addColorStop(0,'#dfbc88');paper.addColorStop(.26,'#f5e5c5');paper.addColorStop(.7,'#ead4ad');paper.addColorStop(1,'#cfa675');
    ctx.fillStyle=paper;ctx.fillRect(0,0,W,H);
    const vignette=ctx.createRadialGradient(W/2,H/2,W*.12,W/2,H/2,Math.hypot(W,H)*.58);
    vignette.addColorStop(0,'#61361600');vignette.addColorStop(.7,'#61361603');vignette.addColorStop(1,'#61361643');
    ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    // A deterministic fleck texture, painted only when exported.
    let seed=7525;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    ctx.fillStyle='rgba(112,66,36,.10)';
    for(let i=0;i<950;i++)ctx.fillRect(rand()*W,rand()*H,.6+rand()*1.5,.6+rand()*1.5);
    ctx.strokeStyle='#895533';ctx.lineWidth=2;ctx.strokeRect(23,23,W-46,H-46);
    ctx.strokeStyle='#ac8053';ctx.lineWidth=1;ctx.strokeRect(33,33,W-66,H-66);
    for(const x of [43,W-43])for(const y of [43,H-43]){ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.strokeRect(-5,-5,10,10);ctx.restore();}
    // Monochrome version of the application's living-eye icon, printed
    // directly alongside the Arabic brand name (closed left / open right).
    const brand='الساحر';
    ctx.font='bold 43px "Noto Naskh Arabic","Geeza Pro",Arial,serif';
    const textWidth=ctx.measureText(brand).width, iconWidth=106, brandGap=18;
    const brandX=(W-textWidth-iconWidth-brandGap)/2;
    ctx.fillStyle='#121212';ctx.textAlign='left';ctx.direction='rtl';
    ctx.fillText(brand,brandX,82);
    ctx.direction='ltr';
    drawBlackEyes(brandX+textWidth+brandGap,44,iconWidth);
    ctx.textAlign='center';
    ctx.font='bold 26px Georgia, serif';ctx.fillStyle='#41291e';
    let name=Array.from(title).slice(0,90).join('');
    while(name.length>1&&ctx.measureText(name).width>W-120)name=Array.from(name).slice(0,-1).join('');
    ctx.fillText(name+(name!==title?'…':''),W/2,121);
    ctx.font='15px system-ui, sans-serif';ctx.fillStyle='#704c36';ctx.fillText(date,W/2,147);
    ornament(W/2,169);
    // Subtle central crease separates the two vertical columns.
    const fold=ctx.createLinearGradient(COLUMN-20,0,COLUMN+20,0);
    fold.addColorStop(0,'#75472c00');fold.addColorStop(.48,'#75472c29');
    fold.addColorStop(.52,'#fff3d84c');fold.addColorStop(1,'#fff3d800');
    ctx.fillStyle=fold;ctx.fillRect(COLUMN-20,184,40,H-266);
    ctx.strokeStyle='#a17b51';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(COLUMN,185);ctx.lineTo(COLUMN,H-82);ctx.stroke();
    function drawColumn(lines,offset){
      ctx.textAlign='left';let y=206;
      for(const line of lines){
        if(line.kind==='label'){
          ctx.font=labelFont;ctx.fillStyle=line.user?'#70502e':'#8c2631';
          ctx.fillText(line.text,offset+LEFT,y,RIGHT-LEFT-(line.seal>=0?40:0));
          if(line.seal>=0)drawSeal(line.seal,offset+RIGHT-32,y-24);
        }
        else if(line.kind==='line'){ctx.font=line.user?bodyFont:replyFont;ctx.fillStyle='#38261c';ctx.fillText(line.text,offset+LEFT,y);}
        y+=STEP;
      }
    }
    drawColumn(leftPage,0);
    drawColumn(rightPage,COLUMN);
    ornament(W/2,H-68);ctx.textAlign='center';ctx.font='15px Georgia, serif';ctx.fillStyle='#75472c';ctx.fillText('الساحر  •  '+(index+1)+' / '+pages.length,W/2,H-45);
    pageLabel.textContent=(index+1)+' / '+pages.length;
    prev.disabled=index===0;next.disabled=index===pages.length-1;
    panel.querySelector('.parchment-paper').scrollTop=0;
    const filename='Kadim-Parsomen-'+(index+1)+'-of-'+pages.length+'.png';
    pngName=filename;
    const ready=blob=>{
      if(job!==revision||panel.hidden)return;
      if(blob){pngBlob=blob;href=URL.createObjectURL(blob);}
      else{try{href=canvas.toDataURL('image/png');}catch(_){pageLabel.textContent+=' • Görsel hazırlanamadı';return;}}
      download.disabled=false;download.setAttribute('aria-disabled','false');
    };
    if(sealState==='loading' && [leftPage,rightPage].some(col=>col.some(line=>line.seal>=0)))return;
    if(canvas.toBlob)canvas.toBlob(ready,'image/png');else ready(null);
  }
  function close() {
    if(panel.hidden)return;
    ++revision;release();pages=[];panel.hidden=true;sheet.inert=false;sheet.removeAttribute('aria-hidden');
    if(opener?.isConnected)opener.focus({preventScroll:true});
    opener=null;
  }
  function open(record) {
    if(!record?.messages?.length)throw Error('Dışa aktarılacak mesaj yok.');
    if(!panel.hidden)close();
    title=String(record.name||'Sohbet').replace(/\s+/g,' ').trim()||'Sohbet';
    const stamp=new Date(record.date||Date.now());
    date=Number.isNaN(stamp.getTime())?'':stamp.toLocaleDateString('tr-TR');
    const job=++revision;release();pages=[];index=0;opener=document.activeElement;
    sheet.inert=true;sheet.setAttribute('aria-hidden','true');panel.hidden=false;
    pageLabel.textContent='Yazı hazırlanıyor…';prev.disabled=true;next.disabled=true;
    $('closeParchment').focus({preventScroll:true});
    // Do not measure or generate the PNG before the actual reply font is ready.
    const finish=()=>{if(job!==revision||panel.hidden)return;pages=paginate(record.messages);prepareSeals();render();};
    loadReplyFont().then(finish,finish);
  }
  $('closeParchment').addEventListener('click',close);
  panel.addEventListener('click',event=>{if(event.target===panel)close();});
  prev.addEventListener('click',()=>{if(index>0){index--;render();}});
  next.addEventListener('click',()=>{if(index<pages.length-1){index++;render();}});
  function showSaveStatus(message){saveStatus.textContent=message;saveStatus.hidden=false;}
  function fileFallback(){
    const a=document.createElement('a');a.href=href;a.download=pngName;
    document.body.appendChild(a);a.click();a.remove();
    showSaveStatus('Bu cihaz galeriye doğrudan aktarmayı desteklemiyor. PNG dosya olarak kaydedilebilir.');
  }
  download.addEventListener('click',()=>{
    if(download.disabled||!href||sharing)return;
    const job=revision;
    if(pngBlob&&typeof File==='function'&&typeof navigator.share==='function'){
      const file=new File([pngBlob],pngName,{type:'image/png'});
      const data={files:[file]};
      let supported=true;
      try{if(typeof navigator.canShare==='function')supported=navigator.canShare(data);}catch(_){supported=false;}
      if(supported){
        sharing=true;
        showSaveStatus('Paylaşım menüsünde “Görseli Kaydet” seçeneğini kullan.');
        // Call synchronously from the click, before the browser's user activation expires.
        try {
          Promise.resolve(navigator.share(data)).then(()=>{
            if(job===revision&&!panel.hidden)showSaveStatus('Paylaşım işlemi tamamlandı. Galeriye kaydettiysen Fotoğraflar’da bulabilirsin.');
          }).catch(error=>{
            if(job===revision&&!panel.hidden)showSaveStatus(error?.name==='AbortError'?'Kaydetme iptal edildi.':'Galeriye aktarılamadı. Tekrar dene.');
          }).finally(()=>{sharing=false;});
        }catch(_){sharing=false;showSaveStatus('Galeriye aktarılamadı. Tekrar dene.');}
        return;
      }
    }
    fileFallback();
  });
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();close();}});
  window.MysticParchment={open,close};
})();
