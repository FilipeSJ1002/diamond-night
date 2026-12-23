// Palito Fúria — briga de bonecos de palito desenhados a nanquim (jogo que um amigo da turma mandou, adaptado para
// rodar dentro do Diamond Night). Este módulo é o jogo em si: monta canvas, HUD e controles dentro de `root`
// e conta para o app quando uma tentativa começa, como está indo e como terminou.
// opts: { muted(), mode() -> 'play' | 'practice' | null, onBegin(practice), onStart(), onLive(stats), onEnd(stats), onOver() }
const MARKUP = `<canvas class="pf-c"></canvas>
<div class="pf-hud">
  <div><div class="pf-wave">Onda 1</div><div class="pf-hpWrap"><div class="pf-ghost pf-hpG"></div><div class="pf-fill pf-hp"></div></div><div class="pf-wpn"><span class="pf-wpnName">Mãos</span><div class="pf-wpnBar hidden"><i class="pf-wpnFill"></i></div></div><div class="pf-fury"></div></div>
  <div><div class="pf-score">0</div><div class="pf-best">recorde 0</div><div class="pf-lvl"></div><div class="pf-pos"></div></div>
</div>
<div class="pf-mission hidden"></div>
<div class="pf-boss"><div class="pf-bossName"><b>LÂMINA</b>, mestre das duas adagas</div><div class="pf-bossWrap"><div class="pf-ghost pf-bG"></div><div class="pf-fill pf-bF"></div><i></i></div></div>
<div class="pf-lb pf-lbT"></div><div class="pf-lb pf-lbB"></div>
<div class="pf-name"><h2>LÂMINA</h2><p>mestre das duas adagas</p></div>
<div class="pf-flash"></div>
<div class="pf-banner"></div>
<div class="pf-ticker" aria-live="polite"></div>
<div class="pf-zone pf-zl"><div class="pf-joy"><div class="pf-knob"></div></div></div>
<div class="pf-zone pf-zr"><div class="pf-hint">toque = combo<br>↓ + bater = rasteira<br>no ar = voadora<br>anel cheio = especial</div><div class="pf-atk">BATER</div></div>
<div class="pf-overlay"><div class="pf-card">
  <h1 class="pf-title">Palito <span>Fúria</span></h1>
  <p class="pf-msg">Atravesse a cidade. A cada onda chegam mais bonecos ao mesmo tempo, até ficar 1 contra 8. Pegue armas pelo caminho, cumpra missões e encare o chefe no fim.</p>
  <p class="pf-small pf-msg2">Joystick na esquerda pra andar e pular. Botão na direita pra bater: toques seguidos viram combo. Teclado: setas ou WASD e Espaço/Z.</p>
  <div class="pf-extra"></div>
  <div class="pf-btns"><button class="pf-btn" type="button">Lutar</button></div>
</div></div>`;

export function createPalito(root, opts = {}) {
root.innerHTML = MARKUP;
const $ = id => root.querySelector('.pf-' + id);

const cv=$('c'),ctx=cv.getContext('2d');
let W,H,S,DPR;
function resize(){DPR=Math.min(3,devicePixelRatio||1);W=Math.max(1,root.clientWidth);H=Math.max(1,root.clientHeight);cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);S=Math.min(H/6.6,W/5.4);homeJoy();}
const ro=new ResizeObserver(()=>{if(!dead)resize();});ro.observe(root);

// ---------- som ----------
let AC=null,MG=null,NB=null,music=null;const muted=()=>!!(opts.muted&&opts.muted());
function initAudio(){if(AC)return;try{AC=new(window.AudioContext||window.webkitAudioContext)();MG=AC.createGain();MG.gain.value=.55;MG.connect(AC.destination);
  NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}catch(e){AC=null;}}
function env(g,t,a,v,dec){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.001,t+a+dec);}
function tone(type,f0,f1,dur,v,t){const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);env(g,t,.005,v,dur);o.connect(g);g.connect(MG);o.start(t);o.stop(t+dur+.05);}
function noise(ft,f0,f1,dur,v,t,q){const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),g=AC.createGain();s.buffer=NB;fl.type=ft;fl.Q.value=q||1;fl.frequency.setValueAtTime(f0,t);fl.frequency.exponentialRampToValueAtTime(f1,t+dur);env(g,t,.004,v,dur);s.connect(fl);fl.connect(g);g.connect(MG);s.start(t,Math.random()*.5);s.stop(t+dur+.05);}
function sfx(k,v=1){if(!AC||muted())return;const t=AC.currentTime;
  if(k==='hit'){tone('sine',150,50,.13,.55*v,t);noise('lowpass',1500,300,.08,.35*v,t);}
  else if(k==='heavy'){tone('sine',110,32,.3,.85*v,t);noise('lowpass',900,120,.22,.5*v,t);}
  else if(k==='whoosh'){noise('bandpass',500,2200,.14,.16*v,t,2);}
  else if(k==='slash'){noise('highpass',2500,6000,.12,.22*v,t);tone('triangle',2400,1400,.12,.05*v,t);}
  else if(k==='clang'){tone('triangle',1250,1180,.45,.18*v,t);tone('triangle',1830,1790,.35,.12*v,t);noise('highpass',4000,7000,.05,.2*v,t);}
  else if(k==='boom'){tone('sine',60,28,.9,1*v,t);noise('lowpass',400,60,.7,.6*v,t);}
  else if(k==='drum'){tone('sine',85,42,.35,.7*v,t);}
  else if(k==='roar'){tone('sawtooth',95,55,1.1,.22*v,t);tone('sawtooth',97,58,1.1,.18*v,t);noise('lowpass',700,150,1,.4*v,t);}
  else if(k==='step'){noise('lowpass',300,100,.05,.12*v,t);}
}
function startMusic(){if(!AC||music)return;let n=0;const drone=AC.createOscillator(),dg=AC.createGain(),lp=AC.createBiquadFilter();drone.type='sawtooth';drone.frequency.value=55;lp.type='lowpass';lp.frequency.value=220;dg.gain.value=muted()?0:.05;drone.connect(lp);lp.connect(dg);dg.connect(MG);drone.start();
  music={drone,dg,id:setInterval(()=>{if(music)music.dg.gain.value=muted()?0:.05;if(!AC||muted())return;const rage=boss&&boss.rage,pat=rage?[1,0,1,1,0,1,1,0]:[1,0,0,1,0,0,1,0],t=AC.currentTime;
    if(pat[n%8])tone('sine',rage?95:80,40,.3,.55,t);if(n%2===1)noise('highpass',6000,8000,.03,.06,t);if(n%8===4)noise('bandpass',900,600,.12,.25,t,3);n++;},(60/(boss&&boss.rage?132:104))/2*1000)};}
function stopMusic(){if(!music)return;clearInterval(music.id);try{music.dg.gain.linearRampToValueAtTime(0,AC.currentTime+.5);music.drone.stop(AC.currentTime+.6);}catch(e){}music=null;}

// ---------- papel ----------
const paper=document.createElement('canvas');paper.width=paper.height=320;
{const p=paper.getContext('2d');p.fillStyle='#f2ead9';p.fillRect(0,0,320,320);
 const im=p.getImageData(0,0,320,320),d=im.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*14;d[i]+=n;d[i+1]+=n;d[i+2]+=n*0.8;}p.putImageData(im,0,0);
 p.strokeStyle='rgba(120,100,70,.07)';for(let i=0;i<90;i++){p.lineWidth=Math.random()*1.2;p.beginPath();const x=Math.random()*320,y=Math.random()*320,a=Math.random()*6.3,l=4+Math.random()*16;p.moveTo(x,y);p.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);p.stroke();}}
let paperPat=null;

