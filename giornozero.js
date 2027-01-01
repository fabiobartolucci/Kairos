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
/* ---- Metodo POV definitivo (versione 16) ----
   ambra (curve + luci) -> sfocatura variabile centrata sull'oggetto (estesa ai bordi) -> bloom ambrato -> velo ambra -> vignettatura leggera.
   Tarato su foto larga 1138 px: tutti i raggi in pixel si scalano con W/1138. */
var POV_LUT=[[0,2,4,5,7,9,10,12,14,16,18,19,21,23,24,26,28,30,32,33,35,37,38,40,42,44,46,47,49,51,52,54,56,57,58,60,61,62,64,65,66,67,68,70,71,72,74,75,76,77,78,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,98,99,100,101,102,103,104,105,106,106,107,108,108,109,110,110,111,112,112,113,114,114,115,116,116,117,118,119,120,120,121,122,122,123,124,125,126,127,128,129,130,130,131,132,132,133,134,135,136,136,137,138,138,139,140,141,142,142,143,144,144,145,146,147,148,148,149,150,151,152,153,154,154,155,156,157,158,159,160,161,162,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,176,177,178,179,180,181,182,183,184,184,185,185,186,186,186,186,186,187,187,188,188,188,189,189,190,190,190,190,190,191,191,192,192,192,193,193,194,194,194,194,195,196,196,198,201,203,205,208,210,212,215,217,220,222,224,227,229,230,230,231,232,232,233,234,235,235,236,237,237,238,239,240,240,241,242,242,243,244,244,245,246,246,247,248,249,249,250,251,251,252],[0,2,3,4,6,8,9,10,12,14,15,16,18,20,21,22,24,26,27,28,30,32,33,34,36,37,38,40,41,42,44,46,47,48,50,52,53,54,55,56,57,58,60,61,62,63,64,65,66,67,68,69,70,71,72,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,88,89,90,91,92,92,93,94,94,94,95,96,96,96,97,98,98,99,100,100,101,102,102,103,104,104,105,106,106,107,108,109,110,110,111,112,112,112,113,113,114,114,114,114,114,115,115,116,116,117,118,118,119,120,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,138,139,140,140,141,142,142,143,144,144,144,145,146,146,146,147,148,148,148,148,149,149,150,150,150,151,151,152,152,152,152,152,153,153,154,154,154,155,155,156,156,156,156,156,157,157,157,158,158,158,158,158,159,159,159,160,160,160,160,160,161,161,161,162,162,162,162,162,163,163,165,167,169,171,173,175,177,179,181,183,185,187,189,191,193,195,196,196,197,198,198,199,200,201,201,202,203,203,204,205,206,206,207,208,208,209,210,210,211,212,212,213,214],[0,1,2,4,5,6,8,10,11,12,14,15,16,17,18,20,21,22,24,26,27,28,30,31,32,33,34,36,37,38,40,42,43,44,46,47,48,49,50,52,53,54,54,54,55,55,55,55,55,55,56,56,56,56,56,56,56,57,58,59,60,62,63,64,66,68,70,71,73,75,76,78,80,80,81,82,82,82,82,83,83,83,84,84,84,84,84,85,85,86,86,86,87,88,88,89,90,91,92,92,93,94,94,94,95,95,96,96,96,96,96,97,97,97,98,98,98,98,98,99,99,99,100,100,100,100,100,101,101,102,103,104,105,106,107,108,109,110,110,111,112,113,114,114,115,115,116,116,116,116,116,117,117,117,118,118,118,118,118,119,119,119,120,120,120,120,120,120,120,120,120,121,121,121,122,122,122,122,122,122,122,122,122,123,123,123,124,124,124,124,124,125,125,125,126,126,126,126,127,128,128,128,129,130,130,130,131,132,132,132,132,133,133,134,134,134,135,136,136,136,137,138,138,138,139,140,141,142,143,144,145,147,148,149,150,151,152,153,154,154,155,156,156,157,158,159,159,160,161,161,162,163,164,164,165,166]];
function padM(src,w,h,p){ /* copia con bordo specchiato (niente bordi trasparenti quando si sfoca) */
  var c=canvas(w+2*p,h+2*p), g=c.getContext('2d');
  for(var i=-1;i<=1;i++) for(var j=-1;j<=1;j++){
    g.save(); g.translate(p+i*w+(i?w:0),p+j*h+(j?h:0)); g.scale(i?-1:1,j?-1:1); g.drawImage(src,0,0); g.restore();
  }
  return c;
}
function sfocaDati(src,w,h,sigma){ /* pixel RGBA dell'immagine sfocata (gaussiana, sigma in px) */
  var p=Math.ceil(sigma*3), pc=padM(src,w,h,p), c=canvas(w+2*p,h+2*p), g=c.getContext('2d');
  g.filter='blur('+sigma+'px)'; g.drawImage(pc,0,0); return g.getImageData(p,p,w,h).data;
}
function dalDati(arr,w,h){ var c=canvas(w,h), g=c.getContext('2d'), im=g.createImageData(w,h); im.data.set(arr); g.putImageData(im,0,0); return c; }
function pov16(base,W,H,xo,yo){
  var N=W*H, k=W/1138, bd=base.getContext('2d').getImageData(0,0,W,H).data, i, c;
  /* 1) ambratura: curva ridotta (55%) + curva piena sulle luci (maschera dalla luminosità sfocata) */
  var gr=new Uint8ClampedArray(N*4);
  for(i=0;i<N;i++){ var v=Math.round(0.299*bd[4*i]+0.587*bd[4*i+1]+0.114*bd[4*i+2]); gr[4*i]=gr[4*i+1]=gr[4*i+2]=v; gr[4*i+3]=255; }
  var lb=sfocaDati(dalDati(gr,W,H),W,H,20*k), am=new Uint8ClampedArray(N*4);
  for(i=0;i<N;i++){
    var m=(lb[4*i]-165)/60; m=m<0?0:(m>1?1:m); m=m*m*(3-2*m);
    for(c=0;c<3;c++){ var x=bd[4*i+c], f=POV_LUT[c][x], o=(x+(f-x)*0.55)*(1-m)+f*m; if(c===2) o*=1-0.07*m; else if(c===1) o*=1-0.02*m; am[4*i+c]=o; }
    am[4*i+3]=255;
  }
  var ac=dalDati(am,W,H);
  /* 2) sfocatura variabile: 19 px a 0,6 larghezze dall'oggetto, poi cresce fino a 40 px a 1,1 larghezze */
  var Rv=[0,2,4,6,9,12,16,20,26,32,40], nL=Rv.length, idx=new Uint8Array(N), wt=new Float32Array(N), y, xx;
  for(y=0;y<H;y++) for(xx=0;xx<W;xx++){
    var dx=(xx+0.5)/W-xo, dy=((y+0.5)/H-yo)*H/W, d=Math.sqrt(dx*dx+dy*dy);
    var t1=d/0.6; t1=t1<0?0:(t1>1?1:t1); var t2=(d-0.6)/0.5; t2=t2<0?0:(t2>1?1:t2);
    var r=19*Math.pow(t1,1.25)+21*t2, j=0; while(j<nL-2 && Rv[j+1]<=r) j++;
    var w=(r-Rv[j])/(Rv[j+1]-Rv[j]); w=w<0?0:(w>1?1:w); i=y*W+xx; idx[i]=j; wt[i]=w;
  }
  var acc=new Float32Array(N*3), usato=new Uint8Array(nL+1);
  for(i=0;i<N;i++){ usato[idx[i]]=1; usato[idx[i]+1]=1; }
  for(var L=0;L<nL;L++){
    if(!usato[L]) continue;
    var ld=L===0?am:sfocaDati(ac,W,H,Rv[L]*k);
    for(i=0;i<N;i++){
      var q=idx[i]===L?1-wt[i]:(idx[i]+1===L?wt[i]:0); if(q===0) continue;
      acc[3*i]+=q*ld[4*i]; acc[3*i+1]+=q*ld[4*i+1]; acc[3*i+2]+=q*ld[4*i+2];
    }
  }
  /* 3) bloom ambrato: luci sopra 190, sfocate 30 px, aggiunte in screen (1; 0,7; 0,4) */
  var bp=new Uint8ClampedArray(N*4);
  for(i=0;i<N;i++){ var lm=(acc[3*i]+acc[3*i+1]+acc[3*i+2])/3, s=(lm-190)/65; s=s<0?0:(s>1?1:s); bp[4*i]=acc[3*i]*s; bp[4*i+1]=acc[3*i+1]*s; bp[4*i+2]=acc[3*i+2]*s; bp[4*i+3]=255; }
  var G=sfocaDati(dalDati(bp,W,H),W,H,30*k);
  /* 5) vignettatura leggera (35% di 0,86), centrata sull'oggetto */
  var A0=0.86*0.35, U0=0.07033158771546552, PW=2.1454640922606045, AV=0.14476953980306437;
  function lato(dv,ue,A){ var g=Math.pow(ue/0.5,0.35), den=ue-U0; if(Math.abs(den)<1e-9) den=1e-9; var t=(dv-U0)/den; t=t<0?0:(t>1?1:t); return Math.min(0.95,A*g)*Math.pow(t,PW); }
  var ax=new Float32Array(W), ay=new Float32Array(H);
  for(xx=0;xx<W;xx++){ var u=(xx+0.5)/W; ax[xx]=u<xo?lato(xo-u,xo,A0):lato(u-xo,1-xo,A0); }
  for(y=0;y<H;y++){ var vv=(y+0.5)/H; ay[y]=vv<yo?lato((yo-vv)*H/W,yo*H/W,AV):lato((vv-yo)*H/W,(1-yo)*H/W,AV); }
  var out=new Uint8ClampedArray(N*4);
  for(y=0;y<H;y++) for(xx=0;xx<W;xx++){
    i=y*W+xx; var al=1-(1-ax[xx])*(1-ay[y]), ch=[10,14,20], tint=[1,0.7,0.4], vel=[255,170,80];
    for(c=0;c<3;c++){
      var gl=Math.min(255,2.2*G[4*i+c])*tint[c], p=255-(255-acc[3*i+c])*(255-gl)/255;   /* bloom */
      p=255-(255-p)*(255-0.19*vel[c])/255;                                              /* velo */
      p=p*(1-al)+ch[c]*al; out[4*i+c]=Math.floor(p<0?0:(p>255?255:p));                  /* vignettatura */
    }
    out[4*i+3]=255;
  }
  return dalDati(out,W,H);
}
async function renderPOV(blob,loc){
  var im=await blobImg(blob), W=1600, H=Math.round(W*im.naturalHeight/im.naturalWidth);
  var src=canvas(W,H); src.getContext('2d').drawImage(im,0,0,W,H);
  var m=null; if(loc) m=await maskDaRisposta(loc,W,H);
  var cy=m?m.info.cy:H/2, OH=Math.min(H,900), y0=Math.max(0,Math.min(H-OH,cy-OH/2));
  var base=canvas(W,OH), bg=base.getContext('2d'); bg.drawImage(src,0,-y0);
  if(!m) return {canvas:base,esito:'foto non toccata'};
  var mk=canvas(W,OH); mk.getContext('2d').drawImage(m.mc,0,-y0);
  var cx=m.info.cx, ocy=m.info.cy-y0;
  var out=pov16(base,W,OH,cx/W,ocy/OH);
  return {canvas:out,esito:m.info.tipo,obj:{W:W,H:OH,cx:cx,cy:ocy,bw:m.info.bw,bh:m.info.bh,mask:mk}};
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
function cKey(){ var f=K.foto(), k=Object.keys(f).sort().map(function(x){return x+':'+f[x].blob.size}).join(','); return [K.obiettivo(),k,K.nAudio()].join('|'); }
function idb(){ return new Promise(function(res,rej){ var r=indexedDB.open('kairos_gz',1); r.onupgradeneeded=function(){ r.result.createObjectStore('prep'); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
function idbGet(k){ return idb().then(function(d){ return new Promise(function(res){ var q=d.transaction('prep').objectStore('prep').get(k); q.onsuccess=function(){res(q.result||null)}; q.onerror=function(){res(null)}; }); }).catch(function(){return null}); }
function idbPut(k,v){ return idb().then(function(d){ return new Promise(function(res){ var t=d.transaction('prep','readwrite'); t.objectStore('prep').put(v,k); t.oncomplete=function(){res(true)}; t.onerror=function(){res(false)}; }); }).catch(function(){return false}); }
async function cacheApplica(v){
  var obj=null;
  if(v.obj&&v.mask){ var bm=await createImageBitmap(v.mask); var c=document.createElement('canvas'); c.width=v.obj.W; c.height=v.obj.H; c.getContext('2d').drawImage(bm,0,0); obj={W:v.obj.W,H:v.obj.H,cx:v.obj.cx,cy:v.obj.cy,bw:v.obj.bw,bh:v.obj.bh,mask:c}; }
  prep.img=v.img; prep.frase=v.frase; prep.obj=obj;
}
function aggiorna(tutto){
  if(!tutto){ prep.run++; prep.sig=''; prep.stato='inattiva'; prep.img=null; prep.frase=''; prep.obj=null; aggiornaPannello(); return; }
  if(!G.key||!G.model){ setStato('senza chiave','Inserisci chiave e modello nel pannello (10 secondi sulla home).'); return; }
  var s=firma(); if(s===prep.sig && prep.stato!=='errore') return;
  prep.sig=s; var id=++prep.run; setStato('in corso','');
  idbGet('ultima').then(function(v){
    if(id!==prep.run) return;
    if(v&&v.k===cKey()&&v.img&&v.frase){ cacheApplica(v).then(function(){ if(id!==prep.run) return; setStato('pronta','da memoria salvata (nessuna chiamata a Gemini)'); },function(){ if(id===prep.run) eseguiPrep(id); }); }
    else eseguiPrep(id);
  });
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
    prep.img=await canvasBlob(r.canvas); prep.frase=fr.frase; prep.obj=r.obj||null;
    if(loc.ok){ try{ var mb=await new Promise(function(res){ r.obj.mask.toBlob(res,'image/png'); }); idbPut('ultima',{k:cKey(),img:prep.img,frase:prep.frase,obj:{W:r.obj.W,H:r.obj.H,cx:r.obj.cx,cy:r.obj.cy,bw:r.obj.bw,bh:r.obj.bh},mask:mb}); }catch(e){} }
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
 '<label>Prova vibrazione</label><button id="gv1">Impulso 1 s</button><button id="gv2">5 impulsi 200 ms</button><button id="gv3">Continua 9,8 s</button><div class="st" id="gvs"></div>'+
 '<button id="gsv">Prova la schermata della sveglia</button>'+
 '<label>Sveglie: diagnostica</label><button id="gds">Stato delle sveglie</button><button id="gdp">Prova tra 10 secondi</button><button id="gdl">Mostra il registro</button><button id="gdc">Cancella il registro</button><label>Intensità massima vibrazione: <span id="gvv"></span>%</label><input type="range" id="gvr" min="5" max="100" step="1" style="width:100%"><button id="gvp">Prova vibrazione (2 secondi)</button><div class="st" id="gdo"></div>'+
 '<label>Sfondo di blocco</label><button id="gbp">Anteprima del collage</button><button id="gbi">Imposta ora lo sfondo di blocco</button><div class="st" id="gbs"></div>'+
 '<div class="sep"></div>'+
 '<label>Rigenera esperienza: cosa cancellare</label>'+
 '<label class="chk"><input type="checkbox" id="x_c">Ciclo dopo il Sigillo</label><label class="chk"><input type="checkbox" id="x_b">Stato della bolla</label><label class="chk"><input type="checkbox" id="x_a">Audio di Parlami di te</label><label class="chk"><input type="checkbox" id="x_f">Foto della galleria</label><label class="chk"><input type="checkbox" id="x_o">Obiettivo</label>'+
 '<button id="gr">Cancella le voci scelte</button>'+
 '</div>';
APP.appendChild(pan);
var gk=$('#gk'), gm=$('#gm'), gst=$('#gst'), gps=$('#gps');
pan.addEventListener('click',function(e){ if(e.target===pan) pan.classList.remove('open'); });
gk.value=G.key;
[['gv1',1000],['gv2',[200,100,200,100,200,100,200,100,200]],['gv3',[9800]]].forEach(function(p){ $('#'+p[0]).addEventListener('click',function(){ var r; try{ r=navigator.vibrate?navigator.vibrate(p[1]):'non supportata'; }catch(e){ r='errore '+e.message; } $('#gvs').textContent=(p[0]==='gv1'?'1 s':p[0]==='gv2'?'5 impulsi':'continua')+': risposta '+r; }); });
(function(){ var r=$('#gvr'), v=$('#gvv'); var cur=31; try{ if(window.KairosNative&&KairosNative.vibMax) cur=KairosNative.vibMax(); }catch(e){} r.value=cur; v.textContent=cur;
  r.addEventListener('input',function(){ v.textContent=r.value; try{ KairosNative.impostaVibMax(+r.value); }catch(e){} });
  $('#gvp').addEventListener('click',function(){ try{ KairosNative.provaVibrazione(); }catch(e){} }); })();
function diag(f){ var o=$('#gdo'); try{ if(!window.KairosNative||!KairosNative.statoSveglie){ o.textContent='Disponibile solo nell\'app Android aggiornata.'; return; } f(o); }catch(e){ o.textContent='Errore: '+e.message; } }
$('#gds').addEventListener('click',function(){ diag(function(o){ o.textContent=KairosNative.statoSveglie(); }); });
$('#gdp').addEventListener('click',function(){ diag(function(o){ KairosNative.provaSveglia(); o.textContent='Sveglia di prova registrata: suona tra 10 secondi. Puoi anche bloccare il telefono. Poi premi "Mostra il registro".'; }); });
$('#gdl').addEventListener('click',function(){ diag(function(o){ o.textContent=KairosNative.logSveglie()||'Registro vuoto.'; }); });
$('#gdc').addEventListener('click',function(){ diag(function(o){ KairosNative.logPulisci(); o.textContent='Registro cancellato.'; }); });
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
$('#gr').addEventListener('click',function(){
  var p={ciclo:$('#x_c').checked,bolla:$('#x_b').checked,audio:$('#x_a').checked,foto:$('#x_f').checked,obiettivo:$('#x_o').checked};
  if(!(p.ciclo||p.bolla||p.audio||p.foto||p.obiettivo)) return;
  pan.classList.remove('open'); if(p.ciclo) resetCiclo(); K.resetParti(p);
  ['c','b','a','f','o'].forEach(function(i){ $('#x_'+i).checked=false; });
});
$('#gbp').addEventListener('click',async function(){
  try{ bStato('composizione...'); var b=await componiBlocco(bloccoIdx()), u=URL.createObjectURL(b); pan.classList.remove('open');
    var o=document.createElement('div'); o.style.cssText='position:fixed;inset:0;z-index:99999;background:#000;display:flex;align-items:center;justify-content:center'; var im=document.createElement('img'); im.src=u; im.style.cssText='max-width:100%;max-height:100%'; o.appendChild(im);
    o.addEventListener('click',function(){ o.remove(); URL.revokeObjectURL(u); }); document.body.appendChild(o); bStato('anteprima mostrata'); }
  catch(e){ bStato('errore: '+e.message); }
});
async function rigeneraPOV(){ /* rifà l'immagine POV con il metodo attuale (la frase resta quella salvata) */
  if(!G.key||!G.model) throw new Error('serve la chiave Gemini');
  var foto=K.foto(), loc=await localizza(foto); if(!loc) throw new Error('oggetto-ancora non trovato');
  var r=await renderPOV(foto[loc.slot].blob,loc.r);
  var img=await canvasBlob(r.canvas), u=await idbGet('ultima'), fr=prep.frase||(u&&u.frase)||CICLO.frase||'';
  prep.img=img; prep.obj=r.obj||null; if(!prep.frase) prep.frase=fr;
  await idbPut('pov',{img:img});
  try{ var mb=await new Promise(function(res){ r.obj.mask.toBlob(res,'image/png'); }); await idbPut('ultima',{k:cKey(),img:img,frase:fr,obj:{W:r.obj.W,H:r.obj.H,cx:r.obj.cx,cy:r.obj.cy,bw:r.obj.bw,bh:r.obj.bh},mask:mb}); }catch(e){}
}
$('#gbi').addEventListener('click',async function(){
  if(!window.KairosNative||!KairosNative.impostaBlocco){ bStato('serve l\'app (guscio nativo)'); return; }
  if(bloccoBusy) return;
  try{ bStato('rigenero l\'immagine POV...'); await rigeneraPOV(); }
  catch(e){ bStato('immagine POV non rigenerata: '+(e.message||e)+' (uso quella salvata)'); }
  aggiornaBlocco(true);
});
$('#gsv').addEventListener('click',function(){ pan.classList.remove('open'); rvAvvia(0,0); });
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
  var set=rito?[['lu1','bolla-on-luce1-big.png','hl'],['lp1','bolla-on-luce1-s1.png','hl'],['lp2','bolla-on-luce1-s2.png','hl'],['lp3','bolla-on-luce1-s3.png','hl'],['lp4','bolla-on-luce1-s4.png','hl'],['lu2','bolla-on-luce2.png','hl']]:[['lu1','bolla-luce1.png','off'],['lu2','bolla-luce2.png','off'],['ob','bolla-on-base.png','on bb'],['o1','bolla-on-luce1.png','on hl'],['o2','bolla-on-luce2.png','on hl']];
  set.forEach(function(p){ var d=document.createElement('img'); d.src=p[1]; d.alt=''; if(p[2]) d.className=p[2]; parent.appendChild(d); L[p[0]]=d; });
  return L;
}
/* i riflessi si avvicinano al bordo quando la bolla si espande (ph 0..1) */
/* i 4 pallini piccoli si muovono per conto loro: ampiezza, ritardo e piccola rotazione diversi dal pallino grande */
var PAL=[{a:.20,d:.7,r:3.0},{a:.11,d:-.6,r:-2.4},{a:.25,d:1.2,r:2.0},{a:.14,d:-1.0,r:-3.2}];
function riflessi(L,ph,c){
  var a='scale('+(1+0.15*ph).toFixed(4)+')', b='scale('+(1+0.085*ph).toFixed(4)+')', a8='scale('+(1+0.08*ph).toFixed(4)+')';
  L.lu1.style.transform=(L.lp1?a8:a); L.lu2.style.transform=b;
  if(L.lp1){ for(var i=0;i<4;i++){ var P=PAL[i], pi=(c==null)?0:0.5-0.5*Math.cos(2*Math.PI*(c-P.d)/11);
    L['lp'+(i+1)].style.transform='rotate('+(P.r*pi).toFixed(3)+'deg) scale('+(1+P.a*pi).toFixed(4)+')'; } }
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

/* ================= il rito completo (3.1 – 3.7) ================= */
var css2=document.createElement('style');
css2.textContent=[
'#rito img.bb{filter:brightness(.5) saturate(.4)}',
'#rito{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none}',
'#rito img{-webkit-user-drag:none;user-select:none;pointer-events:none}',
'#rito .rev{opacity:0}',
'#rito .rev img{width:100%;max-width:430px;display:block;opacity:1;filter:none;transition:none}',
'#rito .rev p{opacity:1;transition:none;font-family:Lexend,Poppins,sans-serif}',
'#rito .rsig{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 34px;text-align:center;font-family:Lexend,Poppins,sans-serif;font-size:22px;line-height:1.5;font-weight:300;color:rgba(227,233,239,.88);opacity:0;pointer-events:none}',
'#rito .rctl{background:none;border:0;color:#E3E9EF;font:inherit;cursor:pointer;text-align:center}',
'#rito .rctl svg{display:block;width:56px;height:56px;fill:none;stroke:rgba(227,233,239,.85);stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}',
'#rito .rctl:active svg{stroke:#fff}',
'#rito .rstopb{position:absolute;left:50%;bottom:calc(var(--safe-b,0px) + 56px);transform:translateX(-50%);opacity:0;visibility:hidden;transition:opacity .7s ease,visibility 0s .7s;z-index:3}',
'#rito .rstopb.on{opacity:1;visibility:visible;transition:opacity .35s ease}',
'#rito .rpop{position:absolute;inset:0;z-index:4;background:#142130;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 36px;opacity:0;visibility:hidden;transition:opacity .4s ease,visibility 0s .4s}',
'#rito .rpop.on{opacity:1;visibility:visible;transition:opacity .4s ease}',
'#rito .rpt{font-size:18px;line-height:1.5;text-align:center;font-weight:300;color:#E3E9EF}',
'#rito .rpb{display:flex;gap:46px;margin-top:38px}',
'#rito .rpb span{display:block;margin-top:8px;font-size:13px;color:#5b6b7d}'
].join('\n');
document.head.appendChild(css2);

var rito=document.createElement('div'); rito.id='rito';
rito.innerHTML='<div class="rb" id="rb"></div><div class="rev" id="rrev"><img id="rimg" alt="" draggable="false"><p id="rfr"></p></div><div class="rsig" id="rsig"></div>'+
 '<button class="rctl rstopb" id="rstopb" aria-label="Stop"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22.5"/><rect x="17" y="17" width="14" height="14" rx="1.5"/></svg></button>'+
 '<div class="rpop" id="rpop"><div class="rpt">Sei sicuro di voler ricominciare tutta la procedura dall\'inizio?</div><div class="rpb">'+
 '<button class="rctl" id="rconf" aria-label="Conferma"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22.5"/><path d="M15 25l6 6 12-14"/></svg><span>Conferma</span></button>'+
 '<button class="rctl" id="rann" aria-label="Annulla"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22.5"/><path d="M17 17l14 14M31 17L17 31"/></svg><span>Annulla</span></button></div></div>';
APP.appendChild(rito);
var attivo=false, S=null, rlog=[];
function LOG(m){ rlog.push(m); if(rlog.length>10) rlog.shift(); aggiornaPannello(); }
function mix(a,b,t){return Math.round(a+(b-a)*t)}
function ease(p){var s=p*p*(3-2*p);return 0.5*p+0.5*s}
function cl01(x){return Math.max(0,Math.min(1,x))}
var SIGILLO_TXT=['È fatta. Sei già qui.','Il traguardo è già dietro di te.','Il passaggio è completato. Sei già la persona che hai scelto.','Il ciclo è chiuso. Lo hai già ottenuto.','Il sigillo è impresso. La tua nuova realtà è in atto.','L\'opera è conclusa. Vivi nel risultato.'];
var NOMI_AUDIO=['accoglienza','clip01','clip02','clip07','clip08','clip13','clip14','file2','file3a','file3b','file4'];

/* vibrazione fissa e continua: un solo schema lungo (Chrome limita ogni impulso a ~10 s e lo schema a 99 voci) */
var vibT=null;
function vibraStart(){ try{ if(window.KairosNative){ clearInterval(vibT); KairosNative.vibra(9000); vibT=setInterval(function(){ try{ KairosNative.vibra(9000) }catch(e){} },8500); LOG('vibrazione nativa (rinnovata ogni 8,5 s)'); return; } if(navigator.vibrate){ var p=[]; for(var i=0;i<49;i++){p.push(9800,25)} var ok=navigator.vibrate(p); LOG('vibrazione '+(ok?'accettata':'RIFIUTATA dal browser')); } else LOG('vibrazione non supportata'); }catch(e){ LOG('vibrazione errore: '+e.message); } }
function vibraStop(){ try{ clearInterval(vibT); vibT=null; if(window.KairosNative){ KairosNative.vibraStop(); return; } if(navigator.vibrate) navigator.vibrate(0); }catch(e){} }
function suona(buf,when,gain){ var s=S.ctx.createBufferSource(); s.buffer=buf; var g=S.ctx.createGain(); g.gain.value=gain||0.9; s.connect(g); g.connect(S.ctx.destination); s.start(when); S.srcs.push(s); return s; }

async function avvia(){
  if(attivo) return; attivo=true;
  var AC=window.AudioContext||window.webkitAudioContext, ctx=new AC(); try{ctx.resume()}catch(e){}
  try{ navigator.vibrate&&navigator.vibrate(25); }catch(e){}
  /* la bolla del rito parte dove sta quella del menu */
  var src=$('#bolla'), rc=src.getBoundingClientRect(), ar=APP.getBoundingClientRect();
  var rb=$('#rb'); rb.innerHTML=''; var im=src.querySelector('img').cloneNode(); rb.appendChild(im);
  var L=mkLayers(rb,true);
  var size=rc.width; rb.style.width=rb.style.height=size+'px';
  rb.style.left=(rc.left-ar.left)+'px'; rb.style.top=(rc.top-ar.top)+'px';
  var rrev=$('#rrev'); rrev.style.opacity='0'; $('#rimg').removeAttribute('src'); $('#rfr').textContent='';
  $('#rsig').style.opacity='0'; $('#rstopb').classList.remove('on'); $('#rpop').classList.remove('on');
  rito.style.background='#142130'; rb.style.opacity='1'; rb.style.transform='scale(1)';
  rito.classList.add('on');
  var wl=null; try{ if(navigator.wakeLock) wl=await navigator.wakeLock.request('screen'); }catch(e){}
  if(!prep.stato||prep.stato==='inattiva'||prep.stato==='errore'||prep.stato==='senza chiave'){ prep.sig=''; aggiorna(true); }
  /* audio: file veri se ci sono, altrimenti segnaposto musicali */
  var bufs={}, veri=[];
  await Promise.all(NOMI_AUDIO.map(function(n){
    return Promise.race([cercaAudio(ctx,n),sleep(3500).then(function(){return null})]).then(function(b){ if(b){bufs[n]=b;veri.push(n)} else bufs[n]=segnaposto(ctx,n); });
  }));
  var tempi={}; try{ var rt=await Promise.race([fetch('audio/tempi.json?v='+Date.now(),{cache:'no-store'}),sleep(1500).then(function(){return null})]); if(rt&&rt.ok) tempi=await rt.json(); }catch(e){}
  var T0=ctx.currentTime+0.4;
  S={ctx:ctx,T0:T0,srcs:[],wl:wl,raf:0,bufs:bufs,riv:false,tR:null,f2end:null,tTouch:null,finger:false,touchId:null,preId:null,
     armed:false,sealed:false,popup:false,obj:null,armDaFine:(+tempi.file4_ultima_frase_da_fine)||7,lastbg:'',L:L,rb:rb};
  [['accoglienza',2],['clip01',12],['clip02',17.5],['clip07',45],['clip08',50.5],['clip13',78],['clip14',83.5]].forEach(function(p){ suona(bufs[p[0]],T0+p[1]); });
  rlog=[]; LOG('rito avviato, audio veri: '+(veri.length?veri.join(','):'nessuno')+', preparazione '+prep.stato+', vibrazione '+(navigator.vibrate?'sì':'no'));
  try{ history.pushState({n:9},''); }catch(e){}
  ciclo();
}

function ciclo(){
  if(!S) return; var s=S; s.raf=requestAnimationFrame(ciclo);
  var ctx=s.ctx, T=ctx.currentTime, t=T-s.T0, rb=s.rb;
  /* sfondo: dal Blu Guado al nero in 12 s; barre di sistema e pagina seguono */
  var k=cl01(t/12), bgc='rgb('+mix(20,0,k)+','+mix(33,0,k)+','+mix(48,0,k)+')'; rito.style.background=bgc;
  if(bgc!==s.lastbg){ s.lastbg=bgc; var tc=document.querySelector('meta[name=theme-color]'); if(tc) tc.setAttribute('content','#'+[mix(20,0,k),mix(33,0,k),mix(48,0,k)].map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')); document.documentElement.style.background=bgc; document.body.style.background=bgc; try{ if(window.KairosNative) KairosNative.colore(mix(20,0,k),mix(33,0,k),mix(48,0,k)); }catch(e){} }
  /* bolla: 7 cicli da 11 s dal secondo 12; dissolvenza 89–92 */
  var sc=1, op=1, ph=0, MAX=1.38, cc=null;
  if(t>=12 && t<89){ var c=(t-12)%11; cc=c; ph=0.5-0.5*Math.cos(2*Math.PI*c/11); sc=1+(MAX-1)*ph; /* sinusoide pura: 5,5 s inspira, 5,5 s espira, svolte morbide in cima e in fondo */ }
  else if(t>=89){ op=Math.max(0,1-(t-89)/3); }
  var mp=0.006*Math.sin(t*2.1)+0.004*Math.sin(t*3.7+1);
  rb.style.transform='scale('+(sc*(1+mp)).toFixed(4)+')'; rb.style.opacity=op.toFixed(3);
  var bbI=s.bbI||(s.bbI=s.rb.querySelector('img.bb')); if(bbI) bbI.style.filter='brightness('+(1-0.5*k).toFixed(3)+') saturate('+(1-0.6*k).toFixed(3)+')';
  riflessi(s.L,ph,cc);
  /* rivelazione: dal secondo 93, appena immagine e frase sono pronte */
  if(t>=93 && !s.riv){
    if(prep.stato==='pronta'||t>=93+45||(prep.stato==='errore'&&t>=93+8)){ rivela(prep.stato==='pronta'); }
  }
  /* opacità di foto e frase: emersione 3 s, poi discesa a 40% durante File 3a, poi a 0 in 5 s da File 3b */
  var rrev=$('#rrev');
  if(s.tR!=null && !s.sealed){
    var p=cl01((T-s.tR)/3), o=p;
    $('#rimg').style.filter=p<1?('brightness('+(0.1+0.9*p*p).toFixed(3)+') contrast('+(1.25-0.25*p).toFixed(3)+')'):'none';
    if(s.t3a!=null && s.t3b!=null) o*=1-cl01((T-(s.t3a+1))/Math.max(1,(s.t3b+6)-(s.t3a+1)));
    rrev.style.opacity=o.toFixed(3);
  }
  /* dito già appoggiato durante File 2: parte quando File 2 finisce */
  if(s.preId!=null && s.f2end!=null && T>=s.f2end && s.tTouch==null && !s.popup && s.preDown) inizioTocco(s.preId,T);
  /* Sigillo: armato dall'inizio dell'ultima frase; se il dito era già staccato, scatta a fine File 4 */
  if(s.tTouch!=null && !s.sealed){
    if(!s.armed && T>=s.armT){ s.armed=true; LOG('sigillo armato a '+(T-s.T0).toFixed(1)+' s'); }
    if(s.armed && !s.finger && T>=s.endT) sigilla();
  }
  if(s.sealed){
    rrev.style.opacity='0';
    var q=T-s.tSig, rs=$('#rsig'), ro=0;
    if(q>=0) ro=q<4?q/4:(q<9?1:cl01(1-(q-9)/2));
    rs.style.opacity=ro.toFixed(3);
    if(q>=12 && !s.fin){ s.fin=true; finisciSigillo(); }
  }
}

async function rivela(ok){
  S.riv=true; LOG('rivelazione a t='+(S.ctx.currentTime-S.T0).toFixed(1)+' s, esito '+(ok?'ok':'ripiego'));
  var url='', frase, obj=null, s=S;
  if(ok){ url=URL.createObjectURL(prep.img); frase=prep.frase; obj=prep.obj||null; }
  else{
    var foto=K.foto(), ks=Object.keys(foto).filter(function(k){return k[0]==='a'});
    try{ var r=await renderPOV(foto[ks[0]].blob,null); url=URL.createObjectURL(await canvasBlob(r.canvas)); }catch(e){ url=''; }
    frase=FALLBACK_FRASE;
  }
  var im=$('#rimg'), fatto=false;
  function pronta(m){ if(fatto||S!==s) return; fatto=true; LOG('immagine: '+m);
    s.obj=obj; s.tR=s.ctx.currentTime;
    /* File 2 parte 4 s dopo l'emersione; poi la guida attende il tocco (evento) */
    var b=s.bufs.file2; suona(b,s.tR+4); s.f2end=s.tR+4+b.duration; }
  im.onload=function(){pronta('caricata '+im.naturalWidth+'x'+im.naturalHeight)}; im.onerror=function(){pronta('NON caricata')};
  setTimeout(function(){pronta('timeout')},2500);
  $('#rfr').textContent=frase; im.src=url;
}

/* il dito è sull'oggetto-ancora? (maschera di Gemini ingrandita del 30%; se non c'è, vale tutta l'immagine) */
function hit(x,y){
  var r=$('#rimg').getBoundingClientRect(); if(x<r.left||x>r.right||y<r.top||y>r.bottom) return false;
  var o=S&&S.obj; if(!o) return true;
  var u=(x-r.left)/r.width*o.W, v=(y-r.top)/r.height*o.H;
  var dx=(u-o.cx)/(o.bw*0.65), dy=(v-o.cy)/(o.bh*0.65); if(dx*dx+dy*dy<=1) return true;
  try{ var d=o.mask.getContext('2d').getImageData(Math.round(u),Math.round(v),1,1).data; return d[3]>40; }catch(e){ return false; }
}
function mostraStop(){ var b=$('#rstopb'); b.classList.add('on'); clearTimeout(S.stT); S.stT=setTimeout(function(){ b.classList.remove('on'); },3000); }
function giu(x,y,id){
  if(!S||S.popup||S.sealed) return;
  var T=S.ctx.currentTime;
  if(S.tR!=null && T>=S.tR+4 && S.tTouch==null && hit(x,y)){
    if(S.f2end!=null && T>=S.f2end){ inizioTocco(id,T); }
    else { S.preId=id; S.preDown=true; }          /* appoggiato durante File 2: parte alla sua fine */
    return;
  }
  if(S.tTouch!=null && id===S.touchId) return;
  mostraStop();
}
function su(id){
  if(!S) return;
  if(S.preId===id){ S.preDown=false; S.preId=null; }
  if(S.touchId===id && S.finger){ S.finger=false; if(S.armed && !S.sealed) sigilla(); }
}
function inizioTocco(id,T){
  var b=S.bufs; S.preId=null; S.preDown=false;
  S.tTouch=T; S.touchId=id; S.finger=true; vibraStart();
  S.t3a=T+3; S.d3a=b.file3a.duration; suona(b.file3a,S.t3a);              /* voce al 4° secondo (1 s di lead-in) */
  S.t3b=S.t3a+S.d3a+2; S.d3b=b.file3b.duration; suona(b.file3b,S.t3b);   /* 4 s tra le voci = 1 + 2 + 1 */
  S.t4=S.t3b+S.d3b; S.d4=b.file4.duration; suona(b.file4,S.t4);
  S.endT=S.t4+S.d4; S.armT=Math.max(S.t4,S.endT-S.armDaFine);
  LOG('tocco a t='+(T-S.T0).toFixed(1)+' s: vibrazione, 3a/3b/4 programmati, sigillo armato a +'+(S.armT-T).toFixed(0)+' s');
}
function scegliFormula(){
  var ult=-1; try{ var u=localStorage.getItem('kairos_sigillo_ultima'); if(u!==null) ult=+u; }catch(e){}
  var idx;
  if(ult<0) idx=0;                                   /* formula nativa del primo ciclo: la (1) */
  else { do{ idx=Math.floor(Math.random()*6); }while(idx===ult); }
  try{ localStorage.setItem('kairos_sigillo_ultima',String(idx)); }catch(e){}
  return idx;
}
function sigilla(){
  if(!S||S.sealed) return; S.sealed=true; vibraStop();
  var T=S.ctx.currentTime;
  S.srcs.forEach(function(s){ try{s.stop()}catch(e){} }); S.srcs=[];
  S.formula=scegliFormula(); $('#rsig').textContent=SIGILLO_TXT[S.formula];
  S.tSig=T+4;                                         /* nero 4 s, poi dissolvenza in ingresso 4 s */
  LOG('sigillo: formula '+(S.formula+1));
}
function finisciSigillo(){
  CICLO.sigillato=true; CICLO.frase=prep.frase||''; CICLO.fidati=false; CICLO.sveglia=false; CICLO.ts=Date.now(); salvaCiclo();
  var _pv=prep.img; K.home(); applicaCiclo(); fine(true);
  idbPut('pov',{img:_pv}).then(function(){ setTimeout(function(){ aggiornaBlocco(true); },900); });
}

/* Stop: pausa vera (il clock audio si congela: respiro, voci e dissolvenze si fermano insieme) */
function apriPopup(){ if(!S||S.popup||S.sealed) return; S.popup=true; $('#rpop').classList.add('on'); $('#rstopb').classList.remove('on'); vibraStop(); try{S.ctx.suspend()}catch(e){} }
function chiudiPopup(){ if(!S||!S.popup) return; S.popup=false; $('#rpop').classList.remove('on'); try{S.ctx.resume()}catch(e){} if(S.finger && S.tTouch!=null && !S.sealed) vibraStart(); }
$('#rstopb').addEventListener('click',function(e){ e.stopPropagation(); apriPopup(); });
$('#rann').addEventListener('click',function(e){ e.stopPropagation(); chiudiPopup(); });
$('#rconf').addEventListener('click',function(e){ e.stopPropagation(); if(S){ LOG('stop confermato'); fine(); } });

/* tocchi: eventi touch dedicati (niente menu di Android), mouse solo per le prove al computer */
var ultimoTouch=0;
rito.addEventListener('touchstart',function(e){ if(!S) return; ultimoTouch=Date.now(); if(e.target.closest('.rctl')) return; e.preventDefault(); for(var i=0;i<e.changedTouches.length;i++){ var t=e.changedTouches[i]; giu(t.clientX,t.clientY,t.identifier); } },{passive:false});
function fineTouch(e){ if(!S) return; ultimoTouch=Date.now(); if(e.target.closest('.rctl')) return; e.preventDefault(); for(var i=0;i<e.changedTouches.length;i++) su(e.changedTouches[i].identifier); }
rito.addEventListener('touchend',fineTouch,{passive:false});
rito.addEventListener('touchcancel',fineTouch,{passive:false});
rito.addEventListener('mousedown',function(e){ if(!S||Date.now()-ultimoTouch<800||e.target.closest('.rctl')) return; giu(e.clientX,e.clientY,'m'); });
rito.addEventListener('mouseup',function(e){ if(!S||Date.now()-ultimoTouch<800) return; su('m'); });
rito.addEventListener('contextmenu',function(e){ e.preventDefault(); });
rito.addEventListener('selectstart',function(e){ e.preventDefault(); });
rito.addEventListener('dragstart',function(e){ e.preventDefault(); });

function fine(lento){
  if(!S) return; LOG('fine a t='+(S.ctx.currentTime-S.T0).toFixed(1)+' s');
  cancelAnimationFrame(S.raf); vibraStop();
  S.srcs.forEach(function(s){try{s.stop()}catch(e){}});
  try{S.ctx.close()}catch(e){}
  try{S.wl&&S.wl.release()}catch(e){}
  clearTimeout(S.stT);
  S=null; attivo=false;
  function ripristina(){ var tc=document.querySelector('meta[name=theme-color]'); if(tc) tc.setAttribute('content','#142130'); document.documentElement.style.background=''; document.body.style.background=''; try{ if(window.KairosNative) KairosNative.colore(20,33,48); }catch(e){} }
  if(lento){ rito.style.transition='opacity 4s ease,visibility 0s 4s'; setTimeout(ripristina,1800); setTimeout(function(){ rito.style.transition=''; },4400); } else ripristina();
  rito.classList.remove('on'); $('#rstopb').classList.remove('on'); $('#rpop').classList.remove('on');
}

/* ================= dopo il Sigillo: ciclo di 14 giorni ================= */
var CICLO={sigillato:false,frase:'',fidati:false,sveglia:false};
try{ var cj=JSON.parse(localStorage.getItem('kairos_ciclo')||'null'); if(cj) for(var kk in cj) CICLO[kk]=cj[kk]; }catch(e){}
function salvaCiclo(){ try{localStorage.setItem('kairos_ciclo',JSON.stringify(CICLO))}catch(e){} }
var FIDATI=["Per i prossimi 14 giorni sarò con te.", "Se il mondo esterno fa rumore e hai bisogno di me, mi trovi sulla schermata di Home. Dimmi come ti senti e io ti aiuterò a superare quel momento.", "Vivi la tua nuova realtà sulla schermata di blocco. Non devi fare niente, non devi cercarla. Lei è lì e ti porterà silenziosamente nella tua nuova realtà.", "Mentre ti addormenti e mentre ti svegli, ascolta le tracce audio che ho preparato per te. La sera ti proteggeranno dallo stress della giornata. Al mattino ti coccoleranno verso il risveglio.", "Lasciati andare a questa esperienza in totale, leggerezza e serenità. Buon viaggio e...... Fidati di me."];
var css3=document.createElement('style');
css3.textContent=[

'.voce.lucc{position:relative;overflow:hidden}',
'.voce.lucc::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(45deg,rgba(255,255,255,0) 40%,rgba(230,240,248,.2) 50%,rgba(255,255,255,0) 60%);background-size:300% 100%;background-position:150% 0;animation:luccV 4.5s linear infinite}',
'@keyframes luccV{0%{background-position:150% 0}38%{background-position:-50% 0}100%{background-position:-50% 0}}',
'.voce.spenta{opacity:.3;pointer-events:none}','.menu .voce{transition:opacity 1.2s ease}',
'#rz{position:relative;display:flex;align-items:center;justify-content:center}',
'#rz .fm{padding:0 30px;max-width:380px;text-align:center;font-family:Lexend,Poppins,sans-serif;font-size:20px;line-height:1.55;font-weight:300;color:rgba(227,233,239,.9);pointer-events:none}',
'.sig #mio .centro{display:none}',
'.sig #mio .voce[data-go=obiettivo],.sig #mio .voce[data-go=galleria]{opacity:.62}',
'.testo{margin:26px 32px 0;overflow:auto}',
'.testo p{font-size:16px;line-height:1.6;color:rgba(227,233,239,.88);margin-bottom:22px}',
'#svimp .svb{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:space-around;padding:10px 26px calc(var(--safe-b) + 24px)}',
'#svimp .wheel{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;height:200px}',
'#svimp .wcol{height:200px;width:86px;overflow-y:scroll;scroll-snap-type:y mandatory;scroll-padding:80px 0;padding:80px 0;box-sizing:border-box;scrollbar-width:none;-webkit-mask-image:linear-gradient(transparent,#000 32%,#000 68%,transparent);mask-image:linear-gradient(transparent,#000 32%,#000 68%,transparent)}',
'#svimp .wcol::-webkit-scrollbar{display:none}',
'#svimp .wcol div{height:40px;line-height:40px;text-align:center;font-size:30px;font-weight:300;color:var(--bianco);scroll-snap-align:start}',
'#svimp .wsep{font-size:30px;font-weight:300;color:var(--bianco);padding-bottom:4px}',
'#svimp .wband{position:absolute;left:0;right:0;top:80px;height:40px;border-top:1px solid var(--linea);border-bottom:1px solid var(--linea);pointer-events:none}',
'#svimp .gdays{display:flex;gap:7px;justify-content:center}',
'#svimp .gd{width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:50%;padding:0;background:none;border:1px solid rgba(227,233,239,.4);color:rgba(227,233,239,.7);font:inherit;font-size:14px;font-weight:300;transition:border-color .25s ease,box-shadow .25s ease,color .25s ease}',
'#svimp .gd.on{border-color:#78E0FB;color:#78E0FB}',
'#svimp .gopts{width:100%;display:flex;flex-direction:column}',
'#svimp .gopt{display:flex;align-items:center;justify-content:space-between;width:100%;padding:11px 4px;background:none;border:0;border-top:1px solid rgba(227,233,239,.10);font:inherit;text-align:left;color:var(--bianco);transition:opacity .25s ease}',
'#svimp .gopt:last-child{border-bottom:1px solid rgba(227,233,239,.10)}',
'#svimp .gopt .gt{display:block;font-size:15px;font-weight:300}',
'#svimp .gopt .gs{display:block;font-size:11px;font-weight:300;color:rgba(227,233,239,.5);margin-top:2px}',
'#svimp .gopt .gw{position:relative;flex:none;width:40px;height:22px;border-radius:11px;border:1px solid rgba(227,233,239,.4);transition:border-color .25s ease}',
'#svimp .gopt .gw::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:rgba(227,233,239,.4);transition:left .25s ease,background .25s ease}',
'#svimp .gopt.on .gw{border-color:#78E0FB}','#svimp .gopt.on .gw::after{left:21px;background:#78E0FB}',
'#svimp .gopt.dis{opacity:.35;pointer-events:none}',
'#svimp .gok{width:64px;height:64px;padding:0;background:none;border:0}',
'#svimp .gok svg{width:100%;height:100%;fill:none;stroke:#78E0FB;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
'#sveglia .svs{cursor:pointer}',
'#sveglia .sl{padding:0;background:none}',
'#risv{position:absolute;inset:0;z-index:70;background:#0d1621;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;visibility:hidden;transition:opacity .8s ease,visibility 0s .8s;-webkit-user-select:none;user-select:none;touch-action:manipulation}',
'#risv.on{opacity:1;visibility:visible;transition:opacity .8s ease}',
'#risv .rt{font-size:72px;font-weight:300;letter-spacing:2px;color:rgba(227,233,239,.88)}',
'#risv .rh{margin-top:18px;font-size:13px;color:rgba(227,233,239,.4);text-align:center;padding:0 40px;line-height:1.5}',
'#risv .rx{touch-action:none;position:absolute;left:50%;bottom:calc(var(--safe-b,0px) + 70px);transform:translateX(-50%);width:68px;height:68px;border-radius:50%;border:1px solid rgba(227,233,239,.7);background:#101b29;padding:0;box-shadow:0 3px 8px rgba(0,0,0,.35)}',
'#risv .rx svg{width:100%;height:100%;fill:none;stroke:rgba(227,233,239,.9);stroke-width:1.2;stroke-linecap:round}',
'#gzp .chk{display:flex;align-items:center;gap:10px;margin:6px 0;font-size:14px;color:rgba(227,233,239,.85)}',
'#gzp .chk input{width:18px;height:18px}',
'#sveglia .fasce{flex:1;min-height:0;display:flex;flex-direction:column;margin-bottom:calc(var(--safe-b) + 8px)}',
'#sveglia .fascia{flex:1 1 0;min-height:0;overflow:hidden;border-top:1px solid var(--linea);padding:6px 26px 0;display:flex;flex-direction:column}',
'#sveglia .mt{flex:none;display:flex;align-items:center;justify-content:space-between;height:24px;font-size:13px;color:rgba(227,233,239,.7);letter-spacing:.4px}',
'#sveglia .mt .qm{margin:0 -8px 0 0}',
'#sveglia .svs{flex:1 1 0;min-height:0;display:flex;align-items:center;justify-content:space-between}',
'#sveglia .svs .o{font-size:clamp(16px,2.8vh,22px);line-height:1.05;font-weight:300;letter-spacing:1px;color:var(--bianco)}',
'#sveglia .svs .g{display:flex;gap:8px;font-size:clamp(9px,1.45vh,11px);line-height:1.2;margin-top:2px;color:rgba(227,233,239,.28)}',
'#sveglia .svs .g b{font-weight:300;color:var(--bianco)}',
'#sveglia .svs.off .o,#sveglia .svs.off .g b{color:rgba(227,233,239,.28)}',
'#sveglia .sl{width:40px;height:22px;border-radius:11px;border:1px solid rgba(227,233,239,.4);position:relative;flex:none}',
'#sveglia .sl::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:rgba(227,233,239,.4)}',
'#sveglia .svs:not(.off) .sl{border-color:#78E0FB}',
'#sveglia .svs:not(.off) .sl::after{left:21px;background:#78E0FB}',
'#sveglia .ctrl{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;gap:26px}',
'#sveglia .pbt{position:relative;width:clamp(58px,10.5vh,78px);aspect-ratio:1;flex:none;padding:0;border:0;background:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:transform .1s ease}',
'#sveglia .pbt img{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;-webkit-user-drag:none;transition:opacity .12s ease}',
'#sveglia .pbt img.a{opacity:0}',
'#sveglia .pbt.on img.a,#sveglia .pbt.dn img.a{opacity:1}',
'#sveglia .pbt.on img.r,#sveglia .pbt.dn img.r{opacity:0}',
'#sveglia .pbt.dn{transform:scale(.94)}',
'#sveglia .temi{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;gap:9px}',
'#sveglia .tema{position:relative;flex:1;max-width:58px;aspect-ratio:1;padding:0;background:none;border:0;border-radius:13px;-webkit-tap-highlight-color:transparent}',
'#sveglia .tema img{position:absolute;left:-13.38%;top:-13.38%;width:126.76%;height:126.76%;pointer-events:none;-webkit-user-drag:none;transition:opacity .3s ease}',
'#sveglia .tema img.a{opacity:0}',
'#sveglia .tema.sel img.a{opacity:1}','#sveglia .tema.sel img.r{opacity:0}',
'#home.splash #rz .fm{opacity:0}','#rz .fm{transition:opacity .9s ease}','#home.splash.s3 #rz .fm{opacity:1;transition-delay:.5s}'
].join('\n');
document.head.appendChild(css3);

/* pagina «Fidati di me» */
var pf=document.createElement('section'); pf.className='page'; pf.id='fidati';
pf.innerHTML='<header class="head"><button class="back" aria-label="Indietro"></button><h1>Fidati di me</h1></header><div class="testo">'+FIDATI.map(function(f){return '<p>'+f.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</p>'}).join('')+'</div>';
APP.insertBefore(pf,$('#ov'));
/* pagina «Sveglia + Soglia del Sonno»: sola grafica, nessuna funzione attiva */
var ICO_TEMI=['treno','rifugio','porto','cuore','pioggia'];
function slotHtml(o,g,on){ var gg=['L','M','M','G','V','S','D'].map(function(l,i){return g.indexOf(i)>=0?'<b>'+l+'</b>':l}).join(''); gg=gg.replace(/(<b>.<\/b>|.)/g,function(m){return '<span>'+m+'</span>'}); return '<div class="svs'+(on?'':' off')+'"><div><div class="o">'+o+'</div><div class="g">'+['L','M','M','G','V','S','D'].map(function(l,i){return g.indexOf(i)>=0?'<b>'+l+'</b>':'<span>'+l+'</span>'}).join('')+'</div></div><div class="sl"></div></div>'; }
function PBT(n){return '<button class="pbt" data-c="'+n+'" aria-label="'+n+'"><img class="r" src="pb-'+n+'-riposo.png" alt="" draggable="false"><img class="a" src="pb-'+n+'-attivo.png" alt="" draggable="false"></button>'}
var ps=document.createElement('section'); ps.className='page'; ps.id='sveglia';
ps.innerHTML='<header class="head"><button class="back" aria-label="Indietro"></button><h1>Sveglia + Soglia</h1></header><div class="fasce">'+
 '<div class="fascia"><div class="mt"><span>Le tue sveglie</span></div>'+'<div id="svlist" style="flex:1;min-height:0;display:flex;flex-direction:column"></div>'+'</div>'+
 '<div class="fascia"><div class="mt"><span>Il tuo viaggio notturno</span><button class="qm" data-t="Ogni sera avvia la traccia che ti porterà dolcemente ad addormentarti. Ricordati di silenziare il telefono per non essere disturbato." aria-label="Informazioni"></button></div><div class="ctrl">'+
   ''+PBT('play')+PBT('pausa')+PBT('stop')+'</div></div>'+
 '<div class="fascia"><div class="mt"><span>I tuoi compagni di viaggio</span><button class="qm" data-t="Scegli il tema sonoro che ti accompagnerà nella sveglia e nella soglia del sonno." aria-label="Informazioni"></button></div><div class="temi">'+
   ICO_TEMI.map(function(n,i){return '<button class="tema'+(i===0?' sel':'')+'" data-i="'+i+'" aria-label="Tema sonoro"><img class="r" src="tema-'+n+'-r.png" alt="" draggable="false"><img class="a" src="tema-'+n+'-a.png" alt="" draggable="false"></button>'}).join('')+'</div></div></div>';
APP.insertBefore(ps,$('#ov'));
ps.addEventListener('click',function(e){ var q=e.target.closest('.qm[data-t]'); if(q){ e.stopPropagation(); K.pop(q.getAttribute('data-t')); } });


/* ===== viaggio notturno: audio vero. Loop senza vuoto (Web Audio, sample-accurate) instradato in un elemento <audio>
   così il browser lo tratta come riproduzione multimediale (continua a schermo spento). 20 min a pieno volume, poi fade di 1 min. ===== */
var TEMI=['treno','rifugio','porto','cuore','pioggia'], TEMI_N=['Viaggio Notturno','Rifugio in Quota',"L'Eco del Porto",'Il Cuore Meccanico','Pioggia'];
var AU=null, AEL=null, ADST=null, NB={}, NS=null, selTema=0, DM=null, nPending=false;
try{ var stm=+localStorage.getItem('kairos_tema'); if(stm>=0&&stm<5) selTema=stm; }catch(e){}
var NAT=!!(window.KairosNative&&KairosNative.salvaSveglie&&KairosNative.notteAvvia);
ps.querySelectorAll('.tema').forEach(function(x,i){ x.classList.toggle('sel',i===selTema); });
function AUD(){ if(AU) return AU; var AC=window.AudioContext||window.webkitAudioContext; AU=new AC();
  try{ ADST=AU.createMediaStreamDestination(); AEL=new Audio(); AEL.srcObject=ADST.stream; AEL.setAttribute('playsinline',''); }catch(e){ ADST=null; AEL=null; }
  return AU; }
function OUT(){ return ADST||AU.destination; }
function elPlay(){ try{ if(AEL){ var p=AEL.play(); if(p&&p.catch) p.catch(function(){}); } }catch(e){} }
function elPause(){ try{ AEL&&AEL.pause(); }catch(e){} }
async function cuffie(){
  try{ var d=await navigator.mediaDevices.enumerateDevices();
    return d.some(function(x){ return x.kind==='audiooutput' && /head|cuff|bluetooth|buds|airpod|wired|usb|auricol/i.test(x.label||''); }); }catch(e){ return false; }
}
async function caricaTema(t,k){
  var key=TEMI[t]+'_'+k+(TEMI[t]==='treno'?'_w':''); if(NB[key]) return NB[key];
  var r=await fetch('audio/'+key+'.m4a?v=1.31'); if(!r.ok) throw new Error('audio non trovato: '+key);
  var b=await AUD().decodeAudioData(await r.arrayBuffer()); NB[key]=b; return b;
}
function natStato(){ try{ return NAT?String(KairosNative.notteStato()):'idle'; }catch(e){ return 'idle'; } }
var ATT={st:null,t:0};
function attesa(x){ ATT.st=x; ATT.t=Date.now(); pbAgg(); }
function pbAgg(){ var st=natStato(); if(NAT&&ATT.st){ if(st===ATT.st||Date.now()-ATT.t>4000) ATT.st=null; else st=ATT.st; } ps.querySelectorAll('.pbt').forEach(function(x){ var c=x.getAttribute('data-c'); var pl=NAT?st==='play':(!!NS&&!NS.pausa), pa=NAT?st==='pausa':(!!NS&&NS.pausa); if(c==='play') x.classList.toggle('on',pl); if(c==='pausa') x.classList.toggle('on',pa); }); }
if(NAT) setInterval(pbAgg,1000);
function stopDemo(){ if(DM){ try{ DM.g.gain.cancelScheduledValues(AU.currentTime); DM.g.gain.setTargetAtTime(0,AU.currentTime,0.03); DM.s.stop(AU.currentTime+0.2); }catch(e){} DM=null; if(!NS) elPause(); } }
async function demo(i){
  try{
    if(NS||natStato()!=='idle') return; var c=AUD(); elPlay(); await c.resume(); stopDemo();
    var buf=await caricaTema(i,(await cuffie())?'cuffie':'speaker'); if(NS) return;
    var t=c.currentTime+0.03, g=c.createGain(), s=c.createBufferSource(); s.buffer=buf; s.connect(g); g.connect(OUT());
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(1,t+0.3); g.gain.setValueAtTime(1,t+3.0); g.gain.linearRampToValueAtTime(0,t+3.5);
    s.start(t); s.stop(t+3.6); DM={s:s,g:g}; s.onended=function(){ if(DM&&DM.s===s){ DM=null; if(!NS) elPause(); } };
  }catch(e){}
}
async function notteAvvia(){
  if(NAT){ stopDemo(); attesa('play'); try{ KairosNative.notteAvvia(TEMI[selTema]); }catch(e){} setTimeout(pbAgg,500); return; }
  if(NS||nPending) return; nPending=true;
  try{
    var c=AUD(); elPlay(); await c.resume(); stopDemo();
    var buf=await caricaTema(selTema,(await cuffie())?'cuffie':'speaker');
    var t=c.currentTime+0.05, g=c.createGain(), s=c.createBufferSource(); s.buffer=buf; s.loop=true; s.connect(g); g.connect(OUT());
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(1,t+0.3);           /* micro fade-in 300 ms */
    g.gain.setValueAtTime(1,t+1200); g.gain.linearRampToValueAtTime(0,t+1260);      /* 20 min pieni, fade di 1 min, silenzio al 21° */
    s.start(t); s.stop(t+1260.2); var ns={s:s,g:g,t:t,pausa:false}; NS=ns;
    s.onended=function(){ if(NS===ns){ NS=null; elPause(); pbAgg(); if('mediaSession' in navigator) navigator.mediaSession.playbackState='none'; } };
    if('mediaSession' in navigator){ try{
      navigator.mediaSession.metadata=new MediaMetadata({title:'Il tuo viaggio notturno',artist:'Kairos',album:TEMI_N[selTema]});
      navigator.mediaSession.playbackState='playing';
      navigator.mediaSession.setActionHandler('play',notteRiprendi); navigator.mediaSession.setActionHandler('pause',nottePausa); navigator.mediaSession.setActionHandler('stop',notteStop);
    }catch(e){} }
  }catch(e){ NS=null; }
  nPending=false; pbAgg();
}
function nottePausa(){ if(NAT){ attesa('pausa'); try{ KairosNative.nottePausa(); }catch(e){} setTimeout(pbAgg,300); return; } if(!NS||NS.pausa) return; NS.pausa=true; AU.suspend(); if('mediaSession' in navigator) navigator.mediaSession.playbackState='paused'; pbAgg(); }
function notteRiprendi(){ if(NAT){ attesa('play'); try{ KairosNative.notteRiprendi(); }catch(e){} setTimeout(pbAgg,300); return; } if(!NS||!NS.pausa) return; NS.pausa=false; elPlay(); AU.resume(); if('mediaSession' in navigator) navigator.mediaSession.playbackState='playing'; pbAgg(); }
function notteStop(){
  if(NAT){ attesa('idle'); try{ KairosNative.notteStop(); }catch(e){} setTimeout(pbAgg,300); return; }
  var ns=NS; if(!ns) return; NS=null; pbAgg();
  AU.resume().then(function(){ var n=AU.currentTime; try{ ns.g.gain.cancelScheduledValues(n); ns.g.gain.setValueAtTime(ns.g.gain.value,n); ns.g.gain.linearRampToValueAtTime(0,n+0.3); ns.s.stop(n+0.35); }catch(e){} setTimeout(elPause,500); });
  if('mediaSession' in navigator) navigator.mediaSession.playbackState='none';
}
/* comandi: abbassamento al tocco, slide-off per annullare, azione al rilascio */
ps.querySelectorAll('.pbt').forEach(function(b){
  var inside=false;
  function dentro(e){ var r=b.getBoundingClientRect(); return e.clientX>=r.left-4&&e.clientX<=r.right+4&&e.clientY>=r.top-4&&e.clientY<=r.bottom+4; }
  b.addEventListener('pointerdown',function(e){ e.preventDefault(); try{b.setPointerCapture(e.pointerId)}catch(x){} inside=true; b.classList.add('dn'); });
  b.addEventListener('pointermove',function(e){ if(!inside) return; var d=dentro(e); b.classList.toggle('dn',d); if(!d) inside=false; });
  b.addEventListener('pointercancel',function(){ inside=false; b.classList.remove('dn'); });
  b.addEventListener('pointerup',function(e){
    b.classList.remove('dn'); if(!inside||!dentro(e)){ inside=false; return; } inside=false;
    var c=b.getAttribute('data-c');
    if(c==='play'){ if(NAT?natStato()==='pausa':(NS&&NS.pausa)) notteRiprendi(); else notteAvvia(); }
    else if(c==='pausa'){ nottePausa(); }
    else { notteStop(); b.classList.add('on'); setTimeout(function(){ b.classList.remove('on'); },320); }
  });
  b.addEventListener('contextmenu',function(e){ e.preventDefault(); });
});
/* temi sonori: una sola icona accesa; il tap lancia 3,5 s del loop con fade-in di 300 ms (se la notte non sta suonando) */
ps.addEventListener('click',function(e){ var t=e.target.closest('.tema'); if(!t) return; ps.querySelectorAll('.tema').forEach(function(x){x.classList.remove('sel')}); t.classList.add('sel'); selTema=+t.getAttribute('data-i'); try{localStorage.setItem('kairos_tema',String(selTema))}catch(x){} nativoSv(); demo(selTema); });


/* ===== sveglie: programmazione (dati in localStorage, formato semplice e leggibile da un futuro guscio nativo) ===== */
var SV=[{h:7,m:0,g:[0,1,2,3,4],on:false},{h:7,m:30,g:[0,1,2,3,4],on:false},{h:8,m:0,g:[0,1,2,3,4],on:false}];
try{ var sj=JSON.parse(localStorage.getItem('kairos_sveglie')||'null'); if(sj&&sj.sveglie&&sj.sveglie.length===3) SV=sj.sveglie; }catch(e){}
SV.forEach(function(a){ a.vib=!!a.vib; a.rin=(a.rin!==false); a.aum=(a.aum!==false); });
function nativoSv(){ try{ if(NAT){ KairosNative.salvaSveglie(JSON.stringify({v:1,sveglie:SV})); KairosNative.impostaTema(TEMI[selTema]); } }catch(e){} }
function svSalva(){ try{ localStorage.setItem('kairos_sveglie',JSON.stringify({v:1,sveglie:SV})); }catch(e){} nativoSv(); }
function z2(n){ return (n<10?'0':'')+n; }
var INIZ=['L','M','M','G','V','S','D'];
function svRender(){
  var h=''; SV.forEach(function(a,i){
    h+='<div class="svs'+(a.on?'':' off')+'" data-i="'+i+'"><div><div class="o">'+z2(a.h)+':'+z2(a.m)+'</div><div class="g">'+INIZ.map(function(l,d){return a.g.indexOf(d)>=0?'<b>'+l+'</b>':'<span>'+l+'</span>'}).join('')+'</div></div><button class="sl" data-sl="1" aria-label="Attiva o disattiva"></button></div>';
  });
  $('#svlist').innerHTML=h;
}
svRender(); nativoSv();
var SVC=-1;
var pi=document.createElement('section'); pi.className='page'; pi.id='svimp';
pi.innerHTML='<header class="head"><button class="back" aria-label="Indietro"></button><h1>Impostazioni Sveglia</h1></header><div class="svb">'+
 '<div class="wheel"><div class="wcol" id="wh">'+Array.apply(null,Array(120)).map(function(_,i){return '<div>'+z2(i%24)+'</div>'}).join('')+'</div><div class="wsep">:</div><div class="wcol" id="wm">'+Array.apply(null,Array(300)).map(function(_,i){return '<div>'+z2(i%60)+'</div>'}).join('')+'</div><div class="wband"></div></div>'+
 '<div class="gdays">'+INIZ.map(function(l,i){return '<button class="gd" data-d="'+i+'">'+l+'</button>'}).join('')+'</div>'+
 '<div class="gopts">'+
 '<button class="gopt" id="gvib" aria-pressed="false"><span><span class="gt">Vibrazione</span></span><span class="gw"></span></button>'+
 '<button class="gopt" id="grin" aria-pressed="false"><span><span class="gt">Rinvia</span><span class="gs">5 minuti, 3 volte</span></span><span class="gw"></span></button>'+
 '<button class="gopt" id="gaum" aria-pressed="false"><span><span class="gt">Aumento graduale</span><span class="gs">Aumenta il volume ad ogni rinvio</span></span><span class="gw"></span></button>'+
 '</div>'+
 '<button class="gok" id="gok" aria-label="Conferma"><svg viewBox="0 0 48 48"><path d="M10 25l9 9 19-21"/></svg></button></div>';
APP.insertBefore(pi,$('#ov'));
ps.addEventListener('click',function(e){
  var r=e.target.closest('.svs'); if(!r) return; var i=+r.getAttribute('data-i');
  if(e.target.closest('.sl')){ SV[i].on=!SV[i].on; svSalva(); svRender(); return; }
  SVC=i; K.go('svimp');
  var a=SV[i], wh=$('#wh'), wm=$('#wm');
  function pos(){ wh.scrollTop=(48+a.h)*40; wm.scrollTop=(120+a.m)*40; } pos(); setTimeout(pos,60); setTimeout(pos,360);
  pi.querySelectorAll('.gd').forEach(function(b){ b.classList.toggle('on',a.g.indexOf(+b.getAttribute('data-d'))>=0); });
  optSet('#gvib',!!a.vib); optSet('#grin',a.rin!==false); optSet('#gaum',a.aum!==false); optAgg();
});
[['#wh',24],['#wm',60]].forEach(function(c){ var el=$(c[0]), n=c[1], tm=0;
  el.addEventListener('scroll',function(){ clearTimeout(tm); tm=setTimeout(function(){
    var i=Math.round(el.scrollTop/40), base=Math.floor(i/n);
    if(base<1||base>3){ el.style.scrollSnapType='none'; el.scrollTop=(2*n+i%n)*40; setTimeout(function(){ el.style.scrollSnapType=''; },30); }
  },110); });
});
pi.querySelectorAll('.gd').forEach(function(b){ b.addEventListener('click',function(){ b.classList.toggle('on'); }); });
function optSet(id,v){ var b=$(id); b.classList.toggle('on',!!v); b.setAttribute('aria-pressed',v?'true':'false'); }
function optAgg(){ $('#gaum').classList.toggle('dis',!$('#grin').classList.contains('on')); }
['#gvib','#grin','#gaum'].forEach(function(id){ $(id).addEventListener('click',function(){ optSet(id,!this.classList.contains('on')); optAgg(); }); });
$('#gok').addEventListener('click',function(){
  if(SVC<0) return; var a=SV[SVC];
  a.h=Math.round($('#wh').scrollTop/40)%24; a.m=Math.round($('#wm').scrollTop/40)%60;
  a.g=[]; pi.querySelectorAll('.gd').forEach(function(b){ if(b.classList.contains('on')) a.g.push(+b.getAttribute('data-d')); });
  a.vib=$('#gvib').classList.contains('on'); a.rin=$('#grin').classList.contains('on'); a.aum=$('#gaum').classList.contains('on');
  a.on=true; svSalva(); svRender(); K.back();
});

/* ===== risveglio (con l'app aperta): suona il file sveglia del tema, X spegne, tocco altrove rinvia di 5 minuti (max 3) ===== */
var rv=document.createElement('div'); rv.id='risv';
rv.innerHTML='<div class="rt" id="rvt">07:00</div><div class="rh" id="rvh">Tocca lo schermo per rinviare</div><button class="rx" id="rvx" aria-label="Spegni"><svg viewBox="0 0 68 68"><path d="M25 25l18 18M43 25L25 43"/></svg></button>';
APP.appendChild(rv);
var RG=null, SNZ=null, ultimoScatto='';
var BASE=[0,0.25,0.45,0.65];
async function rvSuona(a,n){
  try{
    if(NS) notteStop(); stopDemo();
    var c=AUD(); elPlay(); await c.resume();
    var buf=await caricaTema(selTema,'sveglia'); if(!RG||RG.a!==a||RG.n!==n) return;
    var t=c.currentTime+0.05, g=c.createGain(), s=c.createBufferSource(); s.buffer=buf; s.connect(g); g.connect(OUT());
    g.gain.setValueAtTime(BASE[n],t); g.gain.linearRampToValueAtTime(1,t+15);     /* scalino di partenza crescente a ogni rinvio, poi fade-in */
    s.start(t); RG.s=s; RG.g=g; s.onended=function(){ if(RG&&RG.s===s){ RG.s=null; elPause(); } };
  }catch(e){}
}
function rvFerma(){ if(!RG) return; var c=AU; try{ if(RG.g&&RG.s){ var n=c.currentTime; RG.g.gain.cancelScheduledValues(n); RG.g.gain.setValueAtTime(RG.g.gain.value,n); RG.g.gain.linearRampToValueAtTime(0,n+0.25); RG.s.stop(n+0.3); } }catch(e){} setTimeout(elPause,400); }
function rvAvvia(i,n){
  if(RG) return; var a=SV[i]; RG={a:a,i:i,n:n,s:null,g:null};
  $('#rvt').textContent=z2(a.h)+':'+z2(a.m);
  $('#rvh').textContent=n<3?'Tocca lo schermo per rinviare · trascina la X verso l\'alto per spegnere':'Trascina la X verso l\'alto per spegnere';
  rv.classList.add('on'); rvSuona(a,n);
}
function rvSpegni(){ rvFerma(); RG=null; SNZ=null; rv.classList.remove('on'); }
(function(){ var x=$('#rvx'), y0=null, dy=0, pid=null;
  x.addEventListener('pointerdown',function(e){ e.preventDefault(); e.stopPropagation(); y0=e.clientY; dy=0; pid=e.pointerId; try{x.setPointerCapture(pid)}catch(k){} x.style.transition='none'; });
  x.addEventListener('pointermove',function(e){ if(y0===null) return; dy=Math.min(0,e.clientY-y0); x.style.transform='translate(-50%,'+dy+'px)'; x.style.opacity=String(Math.max(0.15,1+dy/(window.innerHeight*0.5))); });
  function fine(e){ if(y0===null) return; var ok=-dy>window.innerHeight*0.33; y0=null;
    if(ok){ x.style.transition='opacity .25s ease'; x.style.opacity='0'; setTimeout(function(){ rvSpegni(); x.style.transform=''; x.style.opacity=''; x.style.transition=''; },250); }
    else { x.style.transition='transform .3s ease,opacity .3s ease'; x.style.transform='translate(-50%,0)'; x.style.opacity='1'; setTimeout(function(){ x.style.transform=''; x.style.transition=''; },320); } }
  x.addEventListener('pointerup',fine); x.addEventListener('pointercancel',fine);
  x.addEventListener('click',function(e){ e.stopPropagation(); });
})();
rv.addEventListener('click',function(e){
  if(e.target.closest('#rvx')) return;
  if(!RG||RG.n>=3) return; var i=RG.i, n=RG.n+1; rvFerma(); RG=null; rv.classList.remove('on');
  SNZ={i:i,n:n,t:Date.now()+5*60*1000};
});
setInterval(function(){
  var d=new Date();
  if(NAT) return;   /* con il guscio nativo le sveglie suonano da sole, anche con l'app chiusa */
  if(RG) return;
  if(SNZ && Date.now()>=SNZ.t){ var q=SNZ; SNZ=null; rvAvvia(q.i,q.n); return; }
  var key=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate()+'-'+d.getHours()+'-'+d.getMinutes(), gi=(d.getDay()+6)%7;
  for(var i=0;i<3;i++){ var a=SV[i]; if(a.on&&a.h===d.getHours()&&a.m===d.getMinutes()&&a.g.indexOf(gi)>=0&&ultimoScatto!==key+'-'+i){ ultimoScatto=key+'-'+i; rvAvvia(i,0); return; } }
},1000);

/* blocchi della sotto-pagina dopo il Sigillo: «Il tuo obiettivo» e «La tua galleria» non più modificabili */
document.addEventListener('click',function(e){ if(CICLO.sigillato && e.target.closest('#galleria [data-slot],#galleria [data-del]')){ e.stopPropagation(); e.preventDefault(); } },true);

function applicaCiclo(){
  var sig=!!CICLO.sigillato; document.body.classList.toggle('sig',sig);
  try{ if(window.KairosNative&&KairosNative.pallino) KairosNative.pallino(sig); }catch(e){}
  $('#ta').readOnly=sig;
  var menu=$('#home .menu'), rz=$('#rz');
  ['fidati','sveglia'].forEach(function(n){ var b=menu.querySelector('[data-go='+n+']'); if(b) b.remove(); });
  var fm=rz.querySelector('.fm'); if(fm) fm.remove();
  if(!sig) return;
  var bf=document.createElement('button'); bf.className='voce'; bf.setAttribute('data-go','fidati'); bf.textContent='Fidati di me';
  var bs=document.createElement('button'); bs.className='voce'; bs.setAttribute('data-go','sveglia'); bs.textContent='Sveglia + Soglia del Sonno';
  menu.appendChild(bf); menu.appendChild(bs);
  bf.classList.toggle('lucc',!CICLO.fidati);                       /* fase 1: Luccichio su «Fidati di me» */
  bs.classList.toggle('lucc',CICLO.fidati && !CICLO.sveglia);      /* fase 2: passa a «Sveglia + Soglia del Sonno» */
  bs.classList.toggle('spenta',!CICLO.fidati); if(!CICLO.fidati) bs.setAttribute('aria-disabled','true');   /* visibile ma spenta finché non si è letto «Fidati di me» */
  if(CICLO.frase){ var d=document.createElement('div'); d.className='fm'; d.textContent=CICLO.frase; rz.appendChild(d); rz.removeAttribute('aria-hidden'); }
}
document.addEventListener('click',function(e){
  if(!CICLO.sigillato) return;
  var g=e.target.closest('[data-go]'); if(!g) return; var n=g.getAttribute('data-go');
  if(n==='fidati' && !CICLO.fidati){ CICLO.fidati=true; salvaCiclo(); setTimeout(applicaCiclo,300); }
  if(n==='sveglia' && CICLO.fidati && !CICLO.sveglia){ CICLO.sveglia=true; salvaCiclo(); setTimeout(applicaCiclo,300); }
},true);

/* ================= sfondo di blocco: collage foto + POV (spec 4.1) ================= */
function bB64(b){ return new Promise(function(res,rej){ var r=new FileReader(); r.onload=function(){res(String(r.result).split(',')[1])}; r.onerror=function(){rej(new Error('lettura'))}; r.readAsDataURL(b); }); }
function bIds(){ var f=K.foto(); return ['b0','b1','b2'].filter(function(i){return f[i]}); }
function bloccoIdx(){
  var n=bIds().length; if(n<2) return 0; var per=(n===2?7:5);
  var g=Math.floor((Date.now()-(CICLO.ts||Date.now()))/86400000); g=Math.max(0,Math.min(13,g));
  return Math.min(n-1,Math.floor(g/per));
}
function coloreContorno(pb){
  var fb='rgba(227,233,239,.85)';
  try{
    var c=canvas(24,24), g=c.getContext('2d'); g.drawImage(pb,0,0,24,24); var d=g.getImageData(0,0,24,24).data, a=[];
    for(var i=0;i<d.length;i+=4) a.push([0.3*d[i]+0.59*d[i+1]+0.11*d[i+2],d[i],d[i+1],d[i+2]]);
    a.sort(function(x,y){return y[0]-x[0]}); var n=Math.max(1,Math.round(a.length*.3)), r=0,gg=0,b=0;
    for(var j=0;j<n;j++){ r+=a[j][1]; gg+=a[j][2]; b+=a[j][3]; } r/=n; gg/=n; b/=n;
    if(0.3*r+0.59*gg+0.11*b<50) return fb;
    var m=function(v){return Math.round(v+(255-v)*.4)}; return 'rgba('+m(r)+','+m(gg)+','+m(b)+',.88)';
  }catch(e){ return fb; }
}
function rrect(g,x,y,w,h,r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }
async function componiBlocco(idx){
  var ids=bIds(); if(!ids.length) throw new Error('nessuna foto per la schermata di blocco');
  var id=ids[Math.min(idx||0,ids.length-1)], f=K.foto()[id];
  var pv=await idbGet('pov'), povBlob=(pv&&pv.img)||prep.img; if(!povBlob) throw new Error('immagine POV non disponibile');
  var ar=window.K_geo.ar(), W=1080, H=Math.round(W/ar);
  var c=canvas(W,H), g=c.getContext('2d'); g.imageSmoothingQuality='high';
  var bm=await createImageBitmap(f.blob,{imageOrientation:'from-image'}), q=window.K_inq(id)||{k:1,ox:.5,oy:.5};
  var k=Math.max(1,q.k||1), sc=Math.max(W/bm.width,H/bm.height)*k, mx=(W/sc)/2/bm.width, my=(H/sc)/2/bm.height;
  var ox=Math.max(mx,Math.min(1-mx,q.ox==null?.5:q.ox)), oy=Math.max(my,Math.min(1-my,q.oy==null?.5:q.oy));
  g.fillStyle='#142130'; g.fillRect(0,0,W,H);
  g.drawImage(bm,W/2-ox*bm.width*sc,H/2-oy*bm.height*sc,bm.width*sc,bm.height*sc);
  var pb=await createImageBitmap(povBlob), gp=window.K_geo.pov(ar,pb.width/pb.height);
  var x=gp.l*W, y=gp.t*H, w=gp.w*W, h=gp.h*H, r=.03*W, s2=Math.max(w/pb.width,h/pb.height);
  g.save(); rrect(g,x,y,w,h,r); g.clip(); g.drawImage(pb,x+w/2-pb.width*s2/2,y+h/2-pb.height*s2/2,pb.width*s2,pb.height*s2); g.restore();
  g.save(); g.lineWidth=3; g.strokeStyle=coloreContorno(pb); rrect(g,x+1.5,y+1.5,w-3,h-3,r-1.5); g.stroke(); g.restore();
  return await canvasBlob(c);
}
var bloccoBusy=false;
function bStato(t){ var e=$('#gbs'); if(e) e.textContent=t; LOG('sfondo blocco: '+t); }
async function aggiornaBlocco(forza){
  if(bloccoBusy||!CICLO.sigillato) return; if(!window.KairosNative||!KairosNative.impostaBlocco) return;
  var idx=bloccoIdx(), f=K.foto(), fi=bIds().map(function(i){var q=window.K_inq(i)||{};return i+f[i].blob.size+'_'+q.k+'_'+q.ox+'_'+q.oy}).join(',')+'|'+idx;
  var st=null; try{st=JSON.parse(localStorage.getItem('kairos_blocco')||'null')}catch(e){}
  if(!forza && st && st.ok && st.f===fi && (st.c||!KairosNative.salvaCollage)) return;
  bloccoBusy=true;
  try{
    var b=await componiBlocco(idx), b64=await bB64(b), r=KairosNative.impostaBlocco(b64);
    try{ if(KairosNative.salvaCollage&&KairosNative.programmaSfondo){ var nf=bIds().length; KairosNative.salvaCollage(idx,b64);
      for(var j=0;j<nf;j++){ if(j!==idx){ var bj=await componiBlocco(j); KairosNative.salvaCollage(j,await bB64(bj)); } }
      KairosNative.programmaSfondo(CICLO.ts||Date.now(),nf); } }catch(e){ LOG('collage: '+e.message); }
    try{localStorage.setItem('kairos_blocco',JSON.stringify({f:fi,ok:r==='ok',r:r,c:(KairosNative.salvaCollage?1:0),ts:Date.now()}))}catch(e){}
    bStato('impostazione: '+r+' (foto '+(idx+1)+')');
  }catch(e){ bStato('errore: '+e.message); }
  bloccoBusy=false;
}
document.addEventListener('visibilitychange',function(){ if(!document.hidden) aggiornaBlocco(false); });

function resetCiclo(){ CICLO={sigillato:false,frase:'',fidati:false,sveglia:false}; try{localStorage.removeItem('kairos_ciclo');localStorage.removeItem('kairos_sigillo_ultima');localStorage.removeItem('kairos_blocco');if(window.KairosNative&&KairosNative.svuotaBlocco) KairosNative.svuotaBlocco(); if(window.KairosNative&&KairosNative.programmaSfondo) KairosNative.programmaSfondo(0,0)}catch(e){} idbPut('pov',null); applicaCiclo(); }
var reset0=K.reset; K.reset=function(){ resetCiclo(); reset0(); };
applicaCiclo();
if(CICLO.sigillato) setTimeout(function(){ aggiornaBlocco(false); },2500);
/* permessi: tutti alla prima apertura, appena si arriva alla home */
(function(){ if(!(window.KairosNative&&KairosNative.chiediPermessi)) return; var n=0, iv=setInterval(function(){ var h=document.getElementById('home'); n++; if(n>240){ clearInterval(iv); return; }
  if(h&&!h.classList.contains('splash')&&h.offsetParent!==null){ clearInterval(iv); setTimeout(function(){ try{ KairosNative.chiediPermessi(); }catch(e){} },1200); } },500); })();

window.GZ={dbg:function(){return JSON.stringify({ring:RG&&{n:RG.n,suona:!!RG.s},snz:SNZ&&{n:SNZ.n,tra:Math.round((SNZ.t-Date.now())/1000)},sv:SV,notte:{on:!!NS,pausa:NS&&NS.pausa,ctx:AU&&AU.state,t:AU&&+AU.currentTime.toFixed(2),buf:Object.keys(NB)},S:!!S,t:S&&+(S.ctx.currentTime-S.T0).toFixed(1),riv:S&&S.riv,tR:S&&S.tR,st:prep.stato,cs:S&&S.ctx.state,sealed:S&&S.sealed,popup:S&&S.popup,ciclo:CICLO,log:rlog})},
  aggiorna:function(t){ if(CICLO.sigillato) return; return aggiorna(t); },avvia:avvia,pannello:pannello,chiave:function(){return !!G.key},
  attivo:function(){return attivo},
  indietro:function(){ if(!S) return; try{history.pushState({n:9},'')}catch(e){} apriPopup(); }};
})();
