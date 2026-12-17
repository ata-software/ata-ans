/* Calligraphic reveal for new replies. Text stays selectable and the same
   size afterwards; short Latin words can reveal by grapheme, joined scripts
   are never split. No running frame loop or filter animation. */
(() => {
  'use strict';
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('tr',{granularity:'grapheme'}):null;
  const graphemes=s=>segmenter?Array.from(segmenter.segment(s),x=>x.segment):Array.from(s);
  const enabled=()=>!document.hidden&&!media.matches&&!document.body.classList.contains('reduced-motion')&&!document.body.classList.contains('ans-security-blocked');
  window.MysticInk={
    reveal(bubble){
      if(!bubble||!enabled()||bubble.classList.contains('ink-arrival'))return;
      const text=bubble.textContent;if(!text?.trim())return;
      const simple=()=>{
        bubble.classList.add('ink-arrival','ink-single');
        setTimeout(()=>bubble.classList.remove('ink-arrival','ink-single'),650);
      };
      if(text.length>1400){simple();return;}
      const tokens=text.split(/(\s+)/u).filter(Boolean),segments=[];
      // Keep connected calligraphic glyphs together, including Latin ligatures.
      const perLetter=false;
      for(const token of tokens){
        if(/^\s+$/u.test(token)){segments.push({text:token,space:true});continue;}
        // Preserve Arabic, Hebrew, Indic and other joined script clusters.
        const parts=perLetter&&!/[\u0590-\u08ff\u0900-\u0dff]/u.test(token)?graphemes(token):[token];
        segments.push({parts});
      }
      const count=segments.reduce((n,s)=>n+(s.parts?.length||0),0);
      if(!count||count>72){simple();return;}
      const delay=Math.min(35,Math.max(9,Math.round(640/count)));
      const frag=document.createDocumentFragment();let clock=0;
      for(const s of segments){
        if(s.space){frag.appendChild(document.createTextNode(s.text));continue;}
        const word=document.createElement('span');word.className='ink-word';
        for(const part of s.parts){
          const glyph=document.createElement('span');glyph.className='ink-glyph';
          glyph.style.setProperty('--ink-delay',clock+'ms');glyph.textContent=part;
          clock+=delay;word.appendChild(glyph);
        }
        frag.appendChild(word);
      }
      bubble.textContent='';bubble.appendChild(frag);bubble.classList.add('ink-arrival');
      setTimeout(()=>{bubble.textContent=text;bubble.classList.remove('ink-arrival');},clock+360);
    }
  };
})();