// ---------- golpes ----------
const G=-24,TAU=Math.PI*2,FINAL=7;
const STANCE={lean:.08,hy:-.06,t1:.42,s1:-.02,t2:-.22,s2:-.52,u1:.55,f1:2.55,u2:.25,f2:2.35,rot:0};
const A={
 jab:  {dur:.27,wind:.22,act:[.22,.55],rec:.6,cancel:.42,limb:'h1',dmg:7,knock:[2.2,0],lunge:2.4,p0:{u1:.15,f1:2.95,lean:-.06},p1:{u1:1.56,f1:1.57,lean:.2,t2:-.42,s2:-.6}},
 cross:{dur:.3,wind:.22,act:[.22,.55],rec:.62,cancel:.45,limb:'h2',dmg:9,knock:[3,0],lunge:3,p0:{u2:-.25,f2:2.6,lean:-.12},p1:{u2:1.6,f2:1.57,lean:.34,t2:-.55,s2:-.75,u1:.25,f1:2.6}},
 kick: {dur:.42,wind:.32,act:[.32,.6],rec:.66,cancel:.52,limb:'f1',dmg:12,knock:[4.2,1.2],lunge:2.2,p0:{t1:1.4,s1:-.25,lean:-.1},p1:{t1:1.62,s1:1.72,lean:-.44,t2:-.06,s2:-.04,u1:-.35,f1:.45,u2:-.65,f2:.1}},
 spin: {dur:.6,wind:.3,act:[.3,.58],rec:.72,cancel:1,limb:'f2',dmg:18,knock:[7.5,5.5],lunge:3.6,word:'KRAK!',p0:{t2:-.95,s2:-1.5,lean:.38,u1:.9,f1:1.3,u2:.2,f2:1.2},p1:{t2:1.78,s2:1.84,t1:-.12,s1:-.12,lean:-.58,u1:-.65,f1:-.2,u2:-.45,f2:.25}},
 sweep:{dur:.5,wind:.24,act:[.24,.6],rec:.72,cancel:1,limb:'f1',dmg:9,knock:[1.6,7.6],lunge:1.8,word:'VUPT!',p0:{hy:-.42,t1:.95,s1:-1.25,t2:.9,s2:-1.35,lean:.32},p1:{hy:-.46,t1:1.52,s1:1.62,t2:.85,s2:-1.45,lean:-.12,u2:-.95,f2:-.6,u1:.9,f1:1.9}},
 air:  {dur:.6,wind:.14,act:[.14,1],rec:1.1,cancel:1,limb:'f1',dmg:15,knock:[6.5,2.6],air:true,word:'POW!',p0:{t1:1.25,s1:-.35,t2:.3,s2:-1.1},p1:{t1:1.08,s1:1.12,t2:-.25,s2:-1.25,lean:-.28,u1:-.45,f1:.3,u2:-.95,f2:-.3}},
 // bastão
 s1:{dur:.32,wind:.24,act:[.24,.58],rec:.62,cancel:.46,limb:'staff',dmg:12,knock:[3.4,.6],lunge:2.4,sw:1,p0:{u1:-.35,f1:-.7,u2:-.1,f2:-.4,lean:-.12},p1:{u1:1.35,f1:2.05,u2:1.1,f2:1.7,lean:.25,t2:-.45,s2:-.65}},
 s2:{dur:.34,wind:.22,act:[.22,.58],rec:.64,cancel:.48,limb:'staff',dmg:13,knock:[3.8,.4],lunge:2.6,sw:1,p0:{u1:1.9,f1:2.9,u2:1.6,f2:2.6,lean:-.1},p1:{u1:1.25,f1:.75,u2:1,f2:.6,lean:.32,hy:-.1}},
 s3:{dur:.36,wind:.3,act:[.3,.6],rec:.66,cancel:.52,limb:'staff',dmg:15,knock:[5.5,.3],lunge:4.6,p0:{u1:-.15,f1:1.57,u2:-.4,f2:1.57,lean:-.2,t2:-.1},p1:{u1:1.57,f1:1.57,u2:1.35,f2:1.57,lean:.42,t2:-.6,s2:-.8,t1:.7,s1:.2}},
 s4:{dur:.62,wind:.36,act:[.36,.6],rec:.74,cancel:1,limb:'staff',dmg:24,knock:[4.5,6.5],lunge:3,word:'CRAC!',slam:true,sw:1,p0:{u1:2.9,f1:3.05,u2:2.7,f2:3,lean:-.28,hy:.04},p1:{u1:1.3,f1:.55,u2:1.1,f2:.5,lean:.48,hy:-.2,t1:.8,s1:.1}},
 sSweep:{dur:.5,wind:.24,act:[.24,.62],rec:.72,cancel:1,limb:'staff',dmg:11,knock:[1.8,8],lunge:1.6,word:'VUPT!',sw:1,p0:{hy:-.4,t1:.95,s1:-1.25,t2:.9,s2:-1.35,lean:.32,u1:-.5,f1:-1.5,u2:-.3,f2:-1.2},p1:{hy:-.44,t1:.95,s1:-1.25,t2:.9,s2:-1.35,lean:.4,u1:1.3,f1:1.75,u2:1.1,f2:1.6}},
 sAir:{dur:.6,wind:.14,act:[.14,1],rec:1.1,cancel:1,limb:'staff',dmg:18,knock:[5,4],air:true,word:'POW!',sw:1,p0:{u1:2.7,f1:3.05,u2:2.5,f2:3,t1:1.2,s1:-.4,t2:.4,s2:-1},p1:{u1:1.2,f1:.6,u2:1,f2:.5,t1:1,s1:-.2,t2:.2,s2:-1.1,lean:.3}},
 // capangas
 ePunch:{dur:.72,wind:.52,act:[.52,.7],rec:.74,limb:'h1',dmg:7,knock:[3,0],lunge:2.2,p0:{u1:.05,f1:2.95,lean:-.14,u2:-.2,f2:1.5},p1:{u1:1.56,f1:1.57,lean:.22}},
 eJab: {dur:.48,wind:.55,act:[.55,.75],rec:.78,limb:'h1',dmg:5,knock:[2.2,0],lunge:3,p0:{u1:.1,f1:2.9,lean:-.1},p1:{u1:1.56,f1:1.57,lean:.2}},
 eHeavy:{dur:1.05,wind:.6,act:[.6,.8],rec:.84,limb:'f1',dmg:14,knock:[7,3.5],lunge:2.6,p0:{t1:1.25,s1:-.45,lean:-.22,u1:-.2,f1:.7},p1:{t1:1.62,s1:1.74,lean:-.38,t2:-.05,s2:-.05}},
 // chefe
 bS1:{dur:.5,wind:.46,act:[.46,.66],rec:.72,limb:'d1',dmg:10,knock:[2.6,0],lunge:3.2,snd:'slash',p0:{u1:-.4,f1:2.9,lean:-.18,u2:.5,f2:2.3},p1:{u1:1.45,f1:1.05,lean:.32,u2:.2,f2:1.8}},
 bS2:{dur:.46,wind:.42,act:[.42,.64],rec:.7,limb:'d2',dmg:10,knock:[2.6,.4],lunge:3.2,snd:'slash',p0:{u2:-.5,f2:-.9,lean:-.1,u1:.4,f1:2.5},p1:{u2:1.75,f2:2.65,lean:.28,u1:.2,f1:2.2}},
 bS3:{dur:.7,wind:.5,act:[.5,.7],rec:.76,limb:'d1',dmg:14,knock:[5,3],lunge:4.6,snd:'slash',word:'ZING!',p0:{u1:2.85,f1:3.05,u2:2.65,f2:3.05,lean:-.28,hy:.03},p1:{u1:1.3,f1:.8,u2:1.1,f2:.7,lean:.48,hy:-.16}},
 bDash:{dur:1.05,wind:.46,act:[.46,.74],rec:.82,limb:'d1',dmg:16,knock:[6,2.2],dash:15.5,snd:'slash',word:'SHHK!',p0:{hy:-.32,lean:.5,u1:-.7,f1:-.4,u2:-.9,f2:-.6,t1:.95,s1:-.35,t2:-.6,s2:-.95},p1:{lean:.62,u1:1.5,f1:1.6,u2:1.3,f2:1.45,hy:-.2,t1:.7,s1:-.2,t2:-.8,s2:-.6}},
 bLeap:{dur:3,wind:.13,act:[.13,1],rec:1.1,limb:'',dmg:15,knock:[4,6],leap:true,p0:{hy:-.38,t1:1,s1:-.45,t2:.6,s2:-1.05,lean:.35,u1:-.6,f1:-.3,u2:-.8,f2:-.5},p1:{t1:1.15,s1:-.45,t2:.3,s2:-1.15,u1:2.85,f1:3.05,u2:2.7,f2:3.05,lean:.18}},
 bThrow:{dur:.95,wind:.5,act:[.5,.6],rec:.7,limb:'',dmg:0,knock:[0,0],thr:true,p0:{u1:-.6,f1:2.7,u2:-.8,f2:2.5,lean:-.25},p1:{u1:1.57,f1:1.57,u2:1.4,f2:1.6,lean:.32}},
 bFlip:{dur:3,wind:.06,act:[.06,1],rec:1.1,limb:'',dmg:0,knock:[0,0],flip:true,p0:{hy:-.3,t1:1,s1:-.45,t2:.6,s2:-1.05},p1:{t1:1.35,s1:-.6,t2:1.15,s2:-.8,u1:.9,f1:2.1,u2:.6,f2:1.8}}
};
const CHAIN=['jab','cross','kick','spin'],SCHAIN=['s1','s2','s3','s4'];
A.tornado={dur:1.05,wind:.1,act:[.1,.9],rec:.95,cancel:1,limb:'',dmg:11,knock:[4,3],tornado:true,p0:{hy:-.25,lean:.25,u1:-.5,f1:-.3,u2:-.6,f2:-.4},p1:{u1:1.57,f1:1.57,u2:1.57,f2:1.57,lean:0,hy:-.05,t1:.35,s1:.1,t2:-.35,s2:-.1}};
A.eSwing={dur:.85,wind:.55,act:[.55,.76],rec:.8,limb:'staff',dmg:10,knock:[4,1],lunge:2.2,p0:{u1:-.35,f1:-.7,u2:-.1,f2:-.4,lean:-.15},p1:{u1:1.35,f1:2.05,u2:1.1,f2:1.7,lean:.25}};
const WEAPONS={
 bastao:{name:'Bastão',len:1.05,back:.6,dmg:1,spd:1,kb:1,uses:45,chain:SCHAIN},
 espada:{name:'Espada',len:1,back:.2,dmg:1.35,spd:1.3,kb:.8,uses:32,chain:SCHAIN,snd:'slash'},
 marreta:{name:'Marreta',len:.95,back:.25,dmg:1.9,spd:.72,kb:1.6,uses:20,chain:['s1','s4','s2','s4'],shock:true},
 nunchaku:{name:'Nunchaku',len:.62,back:0,dmg:.8,spd:1.65,kb:.75,uses:70,chain:['s1','s2','s1','s2','s3','s4']},
 taco:{name:'Taco',len:.9,back:.15,dmg:1.1,spd:1.1,kb:1.2,uses:26,chain:SCHAIN}
};
const DROPS=['espada','marreta','nunchaku','bastao','taco'];
const MODS={normal:'',rapidos:'onda de rápidos',pesados:'brutamontes à solta',armados:'eles vieram armados',escuro:'apagaram as luzes'};
const TYPES={
 grunt:{hp:30,sp:2.6,sc:1,ink:'#4b453f',lw:.085,atk:'ePunch',cd:[.7,1.3],reach:.95},
 quick:{hp:18,sp:3.8,sc:.9,ink:'#6e665d',lw:.07,atk:'eJab',cd:[.45,.9],reach:.9},
 brute:{hp:95,sp:1.8,sc:1.32,ink:'#211d1a',lw:.12,atk:'eHeavy',cd:[1.2,1.8],reach:1.35,armor:true},
 boss:{hp:650,sp:2.8,sc:1.12,ink:'#0b0908',lw:.1,reach:1.3}
};
const WORDS=['POW!','BAM!','TUM!','PÁ!'];

// ---------- estado ----------
let P,foes,parts,stains,fx,words,projs,ghosts,kills,best=0,combo=0,comboT=0,comboPop=0,maxCombo=0,wave=0,queue=[],spawnT=0,tokens=0,camX=0,shakeT=0,shakeA=0,zoom=0,stop=0,slow=0,slowT=0,state='menu',time=0,atkBuf=0,lastEnd=-9,chainI=0,jumpLatch=false,overT=0;
let items=[],score=0,mission=null,mod='normal',mLast=-1,phase='waves',staff=null,boss=null,cineT=0,dark=0,darkT=0,winT=0,camLock=null,ghostT=0;
try{best=+localStorage.getItem('palito_best2')||0}catch(e){}
let practice=false,liveT=0,raf=0,dead=false;
const inp={jx:0,jy:0,kx:0,ky:0};

function mk(o){return Object.assign({x:0,y:0,vx:0,vy:0,dir:1,hp:100,max:100,sc:1,st:'idle',a:null,at:0,hurtT:0,inv:0,air:false,ph:0,pose:{...STANCE},hit:new Set(),trail:[],spin:0,spinV:0,ink:'#141210',lw:.09,acted:false},o);}
function mkScarf(n,x){return Array.from({length:n},(_,i)=>({x:x-.15-i*.09,y:1.75,px:x-.15-i*.09,py:1.75}));}
function reset(){
  P=mk({hp:100,max:100,airUsed:false,weapon:null,wUses:0,sp:0,fury:0});items=[];score=0;mission=null;mod='normal';P.scarf=mkScarf(9,0);P.scarfCol='#d7261e';
  foes=[];parts=[];stains=[];fx=[];words=[];projs=[];ghosts=[];kills=0;combo=0;comboT=0;maxCombo=0;wave=0;queue=[];tokens=0;camX=0;atkBuf=0;chainI=0;overT=0;
  phase='waves';staff=null;boss=null;dark=0;darkT=0;winT=0;camLock=null;slow=0;slowT=0;stop=0;
  root.classList.remove('cine');$('boss').classList.remove('on','rage');stopMusic();
}
function cap(w){return Math.min(8,w+1);}
function nextWave(){
  wave++;const c=cap(wave),n=c+4+Math.floor(wave*1.5);queue=[];
  const ks=Object.keys(MODS);mod=wave<2||wave===FINAL?'normal':ks[1+Math.floor(Math.random()*(ks.length-1))];
  for(let i=0;i<n;i++){let t=wave>=3&&i%4===3?'brute':(wave>=2&&i%3===1?'quick':'grunt');if(mod==='rapidos'&&i%4)t='quick';if(mod==='pesados'&&i%2)t='brute';queue.push(t);}
  darkT=mod==='escuro'?.42:0;newMission();
  if(wave%5===0)queue.push('brute');
  spawnT=.35;if(wave>1)P.hp=Math.min(P.max,P.hp+25);
  if(wave===FINAL)banner('1 contra 8!','aguente firme');else banner('Onda '+wave,MODS[mod]||((wave>1?'+25 de vida · ':'')+'até '+c+' de uma vez'));
  hud(true);
}
function spawn(type){
  const T=TYPES[type],side=wave>=4?(Math.random()<.5?1:-1):(Math.random()<.72?1:-1);
  const armed=type!=='brute'&&wave>=2&&Math.random()<(mod==='armados'?.8:.2);const k=kills,m={weapon:armed?(wave>=4&&Math.random()<.35?'espada':'taco'):null,hpMul:Math.min(3,1+k*.03),dmgMul:Math.min(2.2,1+k*.02),spMul:Math.min(1.45,1+k*.008),atkSpd:Math.min(1.6,1+k*.01),cdMul:1/(1+k*.02)};
  foes.push(mk({type,entering:true,...m,x:camX+side*(W/S/2+.4+Math.random()*.6),dir:-side,hp:Math.round(T.hp*m.hpMul),max:Math.round(T.hp*m.hpMul),sc:T.sc,ink:T.ink,lw:T.lw,cd:.2+Math.random()*.4,tok:false,slot:Math.random()}));
}
let hpShown=-1,bossShown=-1;
function hud(force){
  if(force||Math.round(P.hp)!==hpShown){hpShown=Math.round(P.hp);const w=Math.max(0,P.hp)/P.max*100+'%';$('hp').style.width=w;$('hpG').style.width=w;}
  if(boss&&Math.round(boss.hp)!==bossShown){bossShown=Math.round(boss.hp);const w=Math.max(0,boss.hp)/boss.max*100+'%';$('bF').style.width=w;$('bG').style.width=w;}
  $('score').textContent=score.toLocaleString('pt-BR');$('wave').textContent=phase==='waves'?(wave===FINAL?'1 contra 8':'Onda '+wave):'Chefe';$('best').textContent='recorde '+Math.max(best,score).toLocaleString('pt-BR');$('lvl').textContent=kills+' no chão'+(phase==='waves'&&kills?' · inimigos +'+Math.round(Math.min(200,kills*3))+'%':'');
  const wn=P.weapon?WEAPONS[P.weapon].name:'Mãos';if($('wpnName').textContent!==wn)$('wpnName').textContent=wn;$('wpnBar').classList.toggle('hidden',!P.weapon||!isFinite(P.wUses));if(P.weapon&&isFinite(P.wUses))$('wpnFill').style.width=P.wUses/WEAPONS[P.weapon].uses*100+'%';
  $('fury').textContent=P.fury>0?'FÚRIA '+Math.ceil(P.fury)+'s':'';
  const atk=$('atk');atk.style.setProperty('--sp',P.sp);const sp=P.sp>=100;if(sp!==atk.classList.contains('sp')){atk.classList.toggle('sp',sp);atk.textContent=sp?'ESPECIAL':'BATER';}
}
function banner(t,sub){const b=$('banner');b.innerHTML='';b.append(t);if(sub){const s=document.createElement('small');s.textContent=sub;b.append(s);}b.classList.remove('show');void b.offsetWidth;b.classList.add('show');}

