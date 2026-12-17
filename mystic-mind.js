/* Lightweight, entirely local Turkish question classifier and varied prefaces.
   No model download, API, network, or access to the secret answer. */
(() => {
  'use strict';
  const KEY = 'ata_mystic_mind_rotation_v1';
  const banks = {
    sensitive:[
      'Bu konu ciddi; aceleci bir yargıya varmayalım.',
      'Böyle bir konuda kesin konuşmak doğru olmaz.',
      'Bu soruya dikkatle yaklaşmak gerekiyor.',
      'Bir tahmin, gerçek bir kanıtın yerini tutmaz.'
    ],
    name:[
      'Bir isim arıyorsun. Sorunun odağı belli.',
      'Bu kez cevabın anahtarı bir isim.',
      'İsimler bazen anlatılmak isteneni açığa çıkarır.',
      'Sorunun işaret ettiği isme odaklanalım.'
    ],
    identity:[
      'Sorunun merkezinde bir kişi var.',
      'Bu kez kimden söz edildiğini anlamaya çalışalım.',
      'Cevap bir kişinin kimliğine bağlı.',
      'Kim olduğunu merak ettiğin kişiye odaklanalım.'
    ],
    place:[
      'Bu kez sorunun odağı bir yer.',
      'Bir konum aradığını anlıyorum.',
      'Sorunun yöneldiği yere bakalım.',
      'Bu soruda yer bilgisi öne çıkıyor.'
    ],
    time:[
      'Bu soruda zaman öne çıkıyor.',
      'Ne zaman sorusunun cevabına odaklanalım.',
      'Bu kez bir anı ya da tarihi merak ediyorsun.',
      'Sorunun anahtarı zamanla ilgili.'
    ],
    quantity:[
      'Bu defa bir sayı arıyorsun.',
      'Sorunun yanıtı bir miktarla ilgili.',
      'Rakamlar bu sorunun merkezinde.',
      'Bu kez cevabın ölçüsü önemli.'
    ],
    color:[
      'Bir renk arıyorsun; bu kez ayrıntıya odaklanalım.',
      'Bu sorunun merkezinde bir renk var.',
      'Renkler arasındaki fark burada önemli.',
      'Sorunun istediği renk bilgisini ele alalım.'
    ],
    relationship:[
      'Bu sorunun duygusal bir yönü var.',
      'İlişkilerde niyetler kadar davranışlar da önemlidir.',
      'Bu kez kalbine yakın bir konuyu soruyorsun.',
      'Bir ilişkinin her yönünü tek söze sığdırmak zor.'
    ],
    dream:[
      'Rüyalar farklı biçimlerde yorumlanabilir.',
      'Bu rüyaya sembolik bir açıdan bakalım.',
      'Rüyadaki ayrıntılar sorunun merkezinde.',
      'Rüyalar bazen zihnimizdeki düşünceleri yansıtır.'
    ],
    future:[
      'Gelecek kesin olarak bilinemez; olasılıklar vardır.',
      'Bu soru henüz yaşanmamış bir durumla ilgili.',
      'Sonucu kesinleştirmek için acele etmeyelim.',
      'Geleceğin neler getireceği henüz belli değil.'
    ],
    reason:[
      'Bu kez bir neden arıyorsun.',
      'Sorunun ardındaki sebebe odaklanalım.',
      'Bir olayın birden fazla nedeni olabilir.',
      'Bu soruda asıl mesele neden olduğu.'
    ],
    manner:[
      'Bu kez bir yol veya yöntem soruyorsun.',
      'Nasıl gerçekleştiğini anlamak önemli.',
      'Soruyu adım adım düşünelim.',
      'Bu soruda olayın nasıl olduğu öne çıkıyor.'
    ],
    yesno:[
      'Bu soru iki olasılığa açık.',
      'Evet ya da hayır; bu kez sorunun biçimi açık.',
      'Bu sorunun kısa bir cevabı olabilir.',
      'Bir sonuca varmadan önce sorunun kendisine bakalım.'
    ],
    general:[
      'Sorunu dikkatle ele alıyorum.',
      'Bu kez sorunun ayrıntılarına bakalım.',
      'Bir cevap üzerinde duralım.',
      'Sorunun odağına dönelim.',
      'Cevaba geçmeden önce soruyu düşünelim.',
      'Bakalım bu soruya ne söylenebilir.'
    ]
  };
  const rules = [
    ['sensitive', /\b(?:intihar|oldur\w*|olum|hastalik|kanser|ilac|tedavi|hamile\w*|deprem|yatirim|borc|mahkeme)\b/],
    ['name', /\b(?:adi\w*|ismi\w*|adim|isim|soyadi\w*)\b/],
    ['place', /\b(?:nere\w*|hangi sehir|hangi il|hangi ulke|konum|adres)\b/],
    ['time', /\b(?:ne zaman|hangi gun|hangi ay|hangi yil|saat kac|kacinda|tarih\w*)\b/],
    ['quantity', /\b(?:kac|kactir|kaci|kacinc\w*|ne kadar|yasim|yasinda)\b/],
    ['color', /\b(?:renk\w*|rengi\w*|ne renk)\b/],
    ['dream', /\b(?:ruya\w*|kabus\w*)\b/],
    ['identity', /\b(?:kim|kimdir|kimin|kime|kimden|hangi kisi)\b/],
    ['relationship', /\b(?:sev\w*|ask\w*|sevgili\w*|evlen\w*|iliski\w*|ayril\w*|hoslan\w*)\b/],
    ['reason', /\b(?:neden|nicin|niye|sebep\w*|sebebi)\b/],
    ['manner', /\b(?:nasil|ne sekilde|hangi yolla)\b/],
    ['future', /\b(?:gelecek\w*|yarin|ileride|sonra|olacak\w*|gerceklesecek\w*)\b/],
    ['yesno', /\b(?:mi|mu|miyim|misin|midir|mudur|miyiz|miydi|muydu|mular|miyor|miymis)\b/]
  ];
  const normalize=s=>String(s??'').slice(0,4000).toLocaleLowerCase('tr-TR')
      .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i')
      .replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
  let saved=Object.create(null);
  try {
    const obj=JSON.parse(localStorage.getItem(KEY)||'{}');
    if(obj&&typeof obj==='object') for(const k of Object.keys(banks)){
      if(Number.isSafeInteger(obj[k])&&obj[k]>=0) saved[k]=obj[k]%banks[k].length;
    }
  } catch(_) {}
  function classify(question){
    const text=normalize(question);
    return rules.find(([,pattern])=>pattern.test(text))?.[0]||'general';
  }
  // Extractive Turkish title engine. Only the first three messages are
  // considered; one or two messages intentionally use the first alone.
  const titleTopics=[
    ['Rüyalar ve Semboller',/\b(?:ruya\w*|kabus\w*|uykuda|ruyamda)\b/],
    ['İlişkiler ve Duygular',/\b(?:sevgili\w*|sevgi\w*|ask\w*|evlen\w*|iliski\w*|ayril\w*|hoslan\w*|seviyor\w*)\b/],
    ['Aile ve Yakınlar',/\b(?:annem\w*|babam\w*|kardes\w*|aile\w*|kuzen\w*|ablam\w*)\b/],
    ['Okul ve Eğitim',/\b(?:okul\w*|sinav\w*|universite\w*|ders\w*|ogretmen\w*)\b/],
    ['İş ve Kariyer',/\b(?:kariyer\w*|meslek\w*|is yeri|maas\w*|calis\w*|mulakat\w*)\b/],
    ['Sağlık ve İyilik',/\b(?:hastalik\w*|saglik\w*|doktor\w*|tedavi\w*|ilac\w*)\b/],
    ['Yer ve Konum',/\b(?:nere\w*|sehir\w*|konum\w*|adres\w*|ulke\w*)\b/],
    ['Gelecek ve Zaman',/\b(?:gelecek\w*|yarin|ne zaman|tarih\w*|saat\w*|olacak\w*)\b/],
    ['İsim ve Kimlik',/\b(?:adi\w*|ismi\w*|kim\w*|isim\w*|soyadi\w*)\b/],
    ['Renkler ve Tercihler',/\b(?:renk\w*|rengi\w*|tercih\w*)\b/],
    ['Sayılar ve Miktarlar',/\b(?:kac\w*|miktar\w*|ne kadar|yasim\w*)\b/]
  ];
  const boilerplate=/^(?:merhaba|selam|hey|hey buyucu|nasilsin|iyi misin|naber|soru|cevap|evet|hayir|ne|kim|neden|nasil|nerede|ne zaman|bunu bil|biliyor musun|bu ne|bu kim|bu nedir|ben kimim|ben neredeyim|benim adim ne|bu ne demek|sana bir soru soracagim)$/;
  const leading=/^(?:(?:ey|hey|büyücü|sence|acaba|lütfen|söyle bana|bana söyle|bana|benim|peki|şimdi)\s+)+/iu;
  const tail=/\s+(?:nedir|kimdir|ne|kim|mı|mi|mu|mü|mıdır|midir|mudur|müdür|nerede|kaçtır)$/iu;
  function cleanTitle(value){
    return String(value??'').replaceAll('ATA ANS','الساحر').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').replace(/^[\s“"'‘’?!.,:;-]+|[\s“"'‘’?!.,:;-]+$/g,'').trim();
  }
  function fitTitle(text,max=52){
    const words=cleanTitle(text).split(' ');let out='';
    for(const word of words){
      if(!word)continue;
      if((out+' '+word).trim().length>max){if(!out)out=Array.from(word).slice(0,max-1).join('')+'…';break;}
      out+=(out?' ':'')+word;
    }
    if(!out)return 'Yeni bölüm';
    return out.charAt(0).toLocaleUpperCase('tr-TR')+out.slice(1);
  }
  function makeTitle(messages){
    if(!Array.isArray(messages)||!messages.length)return 'Yeni bölüm';
    const sample=messages.length>=3?messages.slice(0,3):messages.slice(0,1);
    const q=cleanTitle(sample[0]?.text), qNorm=normalize(q);
    const combined=sample.map(m=>normalize(m?.text));
    const ranked=titleTopics.map(([label,re],i)=>({label,score:combined.reduce((sum,t,j)=>sum+(re.test(t)?[5,1,3][j]:0),0),i}))
      .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i);
    const topic=ranked[0]?.label;
    let phrase=q.replace(leading,'').replace(tail,'').trim();
    const pNorm=normalize(phrase);
    const isGeneric=!pNorm||boilerplate.test(pNorm)||boilerplate.test(qNorm);
    if(/^(?:merhaba|selam|nasilsin|naber)$/.test(qNorm))return 'Selamlaşma';
    // Keep a meaningful question's own subject; the other two messages
    // disambiguate short or vague questions rather than introducing filler.
    if(!isGeneric&&pNorm.split(' ').length>=2){
      const clause=phrase.split(/[;.!?]/)[0].trim();
      if(clause.length<=52)return fitTitle(clause);
      if(topic)return fitTitle(topic+' · '+clause.split(' ').slice(0,3).join(' '));
      return fitTitle(clause);
    }
    if(sample.length===3){
      const reply=cleanTitle(sample[2]?.text);
      const rn=normalize(reply);
      if(rn&&!boilerplate.test(rn)&&reply.length<=36&&!/^sorun|^cevap|^bir cevap/.test(rn)){
        return fitTitle(topic?topic+' · '+reply:reply);
      }
    }
    if(topic)return topic;
    if(phrase&&!isGeneric)return fitTitle(phrase);
    return qNorm?'Genel sohbet':'Yeni bölüm';
  }
  window.MysticMind=Object.freeze({
    classify,
    title:makeTitle,
    preface(question){
      const category=classify(question), list=banks[category];
      const index=saved[category]||0;
      saved[category]=(index+1)%list.length;
      try {localStorage.setItem(KEY,JSON.stringify(saved));}catch(_){}
      return list[index];
    }
  });
})();
