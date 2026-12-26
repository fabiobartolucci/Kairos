/* Kairos — Giorno Zero (prototipo): pannello chiave, pre-elaborazione con Gemini, rito 3.1–3.2 */
(function(){
'use strict';
var K=window.K; if(!K) return;
var $=function(s){return document.querySelector(s)};
var APP=document.querySelector('.app');

/* ================= stile ================= */
var css=document.createElement('style');
css.textContent=[
'.gzp{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(6,10,16,.7);opacity:0;visibility:hidden;transition:opacity .25s ease,visibility 0s .25s}',
'.gzp.open{opacity:1;visibility:visible;transition:opacity .25s ease}',
'.gzp .panel{width:100%;max-width:340px;max-height:92vh;overflow:auto;background:#17263a;border:1px solid rgba(227,233,239,.14);border-radius:18px;padding:20px;color:#E3E9EF;font-size:14px}',
'.gzp label{display:block;font-size:12px;color:rgba(227,233,239,.55);margin:14px 0 6px}',
'.gzp label:first-child{margin-top:0}',
'.gzp input,.gzp select{width:100%;box-sizing:border-box;padding:12px;font:inherit;font-size:14px;color:#E3E9EF;background:#0f1b2a;border:1px solid rgba(227,233,239,.18);border-radius:10px}',
'.gzp button{display:block;width:100%;margin-top:12px;padding:13px;font:inherit;font-size:15px;color:#E3E9EF;border:1px solid rgba(227,233,239,.28);border-radius:12px;background:transparent}',
'.gzp button:active{background:rgba(227,233,239,.06)}',
'.gzp .st{white-space:pre-line;font-size:12px;line-height:1.5;color:rgba(227,233,239,.6);margin-top:8px;word-break:break-word}',
'.gzp .sep{height:1px;background:rgba(227,233,239,.12);margin:18px 0 6px}',
'#rito{position:absolute;inset:0;z-index:40;opacity:0;visibility:hidden;overflow:hidden;background:#142130;transition:opacity 1.2s ease,visibility 0s 1.2s}',
'#rito.on{opacity:1;visibility:visible;transition:opacity 1.2s ease}',
'#rito .rb{position:absolute;width:150px;height:150px;will-change:transform,opacity}',
'#rito .rb img,.bolla img{position:absolute;left:0;top:0;width:100%;height:100%;display:block;will-change:transform}',
'.bolla{position:relative}','img.bb{filter:brightness(.7)}','img.hl{filter:brightness(.92)}','.bolla img.on,.bolla img.off{transition:opacity 1.1s ease}','.bolla img.on{opacity:0}','.bolla.on img.on{opacity:1}','.bolla.on img.off{opacity:0}',
'#rito .rev{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}',
'#rito .rev img{width:100%;max-width:430px;display:block;opacity:0;filter:brightness(0) contrast(1.25);transition:opacity 3s cubic-bezier(.3,.1,.2,1),filter 3s cubic-bezier(.3,.1,.2,1)}',
'#rito .rev.go img{opacity:1;filter:none}',
'#rito .rev p{margin:26px 0 0;padding:0 30px;max-width:380px;text-align:center;font-size:19px;line-height:1.5;font-weight:300;color:#E3E9EF;opacity:0;transition:opacity 3s ease}',
'#rito .rev.go p{opacity:1}',
'#rito .rbtn{position:absolute;left:50%;bottom:calc(var(--safe-b,0px) + 46px);transform:translateX(-50%);padding:12px 26px;font:inherit;font-size:14px;color:#E3E9EF;border:1px solid rgba(227,233,239,.3);border-radius:26px;background:rgba(20,33,48,.7);opacity:0;visibility:hidden;transition:opacity .5s ease,visibility 0s .5s}',
'#rito .rbtn.on{opacity:1;visibility:visible;transition:opacity .5s ease}'
].join('\n');
document.head.appendChild(css);

/* ================= stato Gemini ================= */
var API='https://generativelanguage.googleapis.com/v1beta/';
var G={key:'',model:'',lista:[]};
try{G.key=localStorage.getItem('kairos_gkey')||'';G.model=localStorage.getItem('kairos_gmodel')||'';G.lista=JSON.parse(localStorage.getItem('kairos_glista')||'[]')}catch(e){}
function salvaG(){try{localStorage.setItem('kairos_gkey',G.key);localStorage.setItem('kairos_gmodel',G.model);localStorage.setItem('kairos_glista',JSON.stringify(G.lista))}catch(e){}}
var scartati={};

function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
function gfetch(path,opt,ms){
  var c=new AbortController(), t=setTimeout(function(){c.abort()},ms||90000);
  opt=opt||{}; opt.signal=c.signal;
  opt.headers=Object.assign({'x-goog-api-key':G.key},opt.headers||{});
  return fetch(API+path,opt).then(function(r){
    return r.json().catch(function(){return {}}).then(function(j){
      clearTimeout(t);
      if(!r.ok){var e=new Error((j.error&&j.error.message)||('HTTP '+r.status)); e.status=r.status; throw e;}
      return j;
    });
  },function(e){clearTimeout(t);throw e});
}
function estraiJSON(j){
  var p=(((j.candidates||[])[0]||{}).content||{}).parts||[];
  var txt=p.map(function(x){return x.text||''}).join('').trim();
  if(!txt) throw new Error('risposta vuota'+(j.promptFeedback&&j.promptFeedback.blockReason?(' ('+j.promptFeedback.blockReason+')'):''));
  txt=txt.replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
  var a=txt.indexOf('{'), b=txt.lastIndexOf('}'); if(a>=0&&b>a) txt=txt.slice(a,b+1);
  return JSON.parse(txt);
}
/* chiamata generateContent con tentativi (429, 5xx, timeout, JSON non valido) */
async function genera(parts,tent){
  var ultimo;
  var i=-1, max=tent||4, c429=0;
  while(++i<max){
    var usato=G.model;
    try{
      var j=await gfetch('models/'+usato.replace(/^models\//,'')+':generateContent',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({contents:[{role:'user',parts:parts}],generationConfig:{responseMimeType:'application/json',temperature:0.9}})
      },120000);
      return estraiJSON(j);
    }catch(e){
      ultimo=e;
      if((e.status===429 && /limit:\s*0\b|per day|PerDay/i.test(e.message||'')) || e.status===404 || e.status===503 || /high demand|overloaded/i.test(e.message||'') || /no longer available|not found|not supported|deprecated/i.test(e.message||'')){
        /* quota gratuita nulla o esaurita per questo modello: passa al successivo */
        scartati[usato]=1;
        var alt=G.lista.filter(function(n){return !scartati[n]})[0];
        if(!alt) throw e;
        G.model=alt; salvaG(); riempiModelli(G.lista); i--; continue;
      }
      if(e.status===429){
        c429++;
        if(c429>=2){
          scartati[usato]=1; var alt2=G.lista.filter(function(n){return !scartati[n]})[0];
          if(alt2){ G.model=alt2; salvaG(); riempiModelli(G.lista); c429=0; i--; continue; }
        }
        var m=/retry in ([\d.]+)\s*s/i.exec(e.message||''); var att=m?Math.ceil(parseFloat(m[1]))+2:20;
        if(c429>4) throw e;
        await sleep(Math.min(att,40)*1000); i--; continue;
      }
      if(e.status && e.status>=400 && e.status<500 && e.status!==408) throw e;
      await sleep((e.status===503?6000:1500)*(i+1));
    }
  }
  throw ultimo||new Error('errore sconosciuto');
}

/* ================= utilità immagini e audio ================= */
function blobImg(blob){return new Promise(function(res,rej){var im=new Image();im.onload=function(){res(im)};im.onerror=function(){rej(new Error('immagine non leggibile'))};im.src=URL.createObjectURL(blob)})}
async function jpegB64(blob,maxSide){
  var im=await blobImg(blob), k=Math.min(1,maxSide/Math.max(im.naturalWidth,im.naturalHeight));
  var c=document.createElement('canvas'); c.width=Math.round(im.naturalWidth*k); c.height=Math.round(im.naturalHeight*k);
  c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',0.85).split(',')[1];
}
function blobB64(blob){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result).split(',')[1])};r.onerror=rej;r.readAsDataURL(blob)})}
async function wav16k(blob){
  var AC=window.AudioContext||window.webkitAudioContext, ac=new AC();
  var buf=await blob.arrayBuffer(), dec;
  try{ dec=await ac.decodeAudioData(buf.slice(0)); } finally { try{ac.close()}catch(e){} }
  var len=Math.max(1,Math.ceil(dec.duration*16000)), oc=new OfflineAudioContext(1,len,16000);
  var s=oc.createBufferSource(); s.buffer=dec; s.connect(oc.destination); s.start();
  var d=(await oc.startRendering()).getChannelData(0);
  var dv=new DataView(new ArrayBuffer(44+d.length*2)), o=0;
  function w4(t){for(var i=0;i<4;i++)dv.setUint8(o++,t.charCodeAt(i))}
  w4('RIFF');dv.setUint32(o,36+d.length*2,true);o+=4;w4('WAVE');w4('fmt ');dv.setUint32(o,16,true);o+=4;
  dv.setUint16(o,1,true);o+=2;dv.setUint16(o,1,true);o+=2;dv.setUint32(o,16000,true);o+=4;dv.setUint32(o,32000,true);o+=4;
  dv.setUint16(o,2,true);o+=2;dv.setUint16(o,16,true);o+=2;w4('data');dv.setUint32(o,d.length*2,true);o+=4;
  for(var i=0;i<d.length;i++){var v=Math.max(-1,Math.min(1,d[i]));dv.setInt16(o,v<0?v*0x8000:v*0x7fff,true);o+=2}
  return new Blob([dv],{type:'audio/wav'});
}