// ---------- poses ----------
function target(f){
  const t=time,T={...STANCE};
  const br=Math.sin(t*3.2+f.x)*.03;T.hy+=br*.5;T.u1+=br;T.u2+=br;
  if(f.isBoss)Object.assign(T,{lean:.22,hy:-.14,u1:.75,f1:2.3,u2:.2,f2:1.95,t1:.55,s1:-.05,t2:-.35,s2:-.65});
  let free=false;
  if(f.st==='atk'){const a=f.a,k=f.at/a.dur;Object.assign(T,k<a.wind?a.p0:(k<a.rec?a.p1:{}));if((a.air||a.leap||a.flip)&&k>=a.rec)Object.assign(T,a.p1);}
  else if(f.st==='hurt'){Object.assign(T,{lean:-.45,hy:-.08,u1:-.5,f1:.3,u2:-.95,f2:-.1,t1:.3,s1:0,t2:-.45,s2:-.3});if(f.air)Object.assign(T,{t1:.9,s1:.2,t2:-.6,s2:-.4,u1:-1.6,f1:-1.2,u2:2.2,f2:2.6});}
  else if(f.st==='down')Object.assign(T,{hy:-.32,t1:1,s1:-.4,t2:.6,s2:-1,lean:-.1,u1:.2,f1:1.2});
  else if(f.st==='taunt'){Object.assign(T,{lean:-.1,hy:-.05,u1:2.4+Math.sin(t*8)*.2,f1:2.9,u2:-.3,f2:.2});}
  else if(f.air){free=true;Object.assign(T,f.vy>0?{t1:1.15,s1:-.35,t2:.25,s2:-1.15,lean:.12,u1:1.15,f1:2.2,u2:-.65,f2:.15}:{t1:.55,s1:.15,t2:-.15,s2:-.25,lean:0,u1:1.45,f1:1.9,u2:-.95,f2:-.35});}
  else if(f.crouch){free=true;Object.assign(T,{hy:-.3,t1:1,s1:-.45,t2:.6,s2:-1.05,lean:.28,u1:.8,f1:2.3});}
  else if(Math.abs(f.vx)>.35){free=true;
    const p=f.ph,s=Math.min(1,Math.abs(f.vx)/3.4),sw=q=>{const th=Math.sin(q)*.72*s;return[th,th-.2-.9*s*Math.max(0,Math.sin(q+Math.PI*.6))];};
    const[a1,b1]=sw(p),[a2,b2]=sw(p+Math.PI);
    Object.assign(T,{lean:.12+.2*s,hy:-.05+Math.abs(Math.cos(p))*.06*s,t1:a1,s1:b1,t2:a2,s2:b2,u1:-Math.sin(p)*.85*s+.3,f1:-Math.sin(p)*.85*s+1.6,u2:Math.sin(p)*.85*s+.1,f2:Math.sin(p)*.85*s+1.4});
    if(f.isBoss)Object.assign(T,{u1:.6,f1:2.1,u2:.1,f2:1.8,lean:.4});
  }else free=true;
  if(free&&f.weapon)Object.assign(T,{u1:.55,f1:2.25,u2:.8,f2:1.95});
  return T;
}
function animate(f,dt){
  const T=target(f),r=1-Math.exp(-dt*(f.st==='atk'?34:16));
  for(const k in T)if(k!=='rot')f.pose[k]+=(T[k]-f.pose[k])*r;
  if(f.st==='hurt'&&f.air)f.pose.rot=f.spin;
  else if(f.st==='atk'&&f.a.tornado)f.pose.rot=-f.dir*TAU*3*Math.min(1,f.at/f.a.dur);
  else if(f.st==='atk'&&f.a.flip&&f.air)f.pose.rot=-f.dir*TAU*Math.min(1,f.flipT/.62);
  else if(f.st==='atk'&&f.a.leap&&f.air)f.pose.rot=-f.dir*Math.min(.5,f.flipT*.6);
  else f.pose.rot*=1-r;
}
function skel(f){
  const Q=f.pose,d=f.dir,s=f.sc,L=(j,a,l)=>[j[0]+Math.sin(a)*l*s*d,j[1]-Math.cos(a)*l*s];
  const hip=[f.x,f.y+(.95+Q.hy)*s],tor=Math.PI-Q.lean,neck=L(hip,tor,.56),head=L(hip,tor,.82);
  const k1=L(hip,Q.t1,.47),f1=L(k1,Q.s1,.47),k2=L(hip,Q.t2,.47),f2=L(k2,Q.s2,.47);
  const e1=L(neck,Q.u1,.31),h1=L(e1,Q.f1,.3),e2=L(neck,Q.u2,.31),h2=L(e2,Q.f2,.3);
  const o={head,neck,hip,k1,f1,k2,f2,e1,h1,e2,h2};
  if(Q.rot){const c=[hip[0],hip[1]+.2*s],cs=Math.cos(Q.rot),sn=Math.sin(Q.rot);for(const k in o){const p=o[k],x=p[0]-c[0],y=p[1]-c[1];o[k]=[c[0]+x*cs-y*sn,c[1]+x*sn+y*cs];}}
  return o;
}
function fdir(e,h){const dx=h[0]-e[0],dy=h[1]-e[1],d=Math.hypot(dx,dy)||1;return[dx/d,dy/d];}
function tipOf(f,k,limb){
  if(limb==='staff'){const v=fdir(k.e1,k.h1),l=WEAPONS[f.weapon]?.len||1.05;return[k.h1[0]+v[0]*l,k.h1[1]+v[1]*l];}
  if(limb==='d1'||limb==='d2'){const h=limb==='d1'?k.h1:k.h2,v=fdir(limb==='d1'?k.e1:k.e2,h);return[h[0]+v[0]*.5*f.sc,h[1]+v[1]*.5*f.sc];}
  return k[limb]||k.h1;
}
function midOf(f,k,limb){
  if(limb==='staff'){const v=fdir(k.e1,k.h1),l=(WEAPONS[f.weapon]?.len||1.05)*.5;return[k.h1[0]+v[0]*l,k.h1[1]+v[1]*l];}
  if(limb==='d1')return k.h1;if(limb==='d2')return k.h2;
  const j={h1:'e1',h2:'e2',f1:'k1',f2:'k2'}[limb]||'e1',t=k[limb]||k.h1;return[(k[j][0]+t[0])/2,(k[j][1]+t[1])/2];
}

// ---------- ragdoll ----------
const RK=['head','neck','hip','k1','f1','k2','f2','e1','h1','e2','h2'],RC=[[0,1],[1,2],[2,3],[3,4],[2,5],[5,6],[1,7],[7,8],[1,9],[9,10],[0,2]];
function ragdoll(f,ix,iy){
  const k=skel(f),h=1/120;
  f.rag={p:RK.map(n=>{const up=(k[n][1]-f.y)/2;const vx=f.vx+ix*(.6+up*.6)+(Math.random()-.5),vy=f.vy+iy*(.7+up*.5)+(Math.random()-.5);return{x:k[n][0],y:k[n][1],px:k[n][0]-vx*h,py:k[n][1]-vy*h};}),t:0};
  f.rag.len=RC.map(([a,b])=>Math.hypot(f.rag.p[a].x-f.rag.p[b].x,f.rag.p[a].y-f.rag.p[b].y));
  f.st='rag';if(f.tok){f.tok=false;tokens--;}
}
function stepRag(f,dt){
  const R=f.rag;R.t+=dt;
  for(const p of R.p){const vx=(p.x-p.px)*.998,vy=(p.y-p.py)*.998;p.px=p.x;p.py=p.y;p.x+=vx;p.y+=vy+G*dt*dt;}
  for(let it=0;it<6;it++){
    RC.forEach(([a,b],i)=>{const A=R.p[a],B=R.p[b],dx=B.x-A.x,dy=B.y-A.y,d=Math.hypot(dx,dy)||1e-4,df=(d-R.len[i])/d*.5;A.x+=dx*df;A.y+=dy*df;B.x-=dx*df;B.y-=dy*df;});
    R.p.forEach((p,i)=>{const r=i===0?.19*f.sc:.04;if(p.y<r){const vy=p.y-p.py;p.y=r;p.py=r+vy*.35;p.px=p.x-(p.x-p.px)*.75;}});
  }
}

// ---------- efeitos ----------
function inkBurst(x,y,dir,n,pow){for(let i=0;i<n;i++){const a=(Math.random()-.5)*1.6,sp=(2+Math.random()*5)*pow;parts.push({x,y,vx:Math.cos(a)*sp*dir,vy:Math.sin(a)*sp+2,r:.02+Math.random()*.06,t:2,k:'ink'});}}
function dust(x,n,pow){for(let i=0;i<n;i++)parts.push({x:x+(Math.random()-.5)*.5,y:.05,vx:(Math.random()-.5)*3*pow,vy:Math.random()*1.2*pow,r:.12+Math.random()*.15,t:.6,k:'dust'});}
function sparks(x,y,n){for(let i=0;i<n;i++){const a=Math.random()*TAU,sp=3+Math.random()*6;parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp+2,r:.03,t:.35,k:'spark'});}}
function shake(a,t){shakeA=Math.max(shakeA,a);shakeT=Math.max(shakeT,t);}
function word(x,y,txt,big,col){words.push({x,y,txt,t:.8,rot:(Math.random()-.5)*.4,big,col});}

function hit(att,v,a,tip){
  a={...a,knock:[a.knock[0]*(att.kbMul||1),a.knock[1]*(att.kbMul||1)]};
  const dmg=Math.round(a.dmg*(att.dmgMul||1));v.hp-=dmg;const big=dmg>=12;let armored=false;
  if(v.isBoss&&v.st==='idle'&&!v.air&&att===P&&(v.guardCD||0)<=0&&Math.random()<(v.rage?.5:.4)){
    v.hp+=dmg;v.guardCD=.6;sfx('clang');sparks(tip[0],tip[1],14);word(v.x,2.7,'DEFENDEU!',true,'#141210');
    stop=Math.max(stop,.08);shake(.06,.12);P.vx=-att.dir*5;v.dir=-att.dir;v.cd=0;v.counter=true;return;}
  if(v.isBoss){
    if((v.immune||0)>0){v.poise=Math.max(v.poise,1);}else v.poise-=dmg;word(tip[0]+(Math.random()-.5)*.4,tip[1]+.9,'-'+dmg,false,'#141210');
    if(v.hp>0&&v.poise<=0){v.poise=v.poiseMax;if(v.st==='atk')v.a=null;v.chain=null;v.st='hurt';v.hurtT=1.15;v.vx=a.knock[0]*att.dir*.5;v.dir=-att.dir;
      if(a.knock[1]>4){v.vy=a.knock[1]*.7;v.air=true;v.spinV=-att.dir*5;}
      word(v.x,2.8,'QUEBROU!',true,'#d7261e');sfx('heavy');zoom=Math.max(zoom,.1);v.immune=2.6;v.counter=true;}
    else if(v.st==='atk'||v.air)armored=true;
    else if(v.hp>0){v.st='hurt';v.hurtT=.16;v.vx=a.knock[0]*att.dir*.25;v.dir=-att.dir;v.hitsIdle=(v.hitsIdle||0)+1;if(v.hitsIdle>=3){v.hitsIdle=0;v.counter=true;v.cd=0;}}
    if(!v.rage&&v.hp>0&&v.hp<v.max/2)enrage(v);
  }else{
    armored=TYPES[v.type]?.armor&&dmg<12&&v.st==='atk'&&v.hp>0;
    if(!armored){
      if(v.st==='atk'&&v.tok){v.tok=false;tokens--;}
      v.st='hurt';v.a=null;v.hurtT=.38;v.dir=-att.dir;v.vx=a.knock[0]*att.dir/(v.sc*v.sc);
      if(a.knock[1]>0||v.air){v.vy=a.knock[1]+(v.air?3:0);v.air=true;v.spinV=-att.dir*(3+a.knock[1]*1.4);}
    }
  }
  v.flash=.12;
  stop=Math.max(stop,.045+dmg*.0045);shake(.05+dmg*.007,.15+dmg*.01);zoom=Math.max(zoom,big?.07:.03);
  sfx(big?'heavy':'hit',v===P?1.1:1);if(a.limb==='staff')sfx('clang',.35);
  inkBurst(tip[0],tip[1],att.dir,5+dmg,big?1.3:1);
  fx.push({x:tip[0],y:tip[1],t:.22,T:.22,big,k:'star'});if(big)fx.push({x:tip[0],y:tip[1],t:.35,T:.35,k:'ring'});
  if(a.word||big||Math.random()<.25)word(tip[0],tip[1]+.5,a.word||WORDS[Math.floor(Math.random()*WORDS.length)],big);
  if(att===P){combo++;comboT=1.8;comboPop=1;maxCombo=Math.max(maxCombo,combo);score+=Math.round(dmg*10*mult());P.sp=Math.min(100,P.sp+(a.tornado?1:5));mProg('combo',combo,true);
    if(a.limb==='staff'&&P.weapon){const w=WEAPONS[P.weapon];if(w.shock&&big){fx.push({x:tip[0],y:.05,t:.4,T:.4,k:'ring'});dust(tip[0],8,1.4);shake(.1,.2);}P.wUses--;if(P.wUses<=0)breakWeapon();}}
  if(v===P&&mission&&mission.k==='nohit'&&!mission.done){mission.p=0;mUI();}
  if(v.hp<=0){
    ragdoll(v,att.dir*(a.knock[0]+3),a.knock[1]+3.5);
    if(v===P){slow=.25;slowT=1.6;overT=1.6;stopMusic();return;}
    if(v.isBoss){bossDown(v);return;}
    kills++;slow=.35;slowT=.32;score+=Math.round(100*mult());
    if(att===P){if(a.air||a.limb==='f1'&&P.air)mProg('air',1);if(a.limb==='staff'&&P.weapon!==null||a.wkill)mProg('weapon',1);}
    if(v.weapon)dropItem('weapon',v.x,1.2,v.weapon,false);
    else{const r=Math.random();if(r<.1)dropItem('heal',v.x,1.2,null,false);else if(r<.16)dropItem('fury',v.x,1.2,null,false);}
    if(phase==='waves'&&kills%10===0)skyWeapon();
    if(phase==='waves'&&!queue.length&&!foes.some(f=>f.st!=='rag')){slow=.2;slowT=1;zoom=.12;}
  }
}

