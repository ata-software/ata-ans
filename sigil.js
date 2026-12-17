/* Preserve the original artwork and make its white paper transparent in the
   UI. This is independent of the wallpaper renderer and its hidden SVG. */
(() => {
  const nodes=[...document.querySelectorAll('.nav-avatar .avatar-img,.welcome-icon .avatar-img,.info-logo-badge .avatar-img')];
  if(!nodes.length) return;
  const img=new Image();
  img.onload=()=>{
    try {
      const c=document.createElement('canvas');
      c.width=img.naturalWidth;c.height=img.naturalHeight;
      const g=c.getContext('2d',{willReadFrequently:true});
      g.drawImage(img,0,0);
      const data=g.getImageData(0,0,c.width,c.height),p=data.data;
      for(let i=0;i<p.length;i+=4){
        const ink=255-Math.round(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2]);
        p[i]=p[i+1]=p[i+2]=0;
        p[i+3]=ink<4?0:Math.round(p[i+3]*ink/255);
      }
      g.putImageData(data,0,0);
      const uri=c.toDataURL('image/png');
      const decoded=new Image();
      decoded.onload=()=>nodes.forEach(n=>{n.src=uri;n.classList.add('sigil-alpha-ready');});
      decoded.src=uri;
    }catch(_){/* retain the existing themed CSS cutout if canvas is unavailable */}
  };
  img.src='buyu.webp';
})();
