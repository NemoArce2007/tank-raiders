/* Hand drawn sprites, lit from the upper left. Native terrain resolution = 24px per cell. */
const T=24,edge=18;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function brush(c){
  const r=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h)};
  const cut=(x,y,w,h,i,col)=>{r(x+i,y,w-2*i,h,col);for(let j=1;j<=i;j++)r(x+i-j,y+j,w-2*i+2*j,h-2*j,col)};
  const poly=(v,col)=>{c.fillStyle=col;c.beginPath();for(let i=0;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.closePath();c.fill()};
  const oval=(x,y,a,b,col)=>{for(let k=-b;k<=b;k++){const w=Math.round(a*Math.sqrt(1-sq(k/(b+.25))));r(x-w,y+k,2*w+1,1,col)}};
  const pixels=(x,y,m,p)=>m.split('/').forEach((s,j)=>[...s].forEach((ch,i)=>{if(p[ch])r(x+i,y+j,1,1,p[ch])}));
  return {r,cut,oval,pixels,poly};
}
function tile(w,h,draw){
  const el=canvas(w,h),c=el.getContext('2d');c.imageSmoothingEnabled=false;draw(brush(c),c);return el;
}
const outline='#101c3a',cream='#fff9d6';
const star='....a..../....a..../...aaa.../aaaaaaaaa/.aaaaaaa./..aaaaa../..aaaaa../.aaa.aaa./.a.....a.';
const palette=[
  ['#0d2360','#1341ae','#196af1','#209fff','#63dbff','#e2fffb'],
  ['#651932','#ac2140','#e6363b','#ff5749','#ff9966','#fff6c9'],
  ['#0a366d','#0658a6','#0874ca','#0aa7f1','#75ecff','#e2ffff'],
  ['#16244b','#354e81','#43639e','#6887bb','#9bbcea','#f3fffd'],
  ['#8f341e','#cc5508','#f29410','#ffbd21','#ffdd62','#fff2c0'],
  ['#302283','#5434c2','#7e48e7','#a565ff','#d692ff','#fff6ff'],
  ['#074356','#087d7f','#00bba4','#22e3a6','#86ffb9','#eeffd1']
];
function tankSprite(color,weapon,track,flash=false){
  return tile(48,52,({r,cut,oval,pixels})=>{
    const p=palette[color], ap=weapon==='ap',multi=['spread','repair'].includes(weapon), gun=weapon==='repair'?'#39ffba':ap?'#ff6c28':'#ffba23';
    const mech=outline;
    // Tracks, treads and suspension
    cut(7,14,34,32,4,mech);
    for(const x of [6,32]){
      cut(x,11,10,36,2,mech);cut(x+2,13,6,31,1,'#343453');
      for(let j=12+track;j<44;j+=5){
        r(x+1,j,8,3,'#202442');r(x+1,j,7,2,'#56627e');r(x+2,j,3,1,'#a2afc3');r(x+8,j,1,2,'#37415a');
      }
    }
    cut(12,13,24,33,2,mech);cut(13,14,22,30,2,p[0]);
    cut(13,14,22,26,2,p[2]);r(14,14,19,3,p[4]);r(14,17,19,1,p[3]);
    r(16,15,4,25,'#e77712');r(16,14,4,22,'#ffce26');r(16,14,4,2,'#fff5a4');
    for(const x of [7,32]){
      cut(x,15,9,26,1,mech);r(x+1,16,7,21,p[1]);r(x+1,16,6,18,p[3]);r(x+1,17,1,15,p[4]);
      r(x+1,16,6,2,p[5]);r(x+2,19,5,5,p[0]);r(x+2,19,5,4,gun);r(x+3,19,3,3,'#fffbd0');
      r(x+2,34,5,3,p[0]);r(x+2,35,4,2,'#ff4834');r(x+2,35,2,1,'#ffae4c');
    }
    for(let j=0;j<3;j++){r(18,37+2*j,12,1,mech);r(18,38+2*j,10,1,p[2])}
    if(color===3){
      for(const x of [4,35])for(const y of [17,28]){
        cut(x,y,9,12,2,mech);cut(x+1,y+1,7,9,1,p[1]);r(x+1,y+1,7,6,p[3]);r(x+1,y+1,7,1,p[5]);r(x+3,y+4,3,1,'#ffdf72')
      }
    }
    // Recessed muzzle
    for(const x of multi?[16,24,32]:[24]){
      const w=multi?3:ap?6:4,y=(x===24?1:6)+(flash?3:0);
      cut(x-w,y+2,w*2,21-y,1,mech);r(x-w+2,y+3,w*2-3,17-y,'#446187');r(x-w+2,y+4,2,16-y,'#bcdaec');
      cut(x-w-1,y,w*2+2,8,1,mech);r(x-w+1,y+1,w*2-2,5,p[2]);r(x-w+1,y+1,2,5,p[4]);r(x-w+1,y+4,w*2-2,2,gun);r(x-w+2,y+4,2,2,'#fff0aa');
    }
    cut(12,16,24,23,5,mech);cut(14,17,20,20,4,p[0]);cut(14,17,20,17,4,p[2]);
    cut(14,17,19,15,4,p[3]);cut(15,18,17,14,3,p[2]);r(18,17,12,2,p[4]);r(18,17,7,1,p[5]);r(15,20,3,3,p[4]);
    r(29,21,2,10,gun);r(18,32,12,1,p[1]);
    if(weapon==='repair'){r(19,24,9,3,'#86ff97');r(22,21,3,9,'#b4ffc8')}
    else if(color===3){pixels(19,21,'aaaaaaaaa/a.......a/a..aaa..a/a..aaa..a/a..aaa..a/a.......a/.a.....a./..aa.aa../....a....',{a:'#fff0a2'})}
    else if(color===1){pixels(19,21,'aa.....aa/aaa...aaa/.aaa.aaa./..aaaaa../...aaa.../aa..a..aa/.aa...aa./..aa.aa../...aaa...',{a:'#fff2db'})}
    else pixels(19,21,star,{a:color===2?'#b2fcff':'white'});
  });
}
function block(c,seed){
  const rng=randomStream(2154+seed);
  return tile(24,30,({r,cut,oval,pixels})=>{
    if(c==='b'){
      r(0,2,24,28,'#752c29');
      for(let y=0;y<24;y+=12){
        r(1,y+1,22,10,'#bb4223');r(1,y+1,22,7,'#e8622f');
        r(1,y+1,22,2,'#ffb45f');r(1,y+3,2,5,'#ff9040');r(22,y+2,1,7,'#a24724');
        r(2,y+1,8,1,'#ffda85');r(3+rng()*13,y+4,3,2,'#f87a39');
        r(8+rng()*10,y+8,4,1,'#d85d26');if(rng()<.5)r(18,y+5,2,1,'#c54824');
      }
      r(1,24,22,4,'#973328');r(2,24,3,4,'#af4124');r(21,23,2,4,'#953128');
    }else if(c==='f'){
      // Must read as masonry even at small sizes.
      r(0,1,24,29,'#78452b');r(1,24,22,4,'#b06715');
      for(let y=0;y<24;y+=12){
        const seam=y?8:16;
        for(const [a,b] of [[1,seam-1],[seam+1,23]]){
          r(a,y+1,b-a,10,'#d07a12');r(a,y+1,b-a,8,'#ffc321');
          r(a,y+1,b-a,2,'#fff399');r(a,y+3,2,5,'#ffdf45');
          r(a+2,y+3,2,1,'#ffe986');r(b-3,y+7,2,1,'#e89419');
        }
      }
    }else if(c==='s'||c==='h'){
      cut(0,0,24,30,2,'#273755');cut(1,2,22,26,1,'#475876');
      r(2,22,3,6,'#71809a');r(17,22,2,6,'#263963');r(19,22,2,6,'#364369');
      cut(1,1,22,22,2,'#607597');cut(1,1,21,20,2,'#d4e6ec');cut(3,3,18,17,1,'#94adbf');
      r(3,1,16,1,'#fff9ed');r(21,4,1,14,'#8aa2bd');r(4,19,15,1,'#6a81a1');
      {
        for(let i=0;i<11;i++){r(i+6,6+i,2,2,'#a9c0cf');r(i+6,16-i,2,2,'#a9c0cf')}
        cut(9,9,6,6,1,c==='s'?'#7c94b3':'#566789');r(10,10,4,3,c==='s'?'#90a9bb':'#ffc430');
      }
      for(const x of [3,18])for(const y of [3,17]){r(x,y,3,3,'#526788');r(x,y,2,2,'#e0e4de')}
    }
  });
}
function shrub(seed,l){
  const rng=randomStream(seed*4483+218);
  const p=l===3?['#6c3531','#a84c2d','#e96b21','#fc932e','#ffc440','#fff296']:
  l===5?['#103552','#0d625d','#158a6d','#25aa72','#61d374','#caf48d']:['#174553','#15714a','#249733','#56be2a','#93e239','#d0f449'];
  return tile(30,32,({r,cut,oval})=>{
    cut(2,5,26,26,5,p[0]);cut(2,4,26,24,4,p[1]);cut(2,2,26,23,4,p[2]);
    cut(4,2,23,20,4,p[3]);cut(6,2,17,15,3,p[4]);
    for(let i=0;i<39;i++){
      const x=2+Math.floor(rng()*24),y=2+Math.floor(rng()*24),v=(y+x*.22)/7;
      const n=clip(4-Math.floor(v+rng()*.95),1,4);
      cut(x-2,y-1,6,5,1,p[n]);r(x-1,y-1,4,2,p[n+1]);r(x+2,y+1,1,1,p[n+1]);
    }
    for(let i=0;i<6;i++)r(3+rng()*20,3+rng()*14,2,2,p[5]);
  });
}
function padSprite(){
  return tile(T*2,T*2,({r,cut})=>{
    cut(0,0,48,48,5,'#467863');cut(1,1,46,46,4,'#163e5c');cut(3,3,42,41,3,'#27acb1');cut(4,4,40,39,3,'#0e667d');
    for(let x=9;x<=39;x+=5)r(x,5,1,37,'#217b8b');
    for(let j=11;j<39;j+=14)for(let i=-11;i<=11;i++){
      const y=j+Math.round(Math.abs(i)*.6);r(24+i,y+2,1,6,'#0e4157');r(24+i,y,1,5,'#15eddf');r(24+i,y,1,2,'#d3ffbd')
    }
    for(const x of [5,40])for(const y of [6,38])r(x,y,3,3,cream);
  });
}
function hqSprite(team){
  const p=palette[team];
  return tile(64,74,({r,cut,oval,pixels})=>{
    cut(1,15,62,57,10,outline);cut(3,16,58,53,9,p[0]);cut(3,12,58,50,8,outline);cut(5,14,54,46,7,p[2]);
    cut(6,15,52,40,7,p[4]);cut(9,18,46,37,6,p[1]);cut(11,20,42,34,5,'#203454');
    for(const x of [7,46])for(const y of [15,49]){
      cut(x-1,y-1,12,13,2,outline);cut(x,y,10,10,2,p[2]);r(x+2,y,6,2,p[4]);r(x+3,y+4,4,3,'#ffdc51')
    }
    cut(15,20,34,36,6,outline);cut(17,20,30,33,6,p[1]);cut(17,18,30,31,6,p[3]);cut(19,20,26,28,5,p[2]);r(22,18,20,2,p[5]);
    for(let x=22;x<41;x+=4)r(x,60,2,5,p[3]);
    const s=star.split('/');s.forEach((line,j)=>[...line].forEach((v,i)=>{if(v==='a')r(23+i*2,24+j*2,2,2,cream)}));
    r(31,0,2,20,outline);cut(30,0,4,4,1,'#ffbd24');r(33,2,16,10,p[1]);r(33,2,13,8,p[3]);r(33,2,13,2,p[4]);r(48,5,5,8,p[2]);
  })
}
function crate(gold){
  const p=gold?['#793526','#e48421','#ffba20','#fff3a6']:['#374461','#638397','#a7cdd5','#edfffd'];
  return tile(38,43,({r,cut,pixels})=>{
    cut(0,0,38,43,4,outline);cut(2,2,34,39,3,p[0]);cut(2,2,34,34,3,p[1]);cut(3,1,32,31,3,p[2]);
    r(5,2,28,2,p[3]);cut(6,6,26,24,2,outline);cut(7,7,24,22,2,gold?'#b94b16':'#276790');
    for(let x of [3,30])for(let y of [4,30]){r(x,y,4,4,p[0]);r(x,y,3,3,p[3])}
    const ch=gold?'....aa../...aa.../..aa..../.aaaaaa./...aaa../...aa.../..aa..../..a.....':'..aaaa../.aa..aa./.aa..aa./....aa../...aa.../...aa.../......../...aa...';
    ch.split('/').forEach((row,y)=>[...row].forEach((c,x)=>{if(c==='a')r(11+2*x,10+2*y,2,2,gold?'#ffdc3c':'#e0ffff')}));
  });
}
const symbols={
 ap:'.....a...../....aaa..../...aaaaa.../...a...a.../...aaaaa.../...aaaaa.../...aaaaa.../...aaaaa.../.........../...aaaaa.../...........',
 spread:'.....a...../....aaa..../.a..aaa..a./aaa.aaa.aaa/.aa.....aa./.aaa...aaa./..aa.a.aa../...aaaaa.../....aaa..../....aaa..../...........',
 heal:'.........../....aaa..../....aaa..../....aaa..../.aaaaaaaaa./.aaaaaaaaa./.aaaaaaaaa./....aaa..../....aaa..../....aaa..../...........',
 repair:'....aaa..../...aaaaa.../..aaaaaaa../..aa...aa../..aaa.aaa../..a.....a../..aaa.aaa../..aa...aa../..aaaaaaa../.........../..aaaaaaa..',
 ghost:'.........../...aaaaa.../..aaaaaaa../.aaaaaaaaa./.aa..a..aa./.aa..a..aa./.aaaaaaaaa./.aaaaaaaaa./.aa.aaa.aa./.a...a...a./...........',
 jump:'......aaa../.....aaa.../....aaa..../...aaa...../..aaaaaaaa./.aaaaaaaa../.....aaa.../....aaa..../...aaa...../...aa....../..a........',
 breach:'.......aa../......aaaa./......a..aa/......aa.aa/.....aaaaa./..a.aaa..../.aaaaa...../.aaaaa...../aaaaaaa..../aaaaaa...../aaaa.......'
};
function badge(kind){
  return tile(32,34,({r,cut,pixels})=>{
    cut(0,0,32,34,6,outline);cut(2,2,28,30,5,'#373b72');cut(2,2,28,27,5,KIT[kind][2]);r(7,2,18,2,'#ffffffac');
    pixels(10,11,symbols[kind],{a:'#123761'});
    symbols[kind].split('/').forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='a'){r(5+i*2,7+j*2,2,2,'#15336a88');r(5+i*2,5+j*2,2,2,kind==='breach'?'#bbff73':'white')}}))
  });
}
const sprites={},iconArt={};
for(const type of Object.keys(KIT))iconArt[type]=badge(type);
function prepareSprites(l){
  for(let i=0;i<8;i++){
    for(const c of 'bshf')sprites[c+i]=block(c,i);
    sprites['g'+i]=shrub(i,l);
  }
  for(let col=0;col<palette.length;col++)for(const k of ['','ap','spread','repair'])for(const tr of [0,1,2])for(const rec of [0,1])
    sprites['tank'+col+k+tr+rec]=tankSprite(col,k,tr,rec);
  sprites.acc=padSprite();sprites.hq=[hqSprite(0),hqSprite(1)];sprites.box=[crate(false),crate(true)];
}