// ---------- ataques ----------
function startAtk(f,name){
  const a=A[name];f.st='atk';f.a=a;f.at=0;f.hit.clear();f.trail=[];f.acted=false;f.flipT=0;f.vx+=f.dir*(a.lunge||0);
  if(a.air){f.vx=f.dir*6.5;f.vy=Math.min(f.vy,2)-1.5;}
  if(f===P){const w=P.weapon&&a.limb==='staff'?WEAPONS[P.weapon]:null,fu=P.fury>0;P.atkSpd=(w?w.spd:1)*(fu?1.3:1);P.dmgMul=(w?w.dmg:1)*(fu?2:1);P.kbMul=w?w.kb:1;
    if(a.tornado){P.inv=1.2;P.atkSpd=1;sfx('roar',.4);}sfx(w&&w.snd?w.snd:'whoosh',w?1.3:.8);}
  else if(f.weapon&&a.limb==='staff'){f.kbMul=1.1;}
}
function tryPlayerAtk(){
  if(P.st==='rag'||P.st==='hurt'||P.st==='down'||phase==='intro')return false;
  if(P.st==='atk'){const k=P.at/P.a.dur;if(k<P.a.cancel||P.air)return false;}
  const st=!!P.weapon,w=st?WEAPONS[P.weapon]:null;
  if(P.sp>=100&&!P.air){P.sp=0;startAtk(P,'tornado');word(P.x,2.8,'TUFÃO!',true,'#d7261e');zoom=.12;return true;}
  if(!P.air&&inp.jy>.55){startAtk(P,st?'sSweep':'sweep');chainI=0;return true;}
  if(P.air){if(P.airUsed)return false;P.airUsed=true;startAtk(P,st?'sAir':'air');return true;}
  if(Math.abs(inp.jx)<.2){let n=null,bd=3.5;for(const f of foes){if(f.st==='rag')continue;const d=Math.abs(f.x-P.x);if(d<bd){bd=d;n=f;}}if(n)P.dir=n.x>P.x?1:-1;}
  const ch=st?w.chain:CHAIN;chainI=(P.st==='atk'||time-lastEnd<.38)?(chainI+1)%ch.length:0;
  startAtk(P,ch[chainI]);return true;
}
function onAct(f,a){
  if(a.snd)sfx(a.snd);
  if(a.dash){f.vx=f.dir*a.dash;f.dashing=true;}
  if(a.leap){const dx=Math.max(-8,Math.min(8,(P.x-f.x)));f.vy=12;f.air=true;f.vx=dx/1.0;f.leapX=f.x+dx;sfx('whoosh',1.5);}
  if(a.flip){f.vy=9;f.vx=-f.dir*6.5;f.air=true;sfx('whoosh',1.2);}
  if(a.thr){throwDagger(f,1.45);f.thr2=.34;}
  if(a.slam){shake(.12,.25);dust(f.x+f.dir*1.2,10,1.5);fx.push({x:f.x+f.dir*1.2,y:.05,t:.4,T:.4,k:'ring'});}
}
function throwDagger(f,h){projs.push({x:f.x+f.dir*.6,y:h,vx:f.dir*11,rot:0,from:f,t:3,h});sfx('slash',.8);}

// ---------- atualização ----------
function bodyTop(v){return v.y+(v===P&&P.crouch?1.2:1.95*v.sc);}
function stepF(f,dt){
  if(f.st==='rag'){stepRag(f,dt);return;}
  if(f.isBoss){f.guardCD=Math.max(0,(f.guardCD||0)-dt);f.immune=Math.max(0,(f.immune||0)-dt);}
  f.inv=Math.max(0,f.inv-dt);f.flash=Math.max(0,(f.flash||0)-dt);
  if(f.air){f.vy+=G*dt;if(f.st==='hurt')f.spin+=f.spinV*dt;f.flipT=(f.flipT||0)+dt;}
  f.x+=f.vx*dt;f.y+=f.vy*dt;
  if(f.y<=0){f.y=0;if(f.air){f.air=false;dust(f.x,5,Math.min(1.5,-f.vy/8));if(f.vy<-10)shake(.05,.12);sfx('step',Math.min(2,-f.vy/6));
      if(f.st==='hurt'){f.spin=0;f.st='down';f.hurtT=f.isBoss?.5:.55;shake(.06,.12);inkBurst(f.x,.1,f.dir,3,.4);}
      if(f.st==='atk'&&(f.a.air||f.a.flip)){f.st='idle';f.a=null;lastEnd=time;}
      if(f.st==='atk'&&f.a.leap){landLeap(f);}
      if(f===P)P.airUsed=false;}
    f.vy=0;}
  if(!f.air&&f.st!=='idle'&&f.st!=='taunt')f.vx*=Math.exp(-dt*(f.dashing?2.2:(f.st==='atk'?9:7)));
  if(f.st==='hurt'||f.st==='down'){f.hurtT-=dt;if(f.hurtT<=0&&!f.air)f.st='idle';}
  if(f.st==='atk'){
    const a=f.a;f.at+=dt*(f.atkSpd||1);const k=f.at/a.dur,sk=skel(f);
    if(!f.acted&&k>=a.act[0]){f.acted=true;onAct(f,a);}
    if(f.thr2>0){f.thr2-=dt;if(f.thr2<=0)throwDagger(f,.38);}
    if(a.tornado&&k>=a.act[0]&&k<=a.act[1]){f.tick=(f.tick||0)-dt;if(f.tick<=0){f.tick=.15;sfx('whoosh',.6);dust(f.x,3,1.5);
      for(const v of foes){if(v.st==='rag')continue;const dx=v.x-f.x;if(Math.abs(dx)<2.5&&v.y<2.6){const od=f.dir;f.dir=dx>=0?1:-1;hit(f,v,a,[v.x-f.dir*.2,1.2]);f.dir=od;}}}}
    if(a.limb){
      const tip=tipOf(f,sk,a.limb);
      if(k>=a.act[0]&&k<=a.act[1]+.1)f.trail.push({x:tip[0],y:tip[1],t:a.limb==='staff'||a.limb[0]==='d'?.2:.14});
      if(k>=a.act[0]&&k<=a.act[1]&&a.dmg){
        const pts=[tip,midOf(f,sk,a.limb)];if(a.dash)pts.push([f.x+f.dir*.3,f.y+1]);
        const targets=f===P?foes:[P];
        for(const v of targets){if(v.st==='rag'||f.hit.has(v)||(v===P&&P.inv>0))continue;
          const hw=.3*v.sc+.12;
          if(pts.some(p=>Math.abs(p[0]-v.x)<hw&&p[1]>v.y+.05&&p[1]<bodyTop(v))){f.hit.add(v);if(v===P){P.inv=.75;combo=0;}hit(f,v,a,tip);}}
        // rebater adagas com o bastão
        if(f===P&&a.limb==='staff')for(const pr of projs){if(pr.from!==P&&Math.hypot(pr.x-tip[0],pr.y-tip[1])<.6){pr.vx=-pr.vx*1.25;pr.from=P;sfx('clang');sparks(pr.x,pr.y,10);word(pr.x,pr.y+.6,'TINK!',false);stop=Math.max(stop,.06);}}
      }
    }
    if(!a.air&&!a.leap&&!a.flip&&f.at>=a.dur)endAtk(f);
    if((a.air||a.flip)&&f.at>a.dur&&!f.air)endAtk(f);
  }
  f.ph+=Math.abs(f.vx)*dt*3.3;
  for(const t of f.trail)t.t-=dt;f.trail=f.trail.filter(t=>t.t>0);
  animate(f,dt);
}
function endAtk(f){
  f.st='idle';f.a=null;f.dashing=false;
  if(f===P){lastEnd=time;return;}
  if(f.isBoss){if(f.chain&&f.chain.length&&Math.abs(P.x-f.x)<2.4){f.dir=P.x>f.x?1:-1;startAtk(f,f.chain.shift());}return;}
  if(f.tok){f.tok=false;tokens--;}const T=TYPES[f.type];f.cd=(T.cd[0]+Math.random()*(T.cd[1]-T.cd[0]))*(f.cdMul||1);
}
function landLeap(f){
  f.st='idle';f.a=null;shake(.16,.35);sfx('boom',.8);dust(f.x,14,2);fx.push({x:f.x,y:.05,t:.45,T:.45,k:'ring'});fx.push({x:f.x,y:.05,t:.45,T:.6,k:'ring'});
  inkBurst(f.x,.1,1,6,.8);inkBurst(f.x,.1,-1,6,.8);
  if(Math.abs(P.x-f.x)<1.7&&P.y<.7&&P.inv<=0&&P.st!=='rag'){P.inv=.75;combo=0;hit(f,P,A.bLeap,[P.x,1]);}
  f.leapX=null;f.cd=.5;
}
function ai(f,dt){
  if(f.st!=='idle'||f.air)return;
  const T=TYPES[f.type],d=P.x-f.x,dist=Math.abs(d);f.cd-=dt;
  if(P.st==='rag'){f.vx*=.9;return;}
  f.dir=d>0?1:-1;
  const maxTok=Math.min(4,1+Math.ceil(wave/2));
  if(!f.tok&&tokens<maxTok&&f.cd<=0){f.tok=true;tokens++;}
  const want=f.tok?(T.reach+(f.weapon?.45:0))*.9:1.3+f.slot*1.1;
  if(f.entering){if(Math.abs(f.x-camX)<W/S/2-.6)f.entering=false;else{f.vx+=(f.dir*T.sp*1.8-f.vx)*Math.min(1,dt*10);return;}}
  let tv=0;const sp=T.sp*(f.spMul||1);if(dist>want+.15)tv=f.dir*sp;else if(dist<want-.35)tv=-f.dir*sp*.55;
  f.vx+=(tv-f.vx)*Math.min(1,dt*8);
  const rc=T.reach+(f.weapon?.45:0);if(f.tok&&dist<rc+.2&&f.cd<=0&&P.y<.9)startAtk(f,f.weapon?'eSwing':T.atk);
}
function bossAI(b,dt){
  if(b.st!=='idle'||b.air)return;
  const d=P.x-b.x,dist=Math.abs(d),rage=b.rage,sp=rage?3.7:2.8;b.cd-=dt;
  if(b.counter&&P.st!=='rag'){b.counter=false;b.dir=d>0?1:-1;if(dist<1.9){b.chain=rage?['bS3']:[];startAtk(b,'bS2');}else startAtk(b,Math.random()<.5?'bDash':'bFlip');b.cd=.6;return;}
  if(P.st==='rag'){b.vx*=.9;b.st='taunt';return;}
  b.dir=d>0?1:-1;
  if(b.cd>0){const want=2;let tv=0;if(dist>want+.3)tv=b.dir*sp*.75;else if(dist<want-.5)tv=-b.dir*sp*.6;b.vx+=(tv-b.vx)*Math.min(1,dt*8);
    if(P.st==='atk'&&dist<1.7&&Math.random()<dt*(rage?2:1.1)){startAtk(b,'bFlip');b.cd=.3;}return;}
  const r=Math.random();let m;
  if(dist<1.6)m=r<.72?'combo':(r<.86?'bFlip':'bLeap');
  else if(dist<4.2)m=r<.3?'bLeap':(r<.62?'bDash':(rage&&r<.86?'bThrow':'go'));
  else m=rage&&r<.45?'bThrow':(r<.75?'bDash':'bLeap');
  if(m==='go'){b.vx+=(b.dir*sp-b.vx)*Math.min(1,dt*8);if(dist>1.4)return;m='combo';}
  if(m==='combo'){b.chain=rage?['bS2','bS3','bS1','bS3']:['bS2','bS3'];startAtk(b,'bS1');}
  else startAtk(b,m);
  b.cd=(rage?.45:.85)+Math.random()*(rage?.45:.75);
}
function enrage(b){
  b.rage=true;b.poise=b.poiseMax=70;stop=.5;shake(.2,.8);zoom=.14;sfx('roar');$('boss').classList.add('rage');
  banner('Lâmina enfureceu!','ele lança adagas: agache nas altas, pule as baixas');darkT=.55;
  if(music){stopMusic();startMusic();}
}
function bossDown(b){
  slow=.12;slowT=2.2;zoom=.2;stopMusic();sfx('boom');sfx('roar',.6);$('flash').classList.remove('go');void $('flash').offsetWidth;$('flash').classList.add('go');
  for(let i=0;i<2;i++)projs.push({x:b.x,y:1.2,vx:(i?1:-1)*3,vy:6+i*2,rot:0,from:null,t:2,deco:true});
  kills++;phase='win';winT=3.4;darkT=0;$('boss').classList.remove('on');
}