/* ================= Compito 1: localizzazione dell'oggetto-ancora ================= */
var P_LOC='Sei un modulo di localizzazione di un\'app. Le prime immagini mostrano un oggetto (l\'oggetto-ancora) da angolazioni diverse. '+
 'L\'ultima immagine è la foto di un ambiente. Se l\'oggetto compare nella foto dell\'ambiente, restituisci SOLO un JSON con questi campi: '+
 '{"trovato":true,"label":"nome breve dell\'oggetto","box_2d":[ymin,xmin,ymax,xmax],"mask":"data:image/png;base64,..."} '+
 'dove box_2d è il riquadro dell\'oggetto sull\'ULTIMA immagine con coordinate normalizzate da 0 a 1000, e mask è la maschera di segmentazione '+
 'dell\'oggetto come PNG in scala di grigi con la stessa dimensione del riquadro (chiaro = dentro l\'oggetto). Se non sei in grado di produrre la maschera '+
 'ometti il campo mask ma restituisci comunque box_2d. Se l\'oggetto non è presente restituisci {"trovato":false}. Nessun testo fuori dal JSON. '+
 'Non inventare: segnala solo un oggetto davvero visibile, e che sia lo stesso delle foto di riferimento.';

async function localizza(foto){
  var og=['o0','o1','o2'].filter(function(k){return foto[k]}), am=['a0','a1','a2'].filter(function(k){return foto[k]});
  for(var ai=0;ai<am.length;ai++){
    var parts=[{text:P_LOC}];
    for(var i=0;i<og.length;i++){
      parts.push({text:'Riferimento oggetto-ancora '+(i+1)+':'},{inline_data:{mime_type:'image/jpeg',data:await jpegB64(foto[og[i]].blob,768)}});
    }
    parts.push({text:'Foto dell\'ambiente in cui cercare l\'oggetto (ULTIMA immagine):'},{inline_data:{mime_type:'image/jpeg',data:await jpegB64(foto[am[ai]].blob,1024)}});
    var r;
    try{ r=await genera(parts,3); }catch(e){ if(ai===am.length-1) throw e; continue; }
    if(r && r.trovato!==false && r.box_2d && r.box_2d.length===4) return {slot:am[ai],r:r};
  }
  return null;
}

