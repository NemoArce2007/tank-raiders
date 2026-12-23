let vw=0,vh=0,dpr=1,scale=1,unit=1,cam={x:CX,y:0},field=null,revision=-1,radar=null;
const view=document.getElementById('screen'),g=view.getContext('2d',{alpha:false});
const {r:rect,poly,cut:bevel}=brush(g);
let particles=[],tags=[],tracks=[],wrecks=[],pulse=0,shake=0,chat=[],alert=null,streak=null,enemyFlare=0;
const font='"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
function size(){
  const density=Math.min(devicePixelRatio||1,2,Math.sqrt(3400000/(innerWidth*innerHeight)));
  // Reassigning canvas.width clears the whole battlefield, even at the same size.
  if(vw===innerWidth&&vh===innerHeight&&dpr===density)return false;
  vw=innerWidth;vh=innerHeight;dpr=density;
  view.width=vw*dpr;view.height=vh*dpr;g.imageSmoothingEnabled=false;
  scale=cameraScale(vw,vh);unit=clip(Math.min(vw/1120,vh/700),.69,1.42);
  document.documentElement.style.setProperty('--u',unit+'px');
  return true;
}
function initArt(){
  prepareSprites(match.l);field=groundArt(match.l,match.map);revision=-1;
  particles=[];tags=[];tracks=[];wrecks=[];pulse=0;shake=0;chat=[];alert=null;streak=null;enemyFlare=0;
  cam={x:CX,y:4};
}
// Interpolate remote vehicles. For the driver, show this tick immediately
// and fill only the fraction since it, never projecting through terrain.
function rememberPoses(){
  for(const t of match.tanks){
    t.prevX=t.hp?t.x:null;t.prevY=t.y;t.prevFace=t.face;
  }
}
function interpolatePoses(tanks,alpha){
  for(const t of tanks){
    const f=t.prevX==null?1:alpha; // no interpolation across a respawn
    t.drawX=f===1?t.x:t.prevX+(t.x-t.prevX)*f;
    t.drawY=f===1?t.y:t.prevY+(t.y-t.prevY)*f;
    t.drawFace=f===1?t.face:t.prevFace+delta(t.prevFace,t.face)*f;
    if(!t.player||f===1||!t.hp||t.fly)continue;
    t.drawX=t.x;t.drawY=t.y;t.drawFace=t.face;
    const dx=t.x-t.prevX,dy=t.y-t.prevY;
    if(dx*input.x+dy*input.y<=0||len(dx,dy)>.13)continue;
    const x=t.x+dx*f,y=t.y+dy*f;
    if(match.clear(x,y)){t.drawX=x;t.drawY=y}
  }
}
function textAt(str,x,y,px,col='white',outlineW=3,align='center',family=font){
  g.font='1000 '+px+'px '+family;g.textAlign=align;g.textBaseline='middle';
  g.lineJoin='round';g.strokeStyle='#0e2141';g.lineWidth=outlineW;
  if(outlineW)g.strokeText(str,x,y);g.fillStyle=col;g.fillText(str,x,y);
}
function pop(o,str,col=cream){tags.push({x:o.x,y:o.y-.5,str,col,life:.8,max:.8})}
function fx(o,colors,n,v,life,w,gravity=9){
  for(let i=0;i<n;i++){
    const a=Math.random()*TAU,k=Math.random()*v,dt=life*(Math.random()*.6+.45);
    particles.push({x:o.x,y:o.y,dx:Math.cos(a)*k,dy:Math.sin(a)*k-1.6,life:dt,max:dt,gravity,col:colors[i%colors.length],w:w*(.5+Math.random())});
  }
}
function ring(o,rad,col){
  particles.push({ring:true,x:o.x,y:o.y,dx:0,dy:0,life:.32,max:.32,gravity:0,col,w:rad});
}
function updateArt(){
  for(const p of particles){p.x+=p.dx*DT;p.y+=p.dy*DT;p.dy+=p.gravity*DT;p.life-=DT}
  for(const t of tags){t.life-=DT;t.y-=DT*1.65}
  for(const t of tracks)t.life-=DT;
  particles=particles.filter(o=>o.life>0);tags=tags.filter(o=>o.life>0);tracks=tracks.filter(t=>t.life>0);
  for(const t of match.tanks)if(t.hp&&!t.fly&&t.moving&&match.visible(t,match.hero.team)&&match.elapsed%4===0){
    tracks.push({x:t.x,y:t.y,a:t.face,life:1.5});
    if(t.boost>0||Math.random()>.57)fx({x:t.x-Math.cos(t.face)*.7,y:t.y-Math.sin(t.face)*.7},t.boost>0?['#80ffff','#49ceef']:['#fff2c4','#ecce89'],2,.75,.28,.22,1);
  }
  shake*=.86;pulse*=.87;enemyFlare*=.971;
  for(const t of chat)t.life-=DT;
  chat=chat.filter(t=>t.life>0);
  if(alert&&(alert.life-=DT)<0)alert=null;
  if(streak&&(streak.life-=DT)<0)streak=null;
}
function announce(str,col='#ffdc49',life=2){alert={str,col,life,max:life}}
function shortName(s,max=5){
  const chars=Array.from(s);return chars.length>max?chars.slice(0,max).join('')+'…':s;
}
function onEvent(e,o){
  const p=match.hero;
  const here=dist(o,p)<12;
  switch(e){
    case 'shot':{
      if(here)sound(o.player?'shot':'pop');
      const dir=o.fireDir??o.angle;
      const m={x:o.x+Math.cos(dir)*.98,y:o.y+Math.sin(dir)*.98};
      fx(m,['#fff28b','white','#ff8f23'],6,2,.13,.22,2);break;
    }
    case 'hit':
      if(o.o.player){shake=5;pulse=.6;sound('hurt')}
      else if(o.killer===p){sound('hit')}
      if(o.o.base){announce(o.o.team!==p.team?'击中敌方基地！':'我方基地遭到攻击！',o.o.team!==p.team?'#ffdc49':'#ff8773',1.4);sound('alarm');enemyFlare=1}
      fx(o.o,['#fff4ab','#ff762e','#fff'],8,3,.23,.22);if(o.o.hp)pop(o.o,'−'+o.n,o.o.player?'#ff9885':'#fff4bb');break;
    case 'debris':
      fx(o,o.gold?['#ffc42d','#fff08a','#be6215']:o.brick?['#dc5825','#ffac4f','#922b26']:['#506184','#d1d8d6','#91b0bf'],9,3,.49,.28);
      if(here)sound('rock');break;
    case 'expire':fx(o,['#ffeba2','#fff'],3,.9,.15,.16,2);break;
    case 'spark':fx(o,['#eeffff','#fff667'],4,2,.21,.14);if(here)sound('tin');break;
    case 'boom':
      if(here||o.base){shake=7;sound('boom')}
      wrecks.push({x:o.x,y:o.y,a:o.face||0});if(wrecks.length>25)wrecks.shift();
      ring(o,2.1,'#fff1a2');fx(o,['#513a4b','#80504b','#393247'],16,3,.7,.58,3);
      fx(o,['#fc5b18','#ffb424','#ffeb61','#fffae5'],23,4,.52,.55,5);
      break;
    case 'kill':
      chat.unshift({a:o.killer,b:o.o,life:3.3});chat.length=Math.min(chat.length,3);
      if(o.killer===p){
        const n=p.streak;streak={life:1.6,str:n===1?'击毁 '+shortName(o.o.name):n+' 连击！',sub:n>=8?'势不可挡':n>=5?'火力全开':n>=3?'连战连捷':''};sound('kill')
      }break;
    case 'spawn':ring(o,1.7,'#cdfbff');if(o.player)sound('ready');break;
    case 'heal':pop(o,'+1','#67ff9b');break;
    case 'unbox':fx(o,['#ffe938','#fff','#ff792d'],19,3,.4,.33);if(here)sound('coin');break;
    case 'item':pop(o,KIT[o.type][0],'#ffe355');if(o.t.player)sound('coin');break;
    case 'jump':if(here)sound('jump');break;
    case 'blast':ring(o,4.2,'#85ffff');if(here){shake=6;sound('boom')}break;
    case 'open':announce(shortName(o.name)+'拾取绿铲 · 双方护墙已拆除','#bdff80',2.8);sound('alarm');break;
    case 'supply':announce('空投来袭 · 避开红圈','#a8ffff',1.8);sound('supply');break;
    case 'land':fx(o,['#ffe8b1','#cd9260'],14,4,.4,.29);if(here)sound('land');break;
    case 'tick':sound('tick');break;
  }
}
function circle(x,y,r,col,line=0){
  g.beginPath();g.arc(x,y,r,0,TAU);
  if(line){g.strokeStyle=col;g.lineWidth=line;g.stroke()}else{g.fillStyle=col;g.fill()}
}
function pip(x,y,w,h,hp,max,col){
  const step=w/max;
  rect(x-w/2-1.5,y-1.5,w+3,h+3,'#121c34');
  for(let i=0;i<max;i++){
    const sx=x-w/2+i*step;
    rect(sx,y,step-1,h,hp>i?col:'#4c4550');if(hp>i)rect(sx,y,step-1,1.4,'#ffffffa6')
  }
}
function cone(p){
  const a=input.aim??p.angle,x=p.drawX*T,y=p.drawY*T,r=TUNE.reach*T,h=TUNE.halfCone;
  const gradient=g.createRadialGradient(x,y,0,x,y,r);gradient.addColorStop(0,'#fffbea12');gradient.addColorStop(1,'#ffed7652');
  g.beginPath();g.moveTo(x,y);g.arc(x,y,r,a-h,a+h);g.closePath();g.fillStyle=gradient;g.fill();
  g.lineWidth=2;g.strokeStyle='#995e184a';g.stroke();g.strokeStyle='#ffef93d9';g.lineWidth=1.6;g.stroke();
  g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);
  g.strokeStyle='#fff4b266';g.lineWidth=1;g.stroke();
}
function drawTank(t){
  const x=t.drawX*T,y=t.drawY*T,z=t.fly?Math.sin(t.fly.p*Math.PI):0,me=t.player;
  const faded=(match.map[index(t.x,t.y)]==='g'||t.ghost>0)&&!t.reveal&&!t.fly;
  g.save();g.translate(x,y);
  g.scale(.9,.9);g.save();g.translate(1,5);g.rotate(t.drawFace+Math.PI/2);
  if(!t.ghost||t.team===match.hero.team||t.reveal)bevel(-17,-16,35,36,4,'#4825315c');g.restore();
  if(me){circle(0,0,22,'#85551e77',2.7);circle(0,0,22,'#fff591',1.6)}
  g.translate(0,-z*25-2);g.scale(1+z*.25,1+z*.25);g.rotate(t.drawFace+Math.PI/2);
  const spr=sprites['tank'+(me&&!t.team?match.kit.color:t.team?1:2)+t.gun+Math.floor(t.walk*5%3)+(t.fire>.05?1:0)];
  if(faded)g.globalAlpha=!match.visible(t,match.hero.team) ? .13 : .43;
  g.drawImage(spr,-24,-29);
  if(t.hit>.065){g.globalAlpha=.65;bevel(-17,-17,34,34,6,'#fff1c4')}
  if(t.fire>.064){
    g.rotate((t.fireDir??t.angle)-t.drawFace);
    poly([0,-41,2,-34,8,-34,4,-29,12,-25,3,-24,0,-19,-6,-24,-11,-29,-5,-30,-6,-36,-2,-33],'#ffff9c');
  }
  g.restore();
  if(t.protect>0){circle(x,y,23,'#bafdff33');circle(x,y,23+Math.sin(match.elapsed*.22)*2,'#ecffff',1.5)}
}
function nameplate(t){
  const x=t.drawX*T,y=t.drawY*T-29-(t.fly?Math.sin(t.fly.p*Math.PI)*31:0),me=t.player;
  pip(x,y,me?44:31,4.1,t.hp,t.max,me?'#82f33c':t.team?'#ff5043':'#32d5ff');
  if(me){
    const slots=match.capacity;
    for(let i=0;i<slots;i++){
      const bx=x-slots*5+1+i*10;
      bevel(bx,y-12,8,10,2,outline);rect(bx+1,y-5,6,2,'#9e702e');
      if(i<t.ammo){bevel(bx+1,y-11,6,7,1,'#ffdc35');rect(bx+2,y-10,2,4,cream);rect(bx+1,y-5,6,2,'#ff9d20')}
      else if(i===t.ammo)rect(bx+1,y-3-t.reload*8,6,t.reload*8,'#dfac43');
    }
    poly([x-4,y-19,x+4,y-19,x,y-14],outline);poly([x-3,y-18.5,x+3,y-18.5,x,y-15],'#fff55f')
  }else textAt(shortName(t.name),x,y-6.8,9.4,t.team?'#ffede1':'#e2ffff',2.3);
  if(t.gun)g.drawImage(iconArt[t.gun],x+(me?match.capacity*5+4:17),y-9,14,15)
}
function drawField(){
  const m=match,p=m.hero,tm=m.elapsed/60,vx=vw/scale/2,vy=vh/scale/2;
  const alpha=phase==='game'&&!m.result?clip(acc/DT,0,1):1;
  interpolatePoses(m.tanks,alpha);
  let tx=p.drawX,ty=p.drawY;
  if(count>0){
    // Pan down the centre lane first, then settle over the local spawn.
    const ease=t=>t*t*(3-2*t);
    const vertical=ease(clip((3.15-count)/1.34,0,1));
    const horizontal=ease(clip((1.81-count)/1.05,0,1));
    const target=m.bases[1-p.team].y;
    tx=CX+(p.x-CX)*horizontal;ty=target+vertical*(p.y-target);
  }
  if(phase!=='pause'){cam.x=tx;cam.y=ty}
  g.setTransform(dpr,0,0,dpr,0,0);g.imageSmoothingEnabled=false;
  const s=scale/T;
  const impact=()=>shake>.35?(Math.random()-.5)*shake:0;
  g.save();g.translate(vw/2-cam.x*scale+impact(),vh/2-cam.y*scale+impact());g.scale(s,s);
  const x0=Math.floor(cam.x-vx-2),x1=Math.ceil(cam.x+vx+2),y0=Math.floor(cam.y-vy-2),y1=Math.ceil(cam.y+vy+2);
  const offscreen=t=>t.x<x0||t.x>x1||t.y<y0||t.y>y1;
  g.drawImage(field,-edge*T,-edge*T);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    if(inside(x,y,m.height)&&m.map[index(x,y)]!=='~')continue;
    const a=x*87+y*12,b=Math.sin(tm*4+a);if(b<-.2)continue;
    const px=x*T+10+Math.cos(a*.81)*7+Math.cos(tm+a)*3,py=y*T+13+Math.sin(a*.13)*7;
    rect(px,py,Math.round(4+6*b),1,'#ffffff99');
    if(b>.8){rect(px+2,py-2,1,5,'#ffffffbf');rect(px+5,py+2,7,1,'#ffffff70')}
  }
  for(const t of tracks){
    if(offscreen(t))continue;
    g.save();g.globalAlpha=t.life*.15;g.translate(t.x*T,t.y*T);g.rotate(t.a+Math.PI/2);rect(-14,-1,5,3,'#633629');rect(9,-1,5,3,'#633629');g.restore()
  }
  for(const t of wrecks){
    if(offscreen(t))continue;
    g.save();g.translate(t.x*T,t.y*T);g.rotate(t.a);g.globalAlpha=.41;
    circle(0,0,11,'#6c4635');for(let i=0;i<8;i++){g.rotate(.785);rect(-2,9,4,5,'#6c4635')}circle(0,0,6,'#271a2e');
    rect(-15,-14,7,5,'#452630');rect(10,10,6,4,'#452630');g.restore()
  }
  if(p.hp&&!p.fly&&count<1.5)cone(p);
  for(let y=Math.max(0,y0);y<Math.min(m.height,y1);y++)for(let x=Math.max(0,x0);x<Math.min(W,x1);x++){
    const i=y*W+x,c=m.map[i],seed=(i*7+y*23)%8;
    if(c==='g'){
      g.drawImage(sprites['g'+seed],x*T-3,y*T-6);
    }else if(c==='>'){
      if(m.map[i-1]!=='>'&&m.map[i-W]!=='>')rect(x*T+6,y*T+38-((tm*40)%32),36,1.7,'#f2ffffa6')
    }else if(hard(c)||brick(c)){
      rect(x*T+2,y*T+3,T,T+2,'#532b383b');
      g.drawImage(sprites[c+seed],x*T,y*T-6)
    }
  }
  for(const h of m.bases){
    if(!h.hp)continue;
    const x=h.x*T,y=h.y*T;g.drawImage(sprites.hq[h.team],x-24,y-31,48,56);
    if(h.hit)circle(x,y,23,'#fff57988');
    pip(x,y-39,49,5,h.hp,4,h.team?'#ff4d3e':'#3ebfff');
    textAt(h.team!==p.team?'敌方基地':'我方基地',x,y-48,10,h.team?'#ffddd2':'#d2f7ff',3);
  }
  for(const o of m.loot){
    const x=o.x*T,y=o.y*T;if(o.life<3&&Math.cos(o.life*13)>.3)continue;
    circle(x,y,12,'#613f3835');circle(x,y,18,'#ffffcc38');
    g.drawImage(iconArt[o.type],x-15,Math.round(y-23+Math.sin(tm*5+o.x)*2),30,32);
    rect(x+12,y-21,2,7,'white');rect(x+10,y-19,6,2,'white')
  }
  for(const z of [...m.drops,...m.boxes]){
    const x=z.x*T,y=z.y*T;
    if(z.wait>0){
      circle(x,y,29,'#ff301d55');circle(x,y,26+Math.sin(tm*19)*3,'#f8382b',2);
      textAt('!',x,y,26,cream,3);
      const a=Math.pow(z.wait/2.25,1.35)*200;
      g.drawImage(sprites.box[+(z.type==='jump')],x-19,y-22-a);
      g.save();g.translate(x+Math.sin(z.wait*3)*7,y-a-42);
      poly([-28,-4,-3,-36,0,-36,28,-4],'#f25137');g.beginPath();g.arc(0,-4,28,Math.PI,TAU);g.fill();
      poly([-11,-4,-4,-32,5,-32,12,-4],'#fff2ce');g.lineWidth=1;g.strokeStyle='#614555';
      for(let a of [-27,-11,11,27]){g.beginPath();g.moveTo(a,-4);g.lineTo(a*.46,22);g.stroke()}g.restore()
    }else{
      g.drawImage(sprites.box[+(z.type==='jump')],x-19,y-24);if(z.hit)rect(x-17,y-19,34,30,'#ffffcc88');
      pip(x,y-31,35,3,z.hp,4,'#ffdf64')
    }
  }
  const tanks=m.tanks.filter(t=>t.hp&&m.visible(t,p.team)).sort((a,b)=>(a.fly?100:a.y)-(b.fly?100:b.y));
  // A cloaked opponent has a faint hull, without a name, radar dot or aim lock.
  for(const t of m.tanks)if(t.hp&&t.team!==p.team&&t.ghost>0&&!offscreen(t)&&!m.visible(t,p.team)&&m.map[index(t.x,t.y)]!=='g')drawTank(t);
  for(const t of tanks)if(!offscreen(t))drawTank(t);
  for(const b of m.shots){
    if(offscreen(b))continue;
    const back=(1-alpha)*DT;
    g.save();g.translate((b.x-b.dx*back)*T,(b.y-b.dy*back)*T);g.rotate(b.dir);
    if(b.ap)g.scale(1.37,1.37);
    const col=b.ap?'#ffc126':b.kind==='repair'?'#00bb87':b.t.team?'#f5391d':'#ff991f';
    poly([-23,0,1,-5,1,5],col+'91');bevel(-9,-4,15,8,3,outline);bevel(-9,-3,13,6,2,col);bevel(-4,-2,7,4,1,'#fffad3');g.restore()
  }
  for(const o of particles){
    if(!o.ring&&offscreen(o))continue;
    const t=o.life/o.max;g.globalAlpha=clip(t*2.6,0,1);
    if(o.ring){circle(o.x*T,o.y*T,o.w*(1-t)*T,o.col,Math.max(.3,t*4))}
    else{const w=Math.ceil(o.w*T*(t+.4));rect(o.x*T-w/2,o.y*T-w/2,w,w,o.col)}
  }
  g.globalAlpha=1;
  for(const t of tanks)if(!offscreen(t))nameplate(t);
  for(const o of tags){g.globalAlpha=clip(o.life*4,0,1);textAt(o.str,o.x*T,o.y*T,12,o.col,3)}
  g.restore();
  if(pulse>.015){
    const grad=g.createRadialGradient(vw/2,vh/2,vh*.35,vw/2,vh/2,Math.max(vw,vh)*.61);
    grad.addColorStop(0,'#ff390000');grad.addColorStop(1,'rgba(255,36,0,'+pulse+')');g.fillStyle=grad;g.fillRect(0,0,vw,vh);
  }
  drawOverlay(tanks);
}
function drawOverlay(tanks){
  const m=match,H=m.height,p=m.hero,u=unit,v=vw/u,h=vh/u,sm=v<750;
  g.save();g.scale(u,u);
  if(cfg.radar){
    const rw=sm?82:106,x=v-20-rw,y=sm?134:18,k=rw/W;
    if(revision!==m.change){radar=mapArt(m);revision=m.change}
    g.save();g.globalAlpha=.93;
    bevel(x-5,y-5,k*W+10,k*H+10,6,outline);bevel(x-2,y-2,k*W+4,k*H+4,2,'#d5f5ff');g.drawImage(radar,x,y,k*W,k*H);
    for(const t of tanks){circle(x+t.x*k,y+t.y*k,4.6,outline);circle(x+t.x*k,y+t.y*k,3.5,t.player?'#a1ff43':t.team?'#ff3e35':'#31b7ff')}
    for(const z of [...m.drops,...m.boxes])rect(x+z.x*k-3,y+z.y*k-3,6,6,z.wait>0?'#ffea46':z.type==='jump'?'#ff9520':'#fffdf6');
    g.strokeStyle='white';g.lineWidth=1.4;g.beginPath();g.rect(x,y,k*W,k*H);g.clip();
    g.strokeRect(x+(cam.x-vw/scale/2)*k,y+(cam.y-vh/scale/2)*k,vw/scale*k,vh/scale*k);g.restore()
  }
  g.save();g.translate(v*.5,sm?10:14);
  if(v<492)g.scale(.90,.90);
  for(const side of [0,1]){
    const k=side===0?-1:1;
    g.save();g.scale(k,1);
    poly([40,4,184,4,184,37,171,50,40,50],outline);
    poly([42,7,181,7,181,35,169,46,42,46],side?'#b5223b':'#134698');
    poly([42,7,181,7,181,29,170,41,42,41],side?'#eb3d42':'#1779ee');
    rect(43,7,138,3,side?'#ff9987':'#62d7ff');
    g.restore();
    textAt(m.score[side],k*76,26,29,'white',3,'center','Arial Black,Arial,sans-serif');
    const b=m.bases[side];pip(k*137,28,58,9,b.hp,4,side?'#ffa495':'#84efff');
    textAt((m.online&&side===p.team?'我方':side?'红方':'蓝方')+'基地',k*137,18,11,'#fff',2);
  }
  const urgent=m.roomFinal||m.left<=10;
  bevel(-49,0,98,58,9,outline);bevel(-45,4,90,49,6,urgent?'#892739':'#243d68');
  rect(-40,4,80,2,urgent?'#e16942':'#5a7296');
  textAt(String(m.left),0,30,urgent?39:36,urgent?'#ffec82':'white',1.8,'center','Consolas,monospace');
  g.restore();
  if(!sm)for(let i=0;i<chat.length;i++){
    const {a,b,life}=chat[i];g.globalAlpha=Math.min(1,life*2);
    const y=92+i*28;
    bevel(17,y-13,142,25,4,'#142747c9');textAt(a?shortName(a.name,3):'空投',49,y,15,a?a.team?'#ff9c87':'#95eaff':'#ffd675',1);
    textAt('➜',88,y,19,'#ffdc49',1);textAt(shortName(b.name,3),128,y,15,b.team?'#ff9c87':'#95eaff',1);
  }
  g.globalAlpha=1;
  if(streak&&!sm){textAt(streak.str,88,201,23,'#ffdc41',5);textAt(streak.sub,88,227,17,cream,4)}
  const buffs=[p.gun,p.boost>0?'>':'',p.ghost>0?'ghost':'',p.jump?'jump':''].filter(Boolean);
  if(p.hp&&buffs.length){
    const y=h-38;let x=v/2-(buffs.length*91-7+(p.reserve?19:0))/2;
    for(const b of buffs){
      const stock=p.reserve&&b===p.gun?' ×'+p.reserve:'',extra=stock?19:0;
      bevel(x,y-16,86+extra,32,5,'#15264de3');
      if(b==='>')textAt('加速中',x+43,y,15,'#7bffff',1);
      else{g.drawImage(iconArt[b],x+4,y-12,22,24);textAt(b==='ghost'?'隐身 '+Math.ceil(p.ghost):KIT[b][0]+stock,x+55+extra*.5,y,13.2,'#fff',1)}
      x+=91+extra;
    }
  }
  if(alert&&p.hp){
    const y=94;
    g.globalAlpha=clip(alert.life*3,0,1);const w=alert.str.length*18+36;
    bevel((v-w)/2,y-19,w,38,7,'#122a4fe3');textAt(alert.str,v/2,y,18,alert.col,1.6);g.globalAlpha=1;
  }
  if(!p.hp&&!m.result){
    const y=h*.52;bevel(v/2-134,y-36,268,73,10,'#122441e8');
    textAt('战车被击毁',v/2,y-13,17,cream,2);textAt(Math.ceil(p.dead)+' 秒后重返战场',v/2,y+13,22,'#ffda37',2)
  }
  if(count>0||count>-.42&&!m.elapsed){
    const hint=m.online?'点按开火  ·  最后 30 秒六发弹仓':'点按开火  ·  四发逐颗装填';
    if(count>0)textAt(count>1.68?(m.armored?'钢板护墙  ·  寻找穿甲弹或绿铲':p.team?'右侧黄砖  ·  普通弹可击碎':'左侧黄砖  ·  普通弹可击碎'):hint,v/2,h*.34,22,'#fff',5);
    const label=count>0?Math.ceil(Math.min(count,3)):'出击！';
    const y=h*.48;g.save();g.translate(v/2,y);const s=1+Math.pow(count%1,6)*.35;g.scale(s,s);
    textAt(label,0,6,71,'#c45a21',11);textAt(label,0,0,71,'#ffdf42',7);g.restore()
  }
  g.restore()
}