// sequência do chefe
function beginDrop(){
  phase='drop';mUI();cineT=0;root.classList.add('cine');darkT=.2;
  staff={x:P.x+P.dir*2.6,y:10,vy:0,rot:0,landed:false};banner('Algo caiu do céu…');
  P.hp=P.max;hud(true);
}
function beginIntro(){
  phase='intro';cineT=0;root.classList.add('cine');darkT=.42;
  const T=TYPES.boss;boss=mk({isBoss:true,type:'boss',x:P.x+9,y:7,vx:-7,vy:2,air:true,dir:-1,hp:T.hp,max:T.hp,sc:T.sc,ink:T.ink,lw:T.lw,poise:55,poiseMax:55,cd:1.2,rage:false});
  boss.scarf=mkScarf(11,boss.x);boss.scarfCol='#3b3633';boss.st='atk';boss.a=A.bFlip;boss.at=.2;boss.acted=true;boss.flipT=0;
  foes=[boss];bossShown=-1;
}

function update(dt){
  time+=dt;
  // controle
  const locked=phase==='intro'||phase==='win';
  if(P.st!=='rag'){
    const jx=locked||Math.abs(inp.jx)<.18?0:inp.jx,jy=locked?0:inp.jy,free=P.st==='idle';
    P.crouch=free&&!P.air&&jy>.55;
    if(free){if(jx)P.dir=jx>0?1:-1;const tv=P.crouch?0:jx*4.2;P.vx+=(tv-P.vx)*Math.min(1,dt*(P.air?3:14));}
    if(jy<-.55){if(!jumpLatch&&!P.air&&(free||(P.st==='atk'&&P.at/P.a.dur>P.a.cancel))){P.st='idle';P.a=null;P.vy=8.4;P.air=true;dust(P.x,4,.6);sfx('whoosh',.5);}jumpLatch=true;}else jumpLatch=false;
    if(atkBuf>0){if(!locked&&tryPlayerAtk())atkBuf=0;else atkBuf-=dt;}
  }
  stepF(P,dt);
  for(const f of foes){if(f.isBoss){if(phase==='boss')bossAI(f,dt);}else ai(f,dt);stepF(f,dt);}
  // separação
  const live=[P,...foes].filter(f=>f.st!=='rag'&&!f.dashing);
  for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){const a=live[i],b=live[j];if(Math.abs(a.y-b.y)>1)continue;const d=b.x-a.x,m=.32*(a.sc+b.sc);if(Math.abs(d)<m){const p=(m-Math.abs(d))*.5*(d<0?-1:1);a.x-=p;b.x+=p;}}
  foes=foes.filter(f=>!(f.st==='rag'&&f.rag.t>(f.isBoss?9:3.2)));
  // cachecóis
  for(const f of[P,boss]){if(!f||f.st==='rag'||!f.scarf)continue;const k=skel(f),ax=k.head[0]-f.dir*.17*f.sc,ay=k.head[1]+.04*f.sc,s=f.scarf;s[0].x=ax;s[0].y=ay;
    for(let i=1;i<s.length;i++){const p=s[i],vx=(p.x-p.px)*.93,vy=(p.y-p.py)*.93;p.px=p.x;p.py=p.y;p.x+=vx-f.dir*.0016+Math.sin(time*9+i)*.0012;p.y+=vy-1.2*dt*dt+Math.cos(time*7+i*1.3)*.0008;}
    for(let it=0;it<3;it++)for(let i=1;i<s.length;i++){const a=s[i-1],b=s[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1e-4,df=(d-.085)/d;if(i===1){b.x-=dx*df;b.y-=dy*df;}else{a.x+=dx*df*.5;a.y+=dy*df*.5;b.x-=dx*df*.5;b.y-=dy*df*.5;}}}
  // fantasmas do chefe
  if(boss&&boss.st!=='rag'&&(boss.dashing||(boss.rage&&Math.abs(boss.vx)>2)||(boss.a&&boss.a.flip))){ghostT-=dt;if(ghostT<=0){ghostT=.035;ghosts.push({k:skel(boss),t:.28,sc:boss.sc});}}
  for(const g of ghosts)g.t-=dt;ghosts=ghosts.filter(g=>g.t>0);
  // adagas
  for(const pr of projs){pr.t-=dt;pr.x+=pr.vx*dt;pr.rot+=24*dt*Math.sign(pr.vx||1);
    if(pr.deco){pr.vy+=G*dt;pr.y+=pr.vy*dt;if(pr.y<.05){pr.y=.05;pr.vx=0;pr.vy=0;pr.rot=pr.rot;pr.stuck=true;}continue;}
    const tgt=pr.from===P?boss:P;
    if(tgt&&tgt.st!=='rag'&&Math.abs(pr.x-tgt.x)<.3*tgt.sc+.1&&pr.y>tgt.y+.05&&pr.y<bodyTop(tgt)&&!(tgt===P&&P.inv>0)){
      pr.t=0;if(tgt===P){P.inv=.75;combo=0;}hit(pr.from===P?P:boss,tgt,{dmg:pr.from===P?14:11,knock:[3*Math.sign(pr.vx),.5],limb:'d'},[pr.x,pr.y]);}}
  projs=projs.filter(p=>p.t>0&&(p.deco||Math.abs(p.x-camX)<20));
  // partículas
  for(const p of parts){p.t-=dt;p.vy+=G*(p.k==='ash'?.02:.6)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
    if(p.k==='dust'){p.vx*=.95;p.vy=Math.max(p.vy,.2);}
    else if(p.k==='ink'&&p.y<=0){p.t=0;if(stains.length>140)stains.shift();stains.push({x:p.x,w:p.r*(1.6+Math.random()*1.6),a:.32});}}
  parts=parts.filter(p=>p.t>0&&p.y>-1);
  if(phase==='boss'||phase==='intro'){if(Math.random()<dt*14)parts.push({x:camX+(Math.random()-.4)*W/S,y:6,vx:-.6-Math.random(),vy:-.8,r:.025+Math.random()*.03,t:8,k:'ash'});}
  for(const s of stains)s.a=Math.max(.07,s.a-dt*.015);
  for(const e of fx)e.t-=dt;fx=fx.filter(e=>e.t>0);
  for(const w of words){w.t-=dt;w.y+=dt*.6;}words=words.filter(w=>w.t>0);
  comboT-=dt;if(comboT<=0)combo=0;
  for(const it of items){if(!it.landed){it.vy+=G*(it.sky?.4:1)*dt;it.y+=it.vy*dt;if(it.y<=.3){it.y=.3;it.landed=true;if(it.sky){sfx('boom',.4);dust(it.x,8,1.2);shake(.08,.15);}}}it.t-=dt;
    if(it.landed&&P.st!=='rag'&&Math.abs(P.x-it.x)<.75&&P.y<1.2){it.t=0;pickup(it);}}
  items=items.filter(i=>i.t>0);
  if(P.fury>0)P.fury-=dt;
  if(phase==='waves'&&P.st!=='rag')mProg('nohit',dt);
  // fases
  if(phase==='waves'&&P.st!=='rag'){
    spawnT-=dt;const alive=foes.filter(f=>f.st!=='rag').length,c=cap(wave);
    if(queue.length&&alive<c&&spawnT<=0){spawn(queue.shift());spawnT=wave===FINAL?.2:.3+Math.random()*.35;}
    if(!queue.length&&!alive&&spawnT<-.4){if(wave>=FINAL)beginDrop();else nextWave();}
  }
  if(phase==='drop'&&staff){
    cineT+=dt;
    if(!staff.landed){staff.vy+=G*.7*dt;staff.y+=staff.vy*dt;staff.rot+=14*dt;
      if(staff.y<=.55){staff.y=.55;staff.landed=true;staff.rot=.35;shake(.14,.3);sfx('boom',.6);sfx('clang',.6);dust(staff.x,10,1.6);inkBurst(staff.x,.2,1,5,.7);inkBurst(staff.x,.2,-1,5,.7);fx.push({x:staff.x,y:.05,t:.4,T:.4,k:'ring'});root.classList.remove('cine');}}
    else if(Math.abs(P.x-staff.x)<.8&&P.st!=='rag'){P.weapon='bastao';P.wUses=Infinity;staff=null;sfx('clang');word(P.x,2.6,'BASTÃO!',true,'#d7261e');sparks(P.x+P.dir*.5,1.5,14);zoom=.1;cineT=0;phase='armed';}
  }
  if(phase==='armed'){cineT+=dt;if(cineT>1.3)beginIntro();}
  if(phase==='intro'&&boss){
    cineT+=dt;P.dir=boss.x>P.x?1:-1;
    if(cineT<2.2&&Math.floor((cineT-dt)/.75)!==Math.floor(cineT/.75))sfx('drum',.9);
    if(boss.st==='idle'&&!boss.air&&!boss.landedIntro){boss.landedIntro=true;cineT=Math.max(cineT,2.2);shake(.25,.6);sfx('boom');sfx('roar',.8);dust(boss.x,18,2.2);fx.push({x:boss.x,y:.05,t:.6,T:.6,k:'ring'});boss.st='taunt';zoom=.15;
      const n=$('name');n.classList.remove('show');void n.offsetWidth;n.classList.add('show');}
    if(boss.landedIntro&&cineT>5){phase='boss';boss.st='idle';root.classList.remove('cine');$('boss').classList.add('on');startMusic();hud(true);banner('Lute!','ele defende quando está parado: bata logo depois que ele atacar');}
  }
  if(phase==='win'){winT-=dt;if(winT<=0){phase='done';over(true);}}
  dark+=(darkT-dark)*Math.min(1,dt*2);
  // câmera
  let cx=P.x+P.dir*.9+P.vx*.18;
  if(phase==='intro'&&boss)cx=(P.x+Math.max(boss.x,P.x-3))/2;
  if(phase==='drop'&&staff&&!staff.landed)cx=(P.x+staff.x)/2;
  if(phase==='boss'&&boss&&boss.st!=='rag'&&Math.abs(boss.x-P.x)<7)cx=P.x*.65+boss.x*.35;
  camX+=(cx-camX)*Math.min(1,dt*(phase==='intro'?2.5:5));
}