/* ================= Compito 2: analisi degli audio + Frase Potente ================= */
var P_FRASE=function(obiettivo,nota){return 'Sei il Motore IA di Kairos (app di benessere basata sui principi di Neville Goddard e sulla riprogrammazione mentale). '+
 'OBIETTIVO dell\'utente: «'+obiettivo+'». Negli audio allegati l\'utente racconta ostacoli, paure e ansie. '+
 'COMPITO A: dagli audio estrai SOLO ciò che l\'utente dice esplicitamente (ostacoli, paure, ansie e il registro con cui ne parla). Nessuna diagnosi, nessuna deduzione. '+
 'COMPITO B: genera UNA sola Frase Potente. Regole: afferma l\'obiettivo come già realizzato e presente (mai al futuro); non nominare il problema, la sostanza o il blocco; '+
 'punta a un sentire concreto (una sensazione corporea o una scena vissuta con calma), non a un\'etichetta astratta; per i blocchi emotivi afferma un\'azione serena e non un tratto di personalità; '+
 'adatta il registro alla natura dell\'obiettivo (dipendenza: libertà e leggerezza; fisico: sensazione corporea; emotivo: scena vissuta con calma); tono da Guida, prima persona. È un mantra che la persona ripeterà mentalmente più volte: brevissima, ritmica, facile da ricordare; punta a 4-7 parole e non superare MAI le 12 parole; una sola frase. '+
 'DIVIETI: nessun verbo al futuro; nessuna negazione (mai più, non, niente, nessuno, senza); nessun nome di sostanze o patologie; nessuna frase da manuale di auto-aiuto. '+
 (nota?('ATTENZIONE: la frase precedente non rispettava le regole ('+nota+'). Scrivine una diversa. '):'')+
 'Rispondi SOLO con JSON: {"analisi":{"ostacoli":[],"paure":[],"ansie":[]},"frase":"..."}.'};

