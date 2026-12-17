/* Local chat snapshots: bounded storage, explicit rename and delete. */
(() => {
  'use strict';
  const KEY='ata_sahir_archives_v1',MAX=30,MAX_BYTES=1500000;
  const read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&Array.isArray(x.messages)):[]}catch(_){return[]}};
  const write=items=>{const json=JSON.stringify(items);if(json.length>MAX_BYTES)throw Error('Arşiv alanı dolu. Önce eski bir kaydı sil.');localStorage.setItem(KEY,json);};
  const title=s=>String(s||'').trim().slice(0,80);
  const snapshot=messages=>messages.map(m=>({text:String(m.text??''),isUser:!!m.isUser,timeStr:String(m.timeStr??''),...(typeof m.hasSeal==='boolean'?{hasSeal:!m.isUser&&m.hasSeal}:{})}));
  window.MysticArchive={
    list:()=>read().sort((a,b)=>(Number(!!b.pinned)-Number(!!a.pinned))||
      (a.pinned&&b.pinned?(Number(b.pinnedAt)||0)-(Number(a.pinnedAt)||0):0)||
      (Number(b.date)||0)-(Number(a.date)||0)),
    save(name,messages,autoTitle=false){
      const items=read();if(!messages.length)throw Error('Kaydedilecek mesaj yok.');
      if(items.length>=MAX)throw Error('En fazla 30 sohbet saklanabilir.');
      const row={id:typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2),name:title(name)||'Sohbet '+(items.length+1),date:Date.now(),messages:snapshot(messages),autoTitle:!!autoTitle,pinned:false,pinnedAt:0};
      items.unshift(row);write(items);return row;
    },
    update(id,messages){const items=read(),r=items.find(x=>x.id===id);if(!r)return false;r.messages=snapshot(messages);if(r.autoTitle===true)r.name=title(window.MysticMind?.title(messages))||r.name;r.date=Date.now();items.splice(items.indexOf(r),1);items.unshift(r);write(items);return true;},
    rename(id,name){const items=read(),r=items.find(x=>x.id===id);if(!r||!title(name))return false;r.name=title(name);r.autoTitle=false;write(items);return true;},
    togglePin(id){const items=read(),r=items.find(x=>x.id===id);if(!r)return null;r.pinned=!r.pinned;r.pinnedAt=r.pinned?Date.now():0;write(items);return r.pinned;},
    remove(id){write(read().filter(x=>x.id!==id));},
    get(id){return read().find(x=>x.id===id)||null;}
  };
})();