// ---------- desenho ----------
function rnd(i){const s=Math.sin(i*91.7+12.9)*43758.5453;return s-Math.floor(s);}
function wob(x1,y1,x2,y2,sd,a){ctx.beginPath();ctx.moveTo(x1+(rnd(sd)-.5)*a,y1+(rnd(sd+1)-.5)*a);ctx.quadraticCurveTo((x1+x2)/2+(rnd(sd+2)-.5)*a*2,(y1+y2)/2+(rnd(sd+3)-.5)*a*2,x2+(rnd(sd+4)-.5)*a,y2+(rnd(sd+5)-.5)*a);ctx.stroke();}
function background(gy,sz){
  if(!paperPat)paperPat=ctx.createPattern(paper,'repeat');
  ctx.fillStyle=paperPat;ctx.fillRect(-40,-40,W+80,H+80);
  ctx.strokeStyle='rgba(70,110,170,.14)';ctx.lineWidth=1;for(let y=56;y<H;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  ctx.strokeStyle='rgba(215,38,30,.2)';ctx.beginPath();ctx.moveTo(52,0);ctx.lineTo(52,H);ctx.stroke();
  // lua do chefe
  if(dark>.05){ctx.fillStyle=`rgba(20,18,16,${dark*.35})`;ctx.beginPath();ctx.arc(W*.72,H*.22,S*.95,0,TAU);ctx.fill();ctx.fillStyle=paperPat;ctx.beginPath();ctx.arc(W*.72+S*.32,H*.2,S*.85,0,TAU);ctx.fill();}
  ctx.fillStyle='rgba(60,50,40,.05)';const fp=camX*.12;
  for(let i=Math.floor(fp/1.6-W/sz)-2;i<fp/1.6+W/sz+2;i++){const x=(i*1.6-fp)*sz+W/2,h=(2+rnd(i*3)*2.2)*sz,w=(1.2+rnd(i)*1.2)*sz;ctx.fillRect(x,gy-h,w,h);if(rnd(i+9)<.3)ctx.fillRect(x+w*.45,gy-h-sz*.6,2,sz*.6);}
  const mp=camX*.42;ctx.lineCap='round';
  for(let i=Math.floor((mp-W/sz)/2.6)-1;i<(mp+W/sz)/2.6+2;i++){
    const x=(i*2.6-mp)*sz+W/2,h=(1.8+rnd(i)*2.6)*sz,w=(1.6+rnd(i+5)*.8)*sz,y=gy-h;
    ctx.strokeStyle='rgba(20,18,16,.32)';ctx.lineWidth=1.6;
    wob(x,gy,x,y,i*7,3);wob(x,y,x+w,y,i*7+1,3);wob(x+w,y,x+w,gy,i*7+2,3);
    if(rnd(i+3)<.5)wob(x-4,y,x+w+4,y-3,i*7+3,2);
    ctx.lineWidth=1.1;ctx.strokeStyle='rgba(20,18,16,.25)';
    const rows=Math.floor(h/(sz*.62));for(let r=0;r<rows;r++)for(let c=0;c<3;c++){if(rnd(i*13+r*5+c)>.62)continue;const wx=x+w*(.12+c*.3),wy=y+sz*.25+r*sz*.62,ww=w*.18,wh=sz*.32;
      ctx.strokeRect(wx,wy,ww,wh);if(rnd(i+r+c*3)<.5){ctx.beginPath();for(let q=0;q<4;q++){ctx.moveTo(wx+ww*q/4,wy+wh);ctx.lineTo(wx+ww*(q+1)/4,wy);}ctx.stroke();}}
  }
}
function line(pts,lw){ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.stroke();}
function dagger(h,e,s,ink){const v=fdir(e,h),n=[-v[1],v[0]],b=[h[0]+v[0]*.07*s,h[1]+v[1]*.07*s],t=[h[0]+v[0]*.5*s,h[1]+v[1]*.5*s];
  ctx.fillStyle='#fbf7ee';ctx.strokeStyle=ink;ctx.lineWidth=.025*s;ctx.beginPath();ctx.moveTo(b[0]+n[0]*.045*s,b[1]+n[1]*.045*s);ctx.lineTo(t[0],t[1]);ctx.lineTo(b[0]-n[0]*.045*s,b[1]-n[1]*.045*s);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.lineWidth=.04*s;ctx.beginPath();ctx.moveTo(b[0]+n[0]*.09*s,b[1]+n[1]*.09*s);ctx.lineTo(b[0]-n[0]*.09*s,b[1]-n[1]*.09*s);ctx.stroke();
  ctx.strokeStyle='rgba(215,38,30,.7)';ctx.lineWidth=.012*s;ctx.beginPath();ctx.moveTo(b[0]+v[0]*.08,b[1]+v[1]*.08);ctx.lineTo(t[0]-v[0]*.08,t[1]-v[1]*.08);ctx.stroke();}
function staffDraw(a,b){ctx.strokeStyle='#2a1c11';ctx.lineCap='round';ctx.lineWidth=.07;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  ctx.strokeStyle='rgba(255,240,210,.35)';ctx.lineWidth=.018;ctx.beginPath();ctx.moveTo(a[0],a[1]+.015);ctx.lineTo(b[0],b[1]+.015);ctx.stroke();
  ctx.strokeStyle='#d7261e';ctx.lineWidth=.08;for(const k of[.12,.88]){const x=a[0]+(b[0]-a[0])*k,y=a[1]+(b[1]-a[1])*k,v=fdir(a,b);ctx.beginPath();ctx.moveTo(x-v[0]*.04,y-v[1]*.04);ctx.lineTo(x+v[0]*.04,y+v[1]*.04);ctx.stroke();}}
function drawBody(k,f,live){
  const s=f.sc,lw=f.lw*s,fade=f.st==='rag'?Math.max(0,1-Math.max(0,f.rag.t-(f.isBoss?7:2.3))/.9):1;
  if(fade<=0)return;ctx.globalAlpha=fade;
  const ink=f.flash>0&&live?'#d7261e':(f===P&&P.inv>0&&Math.floor(time*20)%2?'#8a8178':f.ink);
  ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineCap='round';ctx.lineJoin='round';
  if(live&&f.scarf){ctx.strokeStyle=f.scarfCol;const sc=f.scarf;for(let i=1;i<sc.length;i++){ctx.lineWidth=.075*s*(1-i/sc.length*.7);ctx.beginPath();ctx.moveTo(sc[i-1].x,sc[i-1].y);ctx.lineTo(sc[i].x,sc[i].y);ctx.stroke();}ctx.strokeStyle=ink;}
  if(f===P&&P.fury>0&&live){ctx.strokeStyle=`rgba(215,38,30,${.3+.15*Math.sin(time*12)})`;const a=lw*2.6;line([k.neck,k.e2,k.h2],a);line([k.hip,k.k2,k.f2],a);line([k.hip,k.neck],a);line([k.hip,k.k1,k.f1],a);line([k.neck,k.e1,k.h1],a);ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(k.head[0],k.head[1],.27,0,TAU);ctx.fill();ctx.strokeStyle=ink;ctx.fillStyle=ink;}
  ctx.globalAlpha=fade*.82;line([k.neck,k.e2,k.h2],lw*.92);line([k.hip,k.k2,k.f2],lw*.95);ctx.globalAlpha=fade;
  if(f.isBoss&&live)dagger(k.h2,k.e2,s,ink);
  line([k.hip,k.neck],lw*1.18);
  line([k.hip,k.k1,k.f1],lw);
  if(f.weapon&&live){drawW(f.weapon,k.h1,fdir(k.e1,k.h1));ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineCap='round';}
  line([k.neck,k.e1,k.h1],lw*.95);
  ctx.beginPath();ctx.arc(k.h1[0],k.h1[1],lw*.85,0,TAU);ctx.fill();
  if(f.isBoss&&live)dagger(k.h1,k.e1,s,ink);
  ctx.fillStyle=ink;ctx.beginPath();ctx.arc(k.head[0],k.head[1],.19*s,0,TAU);ctx.fill();
  if(live){const ex=k.head[0]+f.dir*.08*s,ey=k.head[1]+.02*s;ctx.lineWidth=.035*s;ctx.beginPath();
    if(f.isBoss){ctx.strokeStyle=f.rage?'#ff3b2f':'#f2ead9';ctx.moveTo(ex-.07*s*f.dir,ey+.03*s);ctx.lineTo(ex+.06*s*f.dir,ey-.02*s);ctx.moveTo(ex-.07*s*f.dir,ey-.05*s);ctx.lineTo(ex+.05*s*f.dir,ey-.06*s);}
    else{ctx.strokeStyle='#f2ead9';if(f.st==='hurt'||f.st==='down'){ctx.moveTo(ex-.04*s,ey-.04*s);ctx.lineTo(ex+.04*s,ey+.04*s);ctx.moveTo(ex-.04*s,ey+.04*s);ctx.lineTo(ex+.04*s,ey-.04*s);}
      else{ctx.moveTo(ex-.05*s*f.dir,ey+(f.type?.03:0)*s);ctx.lineTo(ex+.05*s*f.dir,ey-(f.type==='brute'?.02:0)*s);}}ctx.stroke();
    if(f===P){ctx.strokeStyle='#d7261e';ctx.lineWidth=.07;ctx.beginPath();ctx.arc(k.head[0],k.head[1],.19,Math.PI*.05,Math.PI*.38);ctx.stroke();}
    if(f.isBoss&&f.rage){ctx.fillStyle='rgba(255,59,47,.25)';ctx.beginPath();ctx.arc(ex,ey,.12*s,0,TAU);ctx.fill();}}
  ctx.globalAlpha=1;
}
function sg(a,b){ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
function drawW(key,h,v){
  const w=WEAPONS[key];if(!w)return;const n=[-v[1],v[0]],Q=(d,o=0)=>[h[0]+v[0]*d+n[0]*o,h[1]+v[1]*d+n[1]*o];ctx.lineCap='round';ctx.lineJoin='round';
  if(key==='bastao')staffDraw(Q(-w.back),Q(w.len));
  else if(key==='espada'){ctx.strokeStyle='#141210';ctx.lineWidth=.065;sg(Q(-.2),Q(.04));ctx.lineWidth=.05;sg(Q(.06,-.12),Q(.06,.12));
    ctx.fillStyle='#fbf7ee';ctx.lineWidth=.022;ctx.beginPath();for(const p of[Q(.09,-.045),Q(w.len-.14,-.042),Q(w.len,0),Q(w.len-.14,.042),Q(.09,.045)])ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='#d7261e';ctx.lineWidth=.012;sg(Q(.14,0),Q(w.len-.18,0));}
  else if(key==='marreta'){ctx.strokeStyle='#2a1c11';ctx.lineWidth=.06;sg(Q(-w.back),Q(w.len-.05));ctx.fillStyle='#141210';ctx.beginPath();for(const p of[Q(w.len-.2,-.21),Q(w.len+.07,-.21),Q(w.len+.07,.21),Q(w.len-.2,.21)])ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(255,250,235,.4)';ctx.lineWidth=.02;sg(Q(w.len-.14,-.16),Q(w.len-.14,.16));}
  else if(key==='nunchaku'){ctx.strokeStyle='#141210';ctx.lineWidth=.055;sg(Q(-.06),Q(.27));const sw=Math.sin(time*26)*.8,c=Math.cos(sw),s=Math.sin(sw),v2=[v[0]*c-v[1]*s,v[0]*s+v[1]*c],a=Q(.33);
    ctx.lineWidth=.015;sg(Q(.27),a);ctx.lineWidth=.055;sg(a,[a[0]+v2[0]*.3,a[1]+v2[1]*.3]);ctx.strokeStyle='#d7261e';ctx.lineWidth=.06;sg(Q(.02),Q(.06));}
  else if(key==='taco'){ctx.fillStyle='#3a2716';ctx.beginPath();for(const p of[Q(-w.back,-.025),Q(w.len,-.065),Q(w.len+.03,0),Q(w.len,.065),Q(-w.back,.025)])ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#141210';ctx.lineWidth=.035;sg(Q(-w.back),Q(.05));}
}
function wtext(x,y,txt,size,col){ctx.save();ctx.translate(x,y);ctx.scale(1,-1);ctx.font=`${size}px 'Permanent Marker',cursive`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=size*.2;ctx.strokeStyle='#fffaf0';ctx.strokeText(txt,0,0);ctx.fillStyle=col;ctx.fillText(txt,0,0);ctx.restore();}
function drawItems(){
  for(const it of items){if(it.t<3&&Math.floor(time*8)%2)continue;const b=it.landed?Math.sin(time*4+it.x)*.07:0;
    if(it.sky&&!it.landed){ctx.fillStyle='rgba(215,38,30,.1)';ctx.fillRect(it.x-.35,0,.7,12);}
    if(it.landed){ctx.fillStyle='rgba(20,18,16,.15)';ctx.beginPath();ctx.ellipse(it.x,-.03,.4,.06,0,0,TAU);ctx.fill();}
    const y=it.y+b;
    if(it.type==='weapon'){const r=it.landed?.35:it.y*2;drawW(it.w,[it.x-.45*Math.cos(r),y-.45*Math.sin(r)+.1],[Math.cos(r),Math.sin(r)]);if(it.landed)wtext(it.x,y+.75,WEAPONS[it.w].name,.32,'#141210');}
    else if(it.type==='heal'){ctx.fillStyle='#d7261e';ctx.strokeStyle='#141210';ctx.lineWidth=.04;ctx.beginPath();ctx.moveTo(it.x,y-.18);ctx.bezierCurveTo(it.x-.38,y+.08,it.x-.18,y+.36,it.x,y+.16);ctx.bezierCurveTo(it.x+.18,y+.36,it.x+.38,y+.08,it.x,y-.18);ctx.fill();ctx.stroke();if(it.landed)wtext(it.x,y+.55,'vida',.26,'#d7261e');}
    else if(it.type==='fury'){ctx.fillStyle='#ffcf3a';ctx.strokeStyle='#141210';ctx.lineWidth=.04;ctx.beginPath();for(const p of[[.05,.3],[-.15,0],[0,0],[-.06,-.3],[.16,.06],[0,.06]])ctx.lineTo(it.x+p[0],y+p[1]);ctx.closePath();ctx.fill();ctx.stroke();if(it.landed)wtext(it.x,y+.55,'fúria',.26,'#d7261e');}
    else if(it.type==='chest'){ctx.fillStyle='#fffaf0';ctx.strokeStyle='#141210';ctx.lineWidth=.05;ctx.fillRect(it.x-.35,y-.25,.7,.45);ctx.strokeRect(it.x-.35,y-.25,.7,.45);ctx.beginPath();ctx.moveTo(it.x-.35,y+.05);ctx.lineTo(it.x+.35,y+.05);ctx.stroke();ctx.fillStyle='#d7261e';ctx.fillRect(it.x-.06,y-.05,.12,.16);if(it.landed)wtext(it.x,y+.6,'baú!',.3,'#d7261e');}
  }
}
function dropItem(type,x,y,w,sky){items.push({type,w,x,y,vy:sky?0:5,t:sky?25:11,landed:false,sky});}
function skyWeapon(){const opts=DROPS.filter(k=>k!==P.weapon);const k=opts[Math.floor(Math.random()*opts.length)];dropItem('weapon',P.x+P.dir*(2.2+Math.random()),10,k,true);banner('Arma nova!',WEAPONS[k].name+' caindo do céu');}
function breakWeapon(){const k=skel(P);sparks(k.h1[0],k.h1[1],16);inkBurst(k.h1[0],k.h1[1],P.dir,8,1);sfx('clang');sfx('heavy',.5);word(P.x,2.7,(WEAPONS[P.weapon].name)+' quebrou!',true,'#141210');P.weapon=null;P.wUses=0;}
function pickup(it){
  sfx('clang',.7);sparks(it.x,.6,10);
  if(it.type==='weapon'){P.weapon=it.w;P.wUses=WEAPONS[it.w].uses;word(P.x,2.6,WEAPONS[it.w].name+'!',true,'#d7261e');zoom=Math.max(zoom,.06);}
  else if(it.type==='heal'){P.hp=Math.min(P.max,P.hp+30);word(P.x,2.4,'+30 vida',true,'#d7261e');}
  else if(it.type==='fury'){P.fury=8;banner('Fúria!','dano em dobro por 8 segundos');sfx('roar',.5);}
  else if(it.type==='chest'){P.hp=Math.min(P.max,P.hp+40);P.sp=100;const k=DROPS.filter(x=>x!==P.weapon);dropItem('weapon',it.x+.8,1.5,k[Math.floor(Math.random()*k.length)],false);word(P.x,2.6,'+40 vida · especial cheio',false,'#d7261e');}
}
function mult(){return Math.min(4,1+Math.floor(combo/5)*.5);}
function rank(){return combo>=35?'S':combo>=20?'A':combo>=10?'B':combo>=5?'C':'';}
function newMission(){const w=wave,r=Math.floor(Math.random()*4);
  mission=r===0?{k:'combo',n:6+w*2}:r===1?{k:'air',n:2+Math.floor(w/3)}:r===2?{k:'weapon',n:2+Math.ceil(w/2)}:{k:'nohit',n:10+w*2};mission.p=0;mLast=-1;mUI();}
function mUI(){const el=$('mission');if(!mission||phase!=='waves'||state!=='play'){el.classList.add('hidden');return;}el.classList.remove('hidden');const m=mission,p=Math.min(m.n,Math.floor(m.p));
  el.classList.toggle('done',!!m.done);
  el.textContent=m.done?'Missão cumprida!':m.k==='combo'?`Missão: combo de ${m.n} (${p}/${m.n})`:m.k==='air'?`Missão: derrube ${m.n} com voadora (${p}/${m.n})`:m.k==='weapon'?`Missão: derrube ${m.n} com arma (${p}/${m.n})`:`Missão: ${m.n}s sem apanhar (${p}/${m.n})`;}
function mProg(k,val,set){if(!mission||mission.done||mission.k!==k||phase!=='waves')return;mission.p=set?Math.max(mission.p,val):mission.p+val;
  if(mission.p>=mission.n){mission.done=true;banner('Missão cumprida!','um baú caiu do céu · +500');dropItem('chest',P.x+P.dir*2,10,null,true);score+=500;sfx('clang');}
  if(Math.floor(mission.p)!==mLast){mLast=Math.floor(mission.p);mUI();}}
function rag2k(f){const o={};RK.forEach((n,i)=>o[n]=[f.rag.p[i].x,f.rag.p[i].y]);return o;}
function draw(){
  const sz=S*(1+zoom),gy=H*.78;
  ctx.setTransform(DPR,0,0,DPR,0,0);
  let ox=0,oy=0;if(shakeT>0){ox=(Math.random()-.5)*shakeA*S*2;oy=(Math.random()-.5)*shakeA*S*2;}
  ctx.translate(ox,oy);
  background(gy,sz);
  ctx.save();ctx.translate(W/2,gy);ctx.scale(sz,-sz);ctx.translate(-camX,0);
  const L=camX-W/2/sz-1,R=camX+W/2/sz+1;
  ctx.fillStyle='rgba(20,18,16,.045)';ctx.fillRect(L,-3,R-L,3);
  ctx.strokeStyle='rgba(20,18,16,.18)';ctx.lineWidth=.025;
  for(let x=Math.floor(L*2)/2;x<R;x+=.5){ctx.beginPath();ctx.moveTo(x,-.05);ctx.lineTo(x-.35,-.4);ctx.stroke();}
  ctx.strokeStyle='rgba(20,18,16,.35)';ctx.lineWidth=.03;ctx.beginPath();ctx.moveTo(L,-.42);ctx.lineTo(R,-.42);ctx.stroke();
  for(let i=Math.floor(L/1.8);i<R/1.8;i++){ctx.beginPath();ctx.moveTo(i*1.8+rnd(i)*.4,-.42);ctx.lineTo(i*1.8+rnd(i)*.4+.05,-1.2);ctx.stroke();}
  ctx.lineCap='round';
  const flick=phase==='boss'||phase==='intro'?(rnd(Math.floor(time*12))<.15?.05:.25):.25;
  for(let i=Math.floor((L-2)/9);i<(R+2)/9;i++){const x=i*9+4;ctx.strokeStyle='rgba(20,18,16,.55)';ctx.lineWidth=.07;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,3.1);ctx.quadraticCurveTo(x,3.4,x+.5,3.35);ctx.stroke();
    ctx.fillStyle='rgba(20,18,16,.55)';ctx.beginPath();ctx.moveTo(x+.3,3.35);ctx.lineTo(x+.75,3.35);ctx.lineTo(x+.62,3.18);ctx.lineTo(x+.43,3.18);ctx.fill();
    ctx.fillStyle=`rgba(255,240,180,${flick})`;ctx.beginPath();ctx.moveTo(x+.43,3.18);ctx.lineTo(x+.62,3.18);ctx.lineTo(x+1.4,0);ctx.lineTo(x-.35,0);ctx.fill();}
  for(let i=Math.floor(L/2.2);i<R/2.2;i++){if(rnd(i*5.3)>.35)continue;const x=i*2.2+1;ctx.strokeStyle='rgba(20,18,16,.4)';ctx.lineWidth=.04;ctx.strokeRect(x,0,.5,.62);ctx.beginPath();ctx.moveTo(x-.05,.66);ctx.lineTo(x+.55,.66);ctx.stroke();ctx.beginPath();ctx.moveTo(x+.12,.1);ctx.lineTo(x+.12,.52);ctx.moveTo(x+.25,.1);ctx.lineTo(x+.25,.52);ctx.moveTo(x+.38,.1);ctx.lineTo(x+.38,.52);ctx.stroke();}
  ctx.strokeStyle='#141210';ctx.lineWidth=.07;ctx.beginPath();ctx.moveTo(L,0);for(let x=L;x<R;x+=.4)ctx.lineTo(x,Math.sin(x*2.7)*.012+Math.sin(x*.9)*.01);ctx.stroke();
  for(const s of stains){ctx.fillStyle=`rgba(20,18,16,${s.a})`;ctx.beginPath();ctx.ellipse(s.x,-.02,s.w,s.w*.28,0,0,TAU);ctx.fill();}
  drawItems();
  // marca do salto do chefe
  if(boss&&boss.leapX!=null&&boss.air){const x=boss.leapX,k=.5+.5*Math.sin(time*20);ctx.strokeStyle=`rgba(215,38,30,${.5+k*.4})`;ctx.lineWidth=.07;ctx.beginPath();ctx.ellipse(x,0,1.5,.16,0,0,TAU);ctx.stroke();ctx.beginPath();ctx.moveTo(x-.25,-.1);ctx.lineTo(x+.25,.1);ctx.moveTo(x-.25,.1);ctx.lineTo(x+.25,-.1);ctx.stroke();}
  for(const f of[P,...foes]){if(f.st==='rag')continue;const k=Math.max(.3,1-f.y*.25);ctx.fillStyle=`rgba(20,18,16,${.16*k})`;ctx.beginPath();ctx.ellipse(f.x,-.03,.45*f.sc*k,.07*k,0,0,TAU);ctx.fill();}
  // bastão caindo
  if(staff){ctx.save();ctx.translate(staff.x,staff.y);ctx.rotate(staff.rot);staffDraw([0,-.8],[0,.8]);ctx.restore();
    if(staff.landed){const b=Math.sin(time*6)*.12;ctx.save();ctx.translate(staff.x,2+b);ctx.scale(1,-1);ctx.font=`.5px 'Permanent Marker',cursive`;ctx.textAlign='center';ctx.lineWidth=.1;ctx.strokeStyle='#fffaf0';ctx.strokeText('PEGUE!',0,0);ctx.fillStyle='#d7261e';ctx.fillText('PEGUE!',0,0);ctx.restore();}}
  // fantasmas
  for(const g of ghosts){ctx.globalAlpha=g.t/.28*.25;ctx.strokeStyle=boss&&boss.rage?'#d7261e':'#141210';ctx.lineCap='round';const lw=.09*g.sc,k=g.k;line([k.hip,k.neck],lw);line([k.hip,k.k1,k.f1],lw);line([k.hip,k.k2,k.f2],lw);line([k.neck,k.e1,k.h1],lw);line([k.neck,k.e2,k.h2],lw);ctx.beginPath();ctx.arc(k.head[0],k.head[1],.19*g.sc,0,TAU);ctx.fillStyle=ctx.strokeStyle;ctx.fill();}
  ctx.globalAlpha=1;
  // rastros
  for(const f of[P,...foes]){if(f.trail.length<2)continue;const red=f.isBoss;ctx.lineCap='round';for(let i=1;i<f.trail.length;i++){const a=f.trail[i-1],b=f.trail[i],al=Math.min(a.t,b.t)/.2;ctx.strokeStyle=red?`rgba(215,38,30,${al*.5})`:`rgba(20,18,16,${al*.3})`;ctx.lineWidth=(f.weapon||red?.22:.16)*f.sc*(i/f.trail.length);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}}
  const order=[...foes].sort((a,b)=>(a.st==='rag')-(b.st==='rag'));
  for(const f of order)f.st==='rag'?drawBody(rag2k(f),f,false):drawBody(skel(f),f,true);
  P.st==='rag'?drawBody(rag2k(P),P,false):drawBody(skel(P),P,true);
  // aviso
  for(const f of foes){if(f.st==='atk'&&f.a&&f.at/f.a.dur<f.a.wind&&f.a.dmg!==0||f.st==='atk'&&f.a&&f.a.thr&&f.at/f.a.dur<f.a.wind){const k=skel(f);ctx.fillStyle='#d7261e';ctx.save();ctx.translate(k.head[0],k.head[1]+.45*f.sc);ctx.scale(1,-1);ctx.fillRect(-.04,-.28,.08,.2);ctx.beginPath();ctx.arc(0,.02,.045,0,TAU);ctx.fill();ctx.restore();
    if(f.isBoss&&(f.a.dash||f.a.thr)){const s=.2+.25*Math.abs(Math.sin(time*30));ctx.strokeStyle='#fffaf0';ctx.lineWidth=.04;const hx=k.h1[0],hy=k.h1[1];ctx.beginPath();ctx.moveTo(hx-s,hy);ctx.lineTo(hx+s,hy);ctx.moveTo(hx,hy-s);ctx.lineTo(hx,hy+s);ctx.stroke();}}}
  // adagas voando
  for(const pr of projs){ctx.save();ctx.translate(pr.x,pr.y);ctx.rotate(pr.rot);dagger([-.25,0],[-.4,0],1,'#0b0908');ctx.restore();
    if(!pr.deco&&pr.from!==P){ctx.strokeStyle='rgba(215,38,30,.35)';ctx.lineWidth=.04;ctx.setLineDash([.15,.12]);ctx.beginPath();ctx.moveTo(pr.x,pr.y);ctx.lineTo(pr.x+Math.sign(pr.vx)*4,pr.y);ctx.stroke();ctx.setLineDash([]);}}
  for(const p of parts){
    if(p.k==='dust'){ctx.fillStyle=`rgba(20,18,16,${p.t/.6*.12})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(1.6-p.t),0,TAU);ctx.fill();}
    else if(p.k==='spark'){ctx.strokeStyle=`rgba(255,250,235,${p.t/.35})`;ctx.lineWidth=.035;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*.04,p.y-p.vy*.04);ctx.stroke();}
    else if(p.k==='ash'){ctx.fillStyle='rgba(20,18,16,.35)';ctx.fillRect(p.x,p.y,p.r*2,p.r);}
    else{ctx.fillStyle='#141210';ctx.beginPath();ctx.ellipse(p.x,p.y,p.r*1.4,p.r,Math.atan2(p.vy,p.vx),0,TAU);ctx.fill();}}
  for(const e of fx){const k=e.t/e.T;
    if(e.k==='ring'){ctx.strokeStyle=`rgba(20,18,16,${k})`;ctx.lineWidth=.06*k;ctx.beginPath();ctx.ellipse(e.x,e.y,.2+(1-k)*1.8,e.y<.2?.08+(1-k)*.25:.2+(1-k)*1.3,0,0,TAU);ctx.stroke();}
    else{const r=(e.big?.62:.4)*(1.25-k*.5);ctx.fillStyle='#fffaf0';ctx.strokeStyle='#141210';ctx.lineWidth=.045;ctx.beginPath();for(let i=0;i<18;i++){const a=i*Math.PI/9+e.x,rr=i%2?r*.42:r*(.8+rnd(i+e.y)*.4);ctx.lineTo(e.x+Math.cos(a)*rr,e.y+Math.sin(a)*rr);}ctx.closePath();ctx.fill();ctx.stroke();}}
  ctx.restore();
  // escuridão do chefe
  if(dark>.01){const v=ctx.createRadialGradient(W/2,gy-S,Math.min(W,H)*.25,W/2,gy-S,Math.max(W,H)*.75);v.addColorStop(0,'rgba(14,10,9,0)');v.addColorStop(1,`rgba(14,10,9,${dark})`);ctx.fillStyle=v;ctx.fillRect(-40,-40,W+80,H+80);
    if(boss&&boss.rage&&phase==='boss'){ctx.fillStyle=`rgba(150,20,10,${.06+.03*Math.sin(time*4)})`;ctx.fillRect(-40,-40,W+80,H+80);}}
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const w of words){const x=(w.x-camX)*sz+W/2,y=gy-w.y*sz,k=Math.min(1,w.t/.3),sc=1+(1-Math.min(1,(.8-w.t)/.1))*.6;
    ctx.save();ctx.translate(x,y);ctx.rotate(w.rot);ctx.scale(sc,sc);ctx.globalAlpha=k;ctx.font=`${Math.round(sz*(w.big?.62:.45))}px 'Permanent Marker',cursive`;
    ctx.lineWidth=sz*.09;ctx.strokeStyle='#fffaf0';ctx.strokeText(w.txt,0,0);ctx.fillStyle=w.col||(w.big?'#d7261e':'#141210');ctx.fillText(w.txt,0,0);ctx.restore();}
  if(combo>1){const pop=1+comboPop*.35;ctx.save();ctx.translate(W-Math.max(80,S*1.2),H*.44);ctx.rotate(-.08);ctx.scale(pop,pop);
    ctx.font=`${Math.round(Math.min(64,S*.9))}px 'Permanent Marker',cursive`;ctx.lineWidth=8;ctx.strokeStyle='#fffaf0';ctx.strokeText(combo+'x',0,0);ctx.fillStyle='#d7261e';ctx.fillText(combo+'x',0,0);
    ctx.font=`900 ${Math.round(Math.min(18,S*.28))}px Nunito,sans-serif`;ctx.fillStyle='#141210';ctx.fillText('COMBO'+(mult()>1?' · x'+mult():''),0,S*.48);const rk=rank();if(rk){ctx.font=`${Math.round(Math.min(46,S*.7))}px 'Permanent Marker',cursive`;ctx.lineWidth=6;ctx.strokeText(rk,-S*1.1,-S*.05);ctx.fillStyle='#141210';ctx.fillText(rk,-S*1.1,-S*.05);}ctx.restore();}
}

// ---------- controles ----------
const joy=$('joy'),knob=$('knob');let jid=null,jox=0,joy0=0;
function homeJoy(){const x=Math.max(90,W*.13),y=H-Math.max(100,H*.2);joy.style.left=x+'px';joy.style.top=y+'px';jox=x;joy0=y;}
function setKnob(dx,dy){knob.style.transform=`translate(${dx}px,${dy}px)`;}
const rr=()=>root.getBoundingClientRect();
$('zl').addEventListener('pointerdown',e=>{if(state!=='play')return;e.preventDefault();const r=rr();jid=e.pointerId;jox=Math.max(70,Math.min(e.clientX-r.left,W/2-70));joy0=Math.max(70,Math.min(e.clientY-r.top,H-70));joy.style.left=jox+'px';joy.style.top=joy0+'px';try{e.target.setPointerCapture(jid)}catch(_){}move(e);});
$('zl').addEventListener('pointermove',e=>{if(e.pointerId===jid)move(e);});
function move(e){const r=rr();let dx=e.clientX-r.left-jox,dy=e.clientY-r.top-joy0;const d=Math.hypot(dx,dy),R=56;if(d>R){dx*=R/d;dy*=R/d;}setKnob(dx,dy);inp.jx=dx/R;inp.jy=dy/R;}
for(const ev of['pointerup','pointercancel','lostpointercapture'])$('zl').addEventListener(ev,e=>{if(e.pointerId!==jid)return;jid=null;inp.jx=inp.kx;inp.jy=inp.ky;setKnob(0,0);homeJoy();});
function press(){atkBuf=.25;$('atk').classList.add('on');setTimeout(()=>{if(!dead)$('atk').classList.remove('on');},90);}
$('zr').addEventListener('pointerdown',e=>{if(state!=='play')return;e.preventDefault();press();});
const KD={},KM={ArrowLeft:'L',KeyA:'L',ArrowRight:'R',KeyD:'R',ArrowUp:'U',KeyW:'U',ArrowDown:'D',KeyS:'D'};
function keyAxes(){inp.kx=(KD.R?1:0)-(KD.L?1:0);inp.ky=(KD.D?1:0)-(KD.U?1:0);if(jid===null){inp.jx=inp.kx;inp.jy=inp.ky;setKnob(inp.kx*40,inp.ky*40);}}
const typing=e=>e.target&&e.target.closest&&e.target.closest('input,textarea,select,[contenteditable="true"],dialog[open]');
const onKD=e=>{
  if(typing(e)||!root.isConnected||!root.offsetParent)return;
  if(state!=='play'&&(e.code==='Enter'||e.code==='Space')){if(e.target&&e.target.closest&&e.target.closest('button,a'))return;e.preventDefault();go();return;}
  if(KM[e.code]){KD[KM[e.code]]=1;keyAxes();e.preventDefault();}
  if(['Space','KeyZ','KeyJ','KeyK','KeyX'].includes(e.code)&&!e.repeat&&state==='play'){e.preventDefault();press();}
};
const onKU=e=>{if(KM[e.code]){KD[KM[e.code]]=0;keyAxes();}};
addEventListener('keydown',onKD);addEventListener('keyup',onKU);

function go(){const m=opts.mode?opts.mode():'play';if(!m)return;start(false,m==='practice');}
function start(toBoss,prac){
  initAudio();if(AC&&AC.state==='suspended')AC.resume();
  practice=!!prac;liveT=1.5;
  state='play';reset();$('overlay').classList.add('hidden');root.classList.add('running');if(opts.onBegin)opts.onBegin(practice);if(!practice&&opts.onStart)opts.onStart();
  if(toBoss){wave=FINAL;beginDrop();}else nextWave();
}
function stats(won){return{score,wave:phase==='waves'?wave:8,kills,combo:maxCombo,won:!!won};}
function over(won){
  state='over';stopMusic();mUI();root.classList.remove('running');if(!practice&&opts.onEnd)opts.onEnd(stats(won));const rec=score>best;if(rec){best=score;try{localStorage.setItem('palito_best2',best)}catch(e){}}
  const atBoss=!won&&(phase==='boss'||phase==='intro'||phase==='drop'||phase==='armed');
  $('title').textContent=won?'Vitória!':'Nocaute!';
  $('msg').textContent=won?`Você sobreviveu ao 1 contra 8 e derrotou o Lâmina. ${score.toLocaleString('pt-BR')} pontos, ${kills} no chão, maior combo ${maxCombo}x.`
    :atBoss?`O Lâmina venceu essa. Ele ficou com ${Math.max(0,Math.round(boss?boss.hp:0))} de vida.`
    :`${score.toLocaleString('pt-BR')} pontos. Você derrubou ${kills} ${kills===1?'boneco':'bonecos'} e chegou na onda ${wave} de ${FINAL}. Maior combo: ${maxCombo}x.`;
  $('msg2').textContent=atBoss?'Ele defende quando está parado. Espere ele atacar, desvie e bata na volta. O bastão rebate as adagas.':(rec?'Novo recorde!':'Recorde: '+best.toLocaleString('pt-BR')+' pontos. Dica: encha o anel do botão batendo e solte o especial.');
  if(practice)$('msg2').textContent='Treino: esses pontos não contam no desafio. '+$('msg2').textContent;
  $('overlay').classList.remove('hidden');hud(true);if(opts.onOver)opts.onOver();
}
$('btn').addEventListener('click',go);

// ---------- loop ----------
let last=performance.now(),acc=0;const STEP=1/120;
function frame(t){
  const rdt=Math.min(.05,(t-last)/1000);last=t;
  shakeT=Math.max(0,shakeT-rdt);if(shakeT<=0)shakeA=0;zoom*=Math.exp(-rdt*4);comboPop*=Math.exp(-rdt*10);
  if(slowT>0){slowT-=rdt;if(slowT<=0)slow=0;}
  if(state==='play'){
    if(stop>0)stop-=rdt;
    else{acc+=rdt*(slow?slow:1);let n=0;while(acc>=STEP&&n<12){update(STEP);acc-=STEP;n++;}if(n>=12)acc=0;}
    hud();
    if(!practice&&opts.onLive){liveT-=rdt;if(liveT<=0){liveT=2;opts.onLive(stats(false));}}
    if(overT>0){overT-=rdt;if(overT<=0)over(false);}
  }else{time+=rdt;if(state==='menu'){camX+=rdt*.6;P.x=camX;animate(P,rdt);}for(const f of foes)if(f.st==='rag')stepRag(f,rdt);}
  draw();if(!dead)raf=requestAnimationFrame(frame);
}
resize();reset();raf=requestAnimationFrame(frame);

return {
  get state() { return state; },
  get practice() { return practice; },
  get score() { return score; },
  panel(html) { const x = $('extra'); if (x.innerHTML !== html) x.innerHTML = html; },
  button(label) { const b = $('btn'); b.hidden = !label; if (label && b.textContent !== label) b.textContent = label; },
  pos(text) { const p = $('pos'); if (p.textContent !== text) p.textContent = text; },
  ticker(text) { const t = $('ticker'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); },
  destroy() {
    dead = true; cancelAnimationFrame(raf); ro.disconnect(); stopMusic();
    removeEventListener('keydown', onKD); removeEventListener('keyup', onKU);
    try { AC && AC.close(); } catch (e) { /* já fechado */ }
    root.innerHTML = '';
  },
};
}