var RE_FUT=/\b(sar[òoa]|sarai|saremo|sarete|saranno|avr[òa]|avrai|avremo|avrete|avranno|far[òa]|farai|faremo|farete|faranno|vivr[òa]|vivrai|potr[òa]|potrai|andr[òa]|andrai|vedr[òa]|vedrai|verr[òa]|verrai|star[òa]|starai|\w{3,}er[òa]|\w{3,}erai|\w{3,}eremo|\w{3,}erete|\w{3,}eranno|\w{3,}ir[òa]|\w{3,}irai|\w{3,}iremo|\w{3,}iranno)\b/i;
var RE_NEG=/\b(non|mai|niente|nulla|nessun\w*|senza)\b/i;
var RE_BAN=/(alcol|droga|stupefacent|fum[oa]|sigarett|cocain|eroin|cannabis|depress|ansia|ansios|panico|ossessi|dipendenz|disturbo|malattia|patolog)/i;
var MAX_PAROLE=12;
var SIGILLO=['È fatta. Sei già qui.','Il traguardo è già dietro di te.','Il passaggio è completato. Sei già la persona che hai scelto.','Il ciclo è chiuso. Lo hai già ottenuto.','Il sigillo è impresso. La tua nuova realtà è in atto.','L\'opera è conclusa. Vivi nel risultato.'].map(function(s){return norm(s)});
function norm(s){return s.toLowerCase().replace(/["'`.,;:!?()\[\]]/g,'').replace(/\s+/g,' ').trim()}
function controlloFrase(f){
  if(!f||typeof f!=='string') return 'vuota';
  f=f.trim(); var n=f.split(/\s+/).length;
  if(n>MAX_PAROLE||f.length>110) return 'troppo lunga ('+n+' parole, massimo '+MAX_PAROLE+')';
  if(SIGILLO.indexOf(norm(f))>=0) return 'identica a una Formula di Sigillo';
  if(RE_NEG.test(f)) return 'contiene una negazione';
  if(RE_FUT.test(f)) return 'contiene un verbo al futuro';
  if(RE_BAN.test(f)) return 'contiene una parola vietata';
  return '';
}
async function generaFrase(obiettivo,audios){
  var audioParts=[], tot=0, saltati=0;
  for(var i=audios.length-1;i>=0;i--){
    var w;
    try{ w=await wav16k(audios[i].blob); }catch(e){ w=audios[i].blob; }
    var b=await blobB64(w);
    if(tot+b.length>18e6){saltati++;continue}
    tot+=b.length; audioParts.unshift({inline_data:{mime_type:w.type||'audio/wav',data:b}});
  }
  var nota='',ultimoErr='';
  for(var t=0;t<4;t++){
    var r=await genera([{text:P_FRASE(obiettivo,nota)}].concat(audioParts),3);
    var f=r&&r.frase, c=controlloFrase(f);
    if(!c) return {frase:f.trim(),analisi:r.analisi||null,audio_saltati:saltati};
    nota=c+': «'+f+'»'; ultimoErr=c;
  }
  throw new Error('nessuna frase conforme ('+ultimoErr+')');
}

/* ================= Rendering dell'Immagine POV (app-side) ================= */
function canvas(w,h){var c=document.createElement('canvas');c.width=w;c.height=h;return c}
function pad(src,w,h,p,filtro){ /* copia con bordo esteso, per sfocare senza bordi trasparenti */
  var c=canvas(w,h),g=c.getContext('2d'); if(filtro) g.filter=filtro; g.drawImage(src,-p,-p,w+2*p,h+2*p); return c;
}
function maskDaRisposta(r,W,H){
  var b=r.box_2d.map(Number); if(b.some(function(x){return !isFinite(x)})) return Promise.resolve(null);
  var y0=Math.max(0,b[0])/1000*H, x0=Math.max(0,b[1])/1000*W, y1=Math.min(1000,b[2])/1000*H, x1=Math.min(1000,b[3])/1000*W;
  var bw=x1-x0, bh=y1-y0;
  if(bw<0.02*W||bh<0.02*H||bw*bh>0.8*W*H) return Promise.resolve(null);       /* box non plausibile */
  var mc=canvas(W,H), g=mc.getContext('2d'), info={cx:(x0+x1)/2,cy:(y0+y1)/2,bw:bw,bh:bh,tipo:'riquadro'};
  function ellisse(){ g.clearRect(0,0,W,H); g.fillStyle='#fff'; g.beginPath(); g.ellipse(info.cx,info.cy,bw/2,bh/2,0,0,Math.PI*2); g.fill(); info.tipo='riquadro'; return {mc:mc,info:info}; }
  if(!r.mask) return Promise.resolve(ellisse());
  var src=/^data:/.test(r.mask)?r.mask:'data:image/png;base64,'+r.mask;
  return new Promise(function(res){
    var im=new Image();
    im.onerror=function(){res(ellisse())};
    im.onload=function(){
      try{
        var w=Math.max(1,Math.round(bw)), h=Math.max(1,Math.round(bh)), t=canvas(w,h), tg=t.getContext('2d');
        tg.drawImage(im,0,0,w,h); var d=tg.getImageData(0,0,w,h), n=0, px=w*h;
        for(var i=0;i<px;i++){ var v=d.data[i*4], a=Math.max(0,Math.min(255,(v-100)*255/55)); d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=255; d.data[i*4+3]=a; if(a>128)n++; }
        var cov=n/px; if(cov<0.08||cov>0.97){res(ellisse());return}
        tg.putImageData(d,0,0); g.drawImage(t,x0,y0); info.tipo='maschera'; res({mc:mc,info:info});
      }catch(e){res(ellisse())}
    };
    im.src=src;
  });
}
async function renderPOV(blob,loc){
  var im=await blobImg(blob), W=1600, H=Math.round(W*im.naturalHeight/im.naturalWidth);
  var src=canvas(W,H); src.getContext('2d').drawImage(im,0,0,W,H);
  var m=null; if(loc) m=await maskDaRisposta(loc,W,H);
  var cy=m?m.info.cy:H/2, OH=Math.min(H,900), y0=Math.max(0,Math.min(H-OH,cy-OH/2));
  var base=canvas(W,OH), bg=base.getContext('2d'); bg.drawImage(src,0,-y0);
  if(!m) return {canvas:base,esito:'foto non toccata'};
  var mk=canvas(W,OH); mk.getContext('2d').drawImage(m.mc,0,-y0);
  var cx=m.info.cx, ocy=m.info.cy-y0, R0=0.6*Math.max(m.info.bw,m.info.bh), D=Math.hypot(W,OH);
  var out=canvas(W,OH), g=out.getContext('2d'); g.drawImage(base,0,0);
  /* 1) fuoco selettivo: sfumatura progressiva con la distanza dall'oggetto */
  [[3,0.0,0.45],[8,0.15,0.6],[16,0.3,0.85],[28,0.45,1.0]].forEach(function(l){
    var bl=pad(base,W,OH,l[0]*3,'blur('+l[0]+'px)'), gr=bl.getContext('2d');
    gr.globalCompositeOperation='destination-in';
    var rg=gr.createRadialGradient(cx,ocy,R0,cx,ocy,R0+l[2]*D);
    rg.addColorStop(0,'rgba(0,0,0,0)'); rg.addColorStop(l[1]/l[2]>0.999?0.99:Math.min(0.99,l[1]),'rgba(0,0,0,0)'); rg.addColorStop(1,'rgba(0,0,0,1)');
    gr.fillStyle=rg; gr.fillRect(0,0,W,OH); g.drawImage(bl,0,0);
  });
  var nitido=canvas(W,OH), ng=nitido.getContext('2d'); ng.drawImage(base,0,0);
  ng.globalCompositeOperation='destination-in'; ng.filter='blur(4px)'; ng.drawImage(mk,0,0);
  g.drawImage(nitido,0,0);
  /* 2) luce: grading caldo adattivo, parte dall'oggetto e cresce verso i bordi + bagliore */
  var rx=Math.max(0,cx-m.info.bw*0.75), ry=Math.max(0,ocy-m.info.bh*0.75), rw=Math.min(W-rx,m.info.bw*1.5), rh=Math.min(OH-ry,m.info.bh*1.5);
  var sm=canvas(16,16), sg=sm.getContext('2d'); sg.drawImage(base,rx,ry,Math.max(1,rw),Math.max(1,rh),0,0,16,16);
  var sd=sg.getImageData(0,0,16,16).data, mr=0,mb=0; for(var i=0;i<sd.length;i+=4){mr+=sd[i];mb+=sd[i+2]}
  var caldo=(mr+1)/(mb+1), s=caldo>=1.3?0.25:(caldo<=0.95?1:1-(caldo-0.95)/0.35*0.75);
  g.save(); g.globalCompositeOperation='soft-light';
  var tg=g.createRadialGradient(cx,ocy,R0*0.5,cx,ocy,D*0.6);
  tg.addColorStop(0,'rgba(255,176,90,'+(0.12+0.18*s).toFixed(3)+')'); tg.addColorStop(1,'rgba(255,150,60,'+(0.30+0.32*s).toFixed(3)+')');
  g.fillStyle=tg; g.fillRect(0,0,W,OH); g.restore();
  g.save(); g.globalCompositeOperation='screen'; g.fillStyle='rgba(255,190,110,'+(0.05*s).toFixed(3)+')'; g.fillRect(0,0,W,OH); g.restore();
  var bp=canvas(W,OH); var bpg=bp.getContext('2d'); bpg.filter='brightness(0.85) contrast(2.2)'; bpg.drawImage(out,0,0);
  [[6,0.16],[18,0.16],[48,0.16]].forEach(function(b){ var c=pad(bp,W,OH,b[0]*3,'blur('+b[0]+'px)'); g.save(); g.globalCompositeOperation='screen'; g.globalAlpha=b[1]*1.5; g.drawImage(c,0,0); g.restore(); });
  /* 3) vignettatura, più forte ai lati, penombra morbida */
  g.save(); g.translate(W/2,OH/2); g.scale(1.45,1);
  var vg=g.createRadialGradient(0,0,OH*0.35,0,0,OH*1.05);
  vg.addColorStop(0,'rgba(10,14,20,0)'); vg.addColorStop(1,'rgba(10,14,20,0.58)');
  g.fillStyle=vg; g.fillRect(-W,-OH,2*W,2*OH); g.restore();
  return {canvas:out,esito:m.info.tipo,caldo:+caldo.toFixed(2)};
}
function canvasBlob(c){return new Promise(function(res){c.toBlob(function(b){res(b)},'image/jpeg',0.92)})}

/* ================= pre-elaborazione ================= */
var prep={sig:'',stato:'inattiva',err:'',run:0,img:null,frase:'',nota:''};
var FALLBACK_FRASE='Frase non disponibile.';
function setStato(s,n){prep.stato=s; prep.nota=String(n||'').slice(0,160); aggiornaPannello();}
function firma(){
  var f=K.foto(), k=Object.keys(f).sort().map(function(x){return x+':'+f[x].blob.size}).join(',');
  return [K.obiettivo(),k,K.nAudio(),G.model].join('|');
}
function aggiorna(tutto){
  if(!tutto){ prep.run++; prep.sig=''; prep.stato='inattiva'; prep.img=null; prep.frase=''; aggiornaPannello(); return; }
  if(!G.key||!G.model){ setStato('senza chiave','Inserisci chiave e modello nel pannello (10 secondi sulla home).'); return; }
  var s=firma(); if(s===prep.sig && prep.stato!=='errore') return;
  prep.sig=s; var id=++prep.run; setStato('in corso','');
  eseguiPrep(id);
}
async function eseguiPrep(id){
  var t0=Date.now();
  try{
    var foto=K.foto(), audios=await K.audios();
    var fr=await generaFrase(K.obiettivo(),audios);
    var loc=await localizza(foto).then(function(x){return {ok:x}},function(e){return {err:e}});
    if(id!==prep.run) return;
    var blob=(foto.a0||foto[Object.keys(foto).filter(function(k){return k[0]==='a'})[0]]).blob, nota='';
    var envBlob=blob, l=null;
    if(loc.ok){ envBlob=foto[loc.ok.slot].blob; l=loc.ok.r; } else nota=loc.err?('localizzazione fallita: '+loc.err.message):'oggetto non trovato';
    var r=await renderPOV(envBlob,l);
    if(id!==prep.run) return;
    prep.img=await canvasBlob(r.canvas); prep.frase=fr.frase;
    setStato('pronta','immagine: '+r.esito+(nota?(' ('+nota+')'):'')+(fr.audio_saltati?(' · audio saltati per limite: '+fr.audio_saltati):'')+' · '+Math.round((Date.now()-t0)/1000)+' s');
  }catch(e){
    if(id!==prep.run) return;
    setStato('errore',e.message||String(e));
  }
}

/* ================= pannello (10 secondi sulla home) ================= */
var pan=document.createElement('div'); pan.className='gzp'; pan.id='gzp';
pan.innerHTML='<div class="panel">'+
 '<label>Chiave Gemini</label><input id="gk" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Incolla qui la chiave">'+
 '<button id="gv">Verifica chiave</button><div class="st" id="gst"></div>'+
 '<label>Modello</label><select id="gm"></select>'+
 '<div class="st" id="gps"></div>'+
 '<div class="sep"></div>'+
 '<button id="gr">Rigenera esperienza</button>'+
 '</div>';
APP.appendChild(pan);
var gk=$('#gk'), gm=$('#gm'), gst=$('#gst'), gps=$('#gps');
pan.addEventListener('click',function(e){ if(e.target===pan) pan.classList.remove('open'); });
gk.value=G.key;
function riempiModelli(lista){
  gm.innerHTML=''; lista.forEach(function(n){var o=document.createElement('option');o.value=n;o.textContent=n.replace(/^models\//,'');gm.appendChild(o)});
  if(G.model && lista.indexOf(G.model)<0 && G.model){var o=document.createElement('option');o.value=G.model;o.textContent=G.model.replace(/^models\//,'');gm.appendChild(o)}
  if(G.model) gm.value=G.model;
}
riempiModelli(G.lista.length?G.lista:(G.model?[G.model]:[]));
gk.addEventListener('input',function(){G.key=gk.value.trim();salvaG()});
gm.addEventListener('change',function(){G.model=gm.value;scartati={};salvaG();aggiornaPannello()});
function punteggio(n){
  /* il piano gratuito di norma non include i Pro: prima i Flash più recenti, poi i Lite, infine i Pro */
  var s=n.replace(/^models\//,''), m=s.match(/gemini-(\d+(?:\.\d+)?)/), v=m?parseFloat(m[1]):0;
  var base=/pro/.test(s)?0:(/lite/.test(s)?100:(/flash/.test(s)?300:200)), prev=/preview|exp/.test(s)?-0.5:0;
  return base+v*10+prev;
}
$('#gv').addEventListener('click',async function(){
  G.key=gk.value.trim(); salvaG();
  if(!G.key){gst.textContent='Incolla prima la chiave.';return}
  gst.textContent='Verifica in corso…';
  try{
    var tutti=[], tok='';
    for(var p=0;p<6;p++){
      var j=await gfetch('models?pageSize=200'+(tok?('&pageToken='+encodeURIComponent(tok)):''),{},30000);
      tutti=tutti.concat(j.models||[]); tok=j.nextPageToken||''; if(!tok) break;
    }
    var ok=tutti.filter(function(m){
      var n=m.name||''; return /gemini/i.test(n) && (m.supportedGenerationMethods||[]).indexOf('generateContent')>=0 &&
        !/image|tts|live|embedding|audio|robotics|computer-use|transcribe|translate|imagen|veo|customtools|deep-research/i.test(n);
    }).map(function(m){return m.name});
    if(!ok.length){gst.textContent='Chiave valida, ma nessun modello utilizzabile trovato.';return}
    ok.sort(function(a,b){return punteggio(b)-punteggio(a)});
    G.lista=ok; scartati={}; G.model=ok[0]; salvaG(); riempiModelli(ok);
    /* prova reale: il primo modello della lista che risponde davvero diventa quello in uso */
    var scelto='';
    for(var q=0;q<Math.min(ok.length,8);q++){
      gst.textContent='Chiave valida. Provo il modello '+ok[q].replace(/^models\//,'')+'…';
      try{
        await gfetch('models/'+ok[q].replace(/^models\//,'')+':generateContent',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({contents:[{role:'user',parts:[{text:'Rispondi solo: ok'}]}],generationConfig:{maxOutputTokens:64}})},25000);
        scelto=ok[q]; break;
      }catch(e){ scartati[ok[q]]=1; }
    }
    if(scelto){ G.model=scelto; salvaG(); riempiModelli(ok); }
    gst.textContent='Chiave valida. '+ok.length+' modelli trovati. '+(scelto?('In uso: '+scelto.replace(/^models\//,'')+' (provato).'):'Nessuno dei primi 8 ha risposto: scegline uno a mano dal menu.');
    aggiornaPannello();
    if(K.pronto()) aggiorna(true);
  }catch(e){ gst.textContent='Errore: '+(e.message||e)+(e.status?(' (HTTP '+e.status+')'):''); }
});
$('#gr').addEventListener('click',function(){ pan.classList.remove('open'); K.reset(); });
function aggiornaPannello(){
  var t='Pre-elaborazione: '+prep.stato+(prep.nota?(' — '+prep.nota):'')+(prep.stato==='errore'?(' — '+prep.err):'');
  if(prep.stato==='errore') t='Pre-elaborazione: errore — '+prep.nota;
  gps.textContent=t+(rlog.length?('\nUltimo rito: '+rlog.join(' · ')):'');
}
function pannello(){ aggiornaPannello(); pan.classList.add('open'); }

/* ================= file audio e segnaposto ================= */
var CLIPS={accoglienza:5,clip01:3,clip02:3,clip07:4.5,clip08:3.5,clip13:3,clip14:3.5,file2:12,file3a:9,file3b:14,file4:26};
var NOTE=[261.63,293.66,329.63,392.00,440.00,523.25];
function segnaposto(ctx,nome){
  var d=CLIPS[nome]||4, sr=ctx.sampleRate, b=ctx.createBuffer(1,Math.round(d*sr),sr), x=b.getChannelData(0);
  var idx=Object.keys(CLIPS).indexOf(nome), t=1.0, n=0;
  while(t<d-1.0-0.05){
    var f=NOTE[(idx*2+n*2+(n%3))%NOTE.length], len=Math.min(0.55,d-1.0-t);
    for(var i=0;i<len*sr;i++){
      var tt=i/sr, env=Math.min(1,tt/0.05)*Math.min(1,(len-tt)/0.2);
      x[Math.round(t*sr)+i]=0.10*env*(Math.sin(2*Math.PI*f*tt)+0.3*Math.sin(2*Math.PI*f*2*tt));
    }
    t+=0.6; n++;
  }
  return b;
}
async function cercaAudio(ctx,nome){
  var exts=['mp3','m4a','wav','ogg'];
  for(var i=0;i<exts.length;i++){
    try{
      var r=await fetch('audio/'+nome+'.'+exts[i]+'?v='+Date.now(),{cache:'no-store'});
      if(!r.ok) continue;
      var ct=(r.headers.get('content-type')||'');
      if(/text\/html/i.test(ct)) continue;
      var ab=await r.arrayBuffer();
      return await ctx.decodeAudioData(ab);
    }catch(e){}
  }
  return null;
}

/* la bolla è fatta di tre livelli: corpo senza riflessi + riflesso in alto a sinistra + striscia in basso a destra */
function mkLayers(parent,rito){
  var im=parent.querySelector('img'), L={};
  if(rito){ im.src='bolla-on-base.png'; im.className='bb'; }
  else { im.src='bolla-base.png'; im.className='off'; }
  var set=rito?[['lu1','bolla-on-luce1.png','hl'],['lu2','bolla-on-luce2.png','hl']]:[['lu1','bolla-luce1.png','off'],['lu2','bolla-luce2.png','off'],['ob','bolla-on-base.png','on bb'],['o1','bolla-on-luce1.png','on hl'],['o2','bolla-on-luce2.png','on hl']];
  set.forEach(function(p){ var d=document.createElement('img'); d.src=p[1]; d.alt=''; if(p[2]) d.className=p[2]; parent.appendChild(d); L[p[0]]=d; });
  return L;
}
/* i riflessi si avvicinano al bordo quando la bolla si espande (ph 0..1) */
function riflessi(L,ph){
  var a='scale('+(1+0.15*ph).toFixed(4)+')', b='scale('+(1+0.085*ph).toFixed(4)+')';
  L.lu1.style.transform=a; L.lu2.style.transform=b;
  if(L.o1){ L.o1.style.transform=a; L.o2.style.transform=b; }
}
/* ================= bolla del menu: accesa = luci e ombre vive ================= */
var BM=$('#bolla'), LM=mkLayers(BM);
(function menuLoop(){
  requestAnimationFrame(menuLoop);
  if(!BM.classList.contains('on')){ BM.style.transform=''; riflessi(LM,0); return; }
  var t=performance.now()/1000, mp=0.012*Math.sin(t*1.6)+0.006*Math.sin(t*3.1);
  BM.style.transform='scale('+(1+mp).toFixed(4)+')';
  riflessi(LM,0.5+0.5*Math.sin(t*1.6));
})();

/* ================= il rito (3.1 – 3.2) ================= */
var rito=document.createElement('div'); rito.id='rito';
rito.innerHTML='<div class="rb" id="rb"></div><div class="rev" id="rrev"><img id="rimg" alt=""><p id="rfr"></p></div>'+
 '<button class="rbtn" id="rstop">Interrompi</button><button class="rbtn" id="rfine">Fine prova</button>';
APP.appendChild(rito);
var attivo=false, S=null, rlog=[];
function LOG(m){ rlog.push(m); if(rlog.length>8) rlog.shift(); aggiornaPannello(); }
function mix(a,b,t){return Math.round(a+(b-a)*t)}
function ease(p){var s=p*p*(3-2*p);return 0.5*p+0.5*s}

async function avvia(){
  if(attivo) return; attivo=true;
  try{ var de=document.documentElement; if(de.requestFullscreen && !document.fullscreenElement){ await Promise.race([de.requestFullscreen({navigationUI:'hide'}).then(function(){return sleep(350)}),sleep(900)]); } }catch(e){}
  var AC=window.AudioContext||window.webkitAudioContext, ctx=new AC(); try{ctx.resume()}catch(e){}
  /* la bolla del rito parte dove sta quella del menu */
  var src=$('#bolla'), rc=src.getBoundingClientRect(), ar=APP.getBoundingClientRect();
  var rb=$('#rb'); rb.innerHTML=''; var im=src.querySelector('img').cloneNode(); rb.appendChild(im);
  var L=mkLayers(rb,true);
  var size=rc.width; rb.style.width=rb.style.height=size+'px';
  rb.style.left=(rc.left-ar.left)+'px'; rb.style.top=(rc.top-ar.top)+'px';
  $('#rrev').classList.remove('go'); $('#rimg').removeAttribute('src'); $('#rfr').textContent='';
  $('#rstop').classList.remove('on'); $('#rfine').classList.remove('on');
  rito.style.background='#142130'; rb.style.opacity='1'; rb.style.transform='scale(1)';
  rito.classList.add('on');
  var wl=null; try{ if(navigator.wakeLock) wl=await navigator.wakeLock.request('screen'); }catch(e){}
  /* se la pre-elaborazione non è partita, parte adesso */
  if(!prep.stato||prep.stato==='inattiva'||prep.stato==='errore'||prep.stato==='senza chiave'){ prep.sig=''; aggiorna(true); }
  /* audio: file veri se ci sono, altrimenti segnaposto */
  var nomi=['accoglienza','clip01','clip02','clip07','clip08','clip13','clip14'], bufs={}, veri=[];
  await Promise.all(nomi.map(function(n){
    return Promise.race([cercaAudio(ctx,n),sleep(3500).then(function(){return null})]).then(function(b){ if(b){bufs[n]=b;veri.push(n)} else bufs[n]=segnaposto(ctx,n); });
  }));
  var prog=[['accoglienza',2],['clip01',12],['clip02',17.5],['clip07',45],['clip08',50.5],['clip13',78],['clip14',83.5]];
  var T0=ctx.currentTime+0.4, srcs=[];
  prog.forEach(function(p){ var s=ctx.createBufferSource(); s.buffer=bufs[p[0]]; var gn=ctx.createGain(); gn.gain.value=0.9; s.connect(gn); gn.connect(ctx.destination); s.start(T0+p[1]); srcs.push(s); });
  rlog=[]; LOG('rito avviato, audio veri: '+(veri.length||'nessuno')+', preparazione '+prep.stato);
  S={ctx:ctx,T0:T0,srcs:srcs,wl:wl,raf:0,riv:false,pronto:false,veri:veri};
  var stopT=0;
  rito.onclick=function(){ if(!S) return; var b=$('#rstop'); if(S.riv && !b.classList.contains('on') ) {} b.classList.add('on'); clearTimeout(stopT); stopT=setTimeout(function(){b.classList.remove('on')},3000); };
  $('#rstop').onclick=function(e){e.stopPropagation(); fine();};
  $('#rfine').onclick=function(e){e.stopPropagation(); fine();};
  (function ciclo(){
    if(!S) return; S.raf=requestAnimationFrame(ciclo);
    var t=ctx.currentTime-T0;
    /* sfondo: dal Blu Guado al nero in 12 s */
    var k=Math.max(0,Math.min(1,t/12)); var bgc='rgb('+mix(20,0,k)+','+mix(33,0,k)+','+mix(48,0,k)+')'; rito.style.background=bgc;
    if(bgc!==S.lastbg){ S.lastbg=bgc; var tc=document.querySelector('meta[name=theme-color]'); if(tc) tc.setAttribute('content','#'+[mix(20,0,k),mix(33,0,k),mix(48,0,k)].map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')); document.documentElement.style.background=bgc; document.body.style.background=bgc; }
    /* respiro: 7 cicli da 11 s (5,5 inspira + 5,5 espira) a partire dal secondo 12 */
    var sc=1, op=1, ph=0, MAX=1.38;
    if(t>=12 && t<89){ var c=(t-12)%11; ph=c<5.5?c/5.5:1-(c-5.5)/5.5; sc=1+(MAX-1)*ease(ph); }
    else if(t>=89){ op=Math.max(0,1-(t-89)/3); }
    /* micro-pulsazione sempre presente (attesa, estremi del respiro, chiusura) */
    var mp=0.006*Math.sin(t*2.1)+0.004*Math.sin(t*3.7+1);
    /* leggera deformazione gelatinosa */
    var wx=0.012*Math.sin(t*0.9)+0.006*Math.sin(t*2.3), wy=-wx*0.8+0.005*Math.sin(t*1.7+0.5);
    rb.style.transform='scale('+(sc*(1+mp)).toFixed(4)+')'; rb.style.opacity=op.toFixed(3);
    riflessi(L,ease(ph));
    /* rivelazione: dal secondo 93, appena frase e immagine sono pronte */
    if(t>=93 && !S.riv){
      if(prep.stato==='pronta'||t>=93+45||(prep.stato==='errore'&&t>=93+8)){ rivela(prep.stato==='pronta'); }
    }
  })();
}
async function rivela(ok){
  S.riv=true; LOG('rivelazione avviata a t='+(S.ctx.currentTime-S.T0).toFixed(1)+' s, esito '+(ok?'ok':'ripiego'));
  var url, frase;
  if(ok){ url=URL.createObjectURL(prep.img); frase=prep.frase; }
  else{
    var foto=K.foto(), ks=Object.keys(foto).filter(function(k){return k[0]==='a'});
    try{ var r=await renderPOV(foto[ks[0]].blob,null); url=URL.createObjectURL(await canvasBlob(r.canvas)); }catch(e){ url=''; }
    frase=FALLBACK_FRASE;
  }
  var im=$('#rimg'), fatto=false;
  function vai(m){ if(fatto) return; fatto=true; LOG('immagine: '+m); void $('#rrev').offsetWidth; $('#rrev').classList.add('go'); setTimeout(function(){ $('#rfine').classList.add('on'); },7000); }
  im.onload=function(){vai('caricata '+im.naturalWidth+'x'+im.naturalHeight)}; im.onerror=function(){vai('NON caricata')};
  setTimeout(function(){vai('timeout')},2500);
  $('#rfr').textContent=frase; im.src=url;
}
function fine(){
  if(!S) return;
  cancelAnimationFrame(S.raf);
  S.srcs.forEach(function(s){try{s.stop()}catch(e){}});
  try{S.ctx.close()}catch(e){}
  try{S.wl&&S.wl.release()}catch(e){}
  S=null; attivo=false;
  try{ if(document.fullscreenElement) document.exitFullscreen().catch(function(){}); }catch(e){}
  var tc=document.querySelector('meta[name=theme-color]'); if(tc) tc.setAttribute('content','#142130'); document.documentElement.style.background=''; document.body.style.background='';
  rito.classList.remove('on'); $('#rrev').classList.remove('go'); $('#rstop').classList.remove('on'); $('#rfine').classList.remove('on');
}

window.GZ={dbg:function(){return JSON.stringify({S:!!S,t:S&&+(S.ctx.currentTime-S.T0).toFixed(1),riv:S&&S.riv,st:prep.stato,cs:S&&S.ctx.state,log:rlog})},aggiorna:aggiorna,avvia:avvia,pannello:pannello,chiave:function(){return !!G.key}};
})();
