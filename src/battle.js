/* 坦克奇兵 · 岛屿战役
   All positions use terrain cells. 60 Hz fixed-step rules are independent of the canvas. */
'use strict';
// Bump when terrain, controls or prediction become incompatible.
const MAP_VERSION=6,W=26,CX=W/2,TAU=Math.PI*2,R=.635,DT=1/60;
const clip=(n,a,b)=>Math.max(a,Math.min(n,b)),sq=n=>n*n,len=Math.hypot,
      dist=(a,b)=>len(a.x-b.x,a.y-b.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),
      delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a)),index=(x,y)=>Math.floor(y)*W+Math.floor(x),
      mid=i=>({x:i%W+.5,y:Math.floor(i/W)+.5}),pad=n=>String(n).padStart(2,'0');
function randomStream(seed){return function(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
const KIT={
  ap:['穿甲弹','单发两格伤害，可击穿钢板','#ef7528'],
  spread:['散弹','一次三发，贴近敌人威力更大','#feac24'],
  repair:['修复弹','散射伤敌，也能给队友回血','#00bbaa'],
  heal:['急救包','立即恢复三格耐久','#1ed565'],
  ghost:['伪装','隐身八秒，开火时短暂显形','#9066fc'],
  breach:['战术破坏','拾取绿色铲子，同时拆掉双方的基地护墙','#148849'],
  jump:['雷霆突击','向前跳跃，落地向四周发射炮弹','#408bff']
};
const STAGES=[
  ['浅滩前哨','沿草丛包抄，用穿甲弹或绿色铲子拆开钢墙。','击毁 4 辆敌车',p=>p.kills>=4],
  ['双桥水道','河道挡车不挡炮，抢先占领桥头。','完成 3 连击',p=>p.best>=3],
  ['青藤峡谷','草丛可以隐蔽车身，开火会暴露位置。','拾取 3 件道具',p=>p.items>=3],
  ['余晖港口','利用加速带穿过交叉火力。','击毁 7 辆敌车',p=>p.kills>=7],
  ['潮汐要塞','跳过水道，沿左路用普通弹打穿黄砖。','发动 1 次雷霆突击',p=>p.jumps>0],
  ['风暴之眼','借加速带抢占中路，绕到黄砖一侧进攻。','完成 5 连击',p=>p.best>=5]
];
const GOALS=['赢得战斗','摧毁敌方基地'];
const DROPS=[100,70,40,20];
// Difficulty changes decisions, never armour, shell damage or player movement.
const DIFFICULTIES={
  easy:  {name:'简单',skill:.14,step:.042,think:.28,watch:10,backup:7},
  normal:{name:'普通',skill:.4,step:.058,think:.18,watch:12,backup:10.7},
  hard:  {name:'困难',skill:.72,step:.042,think:.12,watch:14,backup:12}
};
const difficultyOf=value=>typeof value==='string'&&Object.hasOwn(DIFFICULTIES,value)?value:'normal';
// Time is in seconds and distances are measured in individual brick widths.
const TUNE={drive:4.2,shell:12.35,ap:14,muzzle:.50,reach:8.1,apReach:9.2,halfCone:11*Math.PI/180,
            tap:.13,repeat:.16,reload:.90,roomFinalReload:.50};
function cameraScale(w,h){
  // Keep the same forward visibility on 16:9 and wide landscape phones.
  return Math.max(w/43,h/25,Math.min(w/29.2,h/19.05));
}
// The client and server apply the same throttle, heading and boost before contact.
function driveVector(x,y,boost){
  const d=len(x,y);
  if(d<=.04)return null;
  const k=TUNE.drive*(boost>0?1.48:1)/Math.max(1,d);
  return {vx:x*k,vy:y*k,dir:Math.atan2(y,x)};
}
// Ease small thumb adjustments. A sharp turn must face the new lane immediately.
function driverFace(face,angle){
  const d=delta(face,angle);
  return angle-d*.14*Math.max(0,1-Math.abs(d)/(Math.PI/2));
}
// Record each press even if a second turn arrives before the next tick.
// Only the heading is buffered. The simulation chooses a target at launch.
function tapFire(c,facing,dir=c.aim??driveVector(c.x||0,c.y||0,0)?.dir??facing){
  c.taps??=[];
  if(c.taps.length<2)c.taps.push({dir,assist:c.assist!==false&&c.aim==null});
}
function finishInput(c,t){
  c.leap=false;
  if(!c.taps?.length)return;
  if(!t.hp||t.fly||!t.ammo)c.taps.length=0;
  else if(t.fired)c.taps.shift();
}
// Both the simulation and the room renderer stop at the last partial step.
function advanceShell(b){
  const dt=Math.min(DT,b.life);
  b.x+=b.dx*dt;b.y+=b.dy*dt;b.life-=dt;
  return b.life>1e-9;
}
const GARAGE=[
  {name:'标准型',color:0,hp:6,speed:1,gun:'',hint:'六格耐久，普通炮。靠走位和战场补给取胜。'},
  {name:'重装型',color:3,hp:8,speed:.84,gun:'',hint:'装甲更厚，适合顶住火力守基地。'},
  {name:'散射型',color:4,hp:5,speed:1,gun:'spread',hint:'一次发射三枚炮弹，贴近敌人再开火。'},
  {name:'穿甲型',color:5,hp:4,speed:.94,gun:'ap',hint:'单发两格伤害。先凿开钢板，再攻击基地。'},
  {name:'支援型',color:6,hp:6,speed:.96,gun:'repair',hint:'修复弹命中友军能回血，命中敌军能造成伤害。'}
];
function loadout(id=0,points=0){
  if(!Number.isInteger(id)||!GARAGE[id])id=0;
  const spec=GARAGE[id],xp=id?Math.max(0,Math.floor(+points||0)):0,lv=xp>=6?3:xp>=2?2:1;
  return {...spec,id,xp,lv,hp:spec.hp+(id===1?lv-1:0),rounds:spec.gun?2+2*lv:0};
}
const experience=(won)=>won?2:1;
// Legacy scores have no mode tags. Keep them as a separate, read-only page.
function profile(data={}){
  data=data||{};
  const flag=(k,def)=>typeof data[k]==='boolean'?data[k]:def;
  const num=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  const stats=(s={})=>({
    difficulty:difficultyOf(s.difficulty),
    level:Math.min(STAGES.length-1,num(s.level??data.level)),
    games:num(s.games),wins:num(s.wins),total:num(s.total),best:num(s.best),
    record:STAGES.map((_,i)=>{
      const r=s.record?.[i];
      return r?{kills:num(r.kills),stars:[0,1,2].map(k=>!!r.stars?.[k])}:null;
    })
  });
  const legacy=data.legacy||(data.games||(Array.isArray(data.record)&&data.record.some(Boolean))?data:null);
  return {
    sound:flag('sound',true),auto:flag('auto',false),assist:flag('assist',true),radar:flag('radar',false),
    sensitivity:[0,1,2].includes(data.sensitivity)?data.sensitivity:1,
    vehicle:loadout(data.vehicle).id||1,xp:GARAGE.map((_,i)=>Math.min(6,num(data.xp?.[i]))),
    classic:stats(data.classic||{}),extended:stats(data.extended||{}),legacy:legacy?stats(legacy):null
  };
}
function recordResult(cfg,m){
  const s=m.extended?cfg.extended:cfg.classic,old=s.record[m.l],t=m.hero,r=m.result,won=r.win===0;
  s.games++;s.wins+=+won;s.total+=t.kills;s.best=Math.max(s.best,t.best);
  s.record[m.l]={kills:Math.max(old?.kills||0,t.kills),stars:r.stars.map((b,i)=>!!(b||old?.stars[i]))};
  if(m.extended&&m.kit.id)cfg.xp[m.kit.id]=Math.min(6,m.kit.xp+experience(won));
}
// . sand, b brick, s steel, ~ pool, g foliage, > accelerator, h base steel, f breakable yellow base bricks
// Units are small bricks. A pair rotates with the opposing spawn, while
// mirror places cover on both banks. Each stage shares its rules across modes.
// Keep the solid steel layout on the short-pool opener. Canal maps have
// a 2x2 brick flank on the red left and blue right, rotated with the base.
const ARENAS=[
  {height:38,armored:true}, {height:34,armored:false},
  {height:38,armored:false},{height:34,armored:false},
  {height:34,armored:false},{height:38,armored:false}
];
function makeMap(level){
  const {height,armored}=ARENAS[level];
  const cells=Array(W*height).fill('.');
  function rect(x,y,w,h,c){
    if(x<0||y<0||x+w>W||y+h>height)throw RangeError('Terrain outside island '+level);
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      const k=index(i,j);
      if(cells[k]!=='.')throw Error('Overlapping terrain '+level+' at '+i+','+j);
      cells[k]=c;
    }
  }
  const pair=(x,y,w,h,c)=>{rect(x,y,w,h,c);rect(W-x-w,height-y-h,w,h,c)};
  const mirror=(x,y,w,h,c)=>{pair(x,y,w,h,c);pair(W-x-w,y,w,h,c)};
  switch(level){
    case 0: // Shallow banks, a sheltered approach and staggered centre lanes.
      mirror(0,6,4,2,'~');mirror(4,6,2,2,'s');pair(11,8,4,2,'s');
      pair(0,12,2,14,'g');pair(2,13,3,2,'b');pair(7,12,2,4,'b');
      pair(10,14,2,2,'g');pair(12,13,2,3,'b');pair(16,11,4,2,'b');
      pair(20,14,2,3,'g');pair(3,18,4,2,'b');pair(9,17,3,2,'b');
      pair(14,16,2,2,'g');break;
    case 1: // Two river crossings with grass along the banks.
      pair(6,6,2,2,'b');pair(14,6,7,2,'g');pair(2,8,2,2,'s');
      pair(9,8,3,2,'b');pair(12,8,3,2,'s');pair(15,8,6,2,'g');
      pair(0,10,4,2,'~');pair(8,10,14,2,'~');
      pair(8,12,4,2,'g');pair(18,12,2,2,'g');pair(1,13,2,3,'b');
      pair(6,15,2,2,'s');pair(8,15,2,2,'b');pair(14,14,2,2,'b');
      rect(12,16,2,2,'>');break;
    case 2: // The long brush on the flanks is broken up by firing lanes.
      pair(0,6,4,2,'~');pair(4,6,2,2,'b');pair(15,7,4,2,'s');
      pair(20,6,4,2,'g');pair(24,6,2,5,'g');pair(7,9,4,2,'g');
      pair(0,11,3,6,'g');pair(3,12,3,2,'b');pair(8,13,2,4,'s');
      pair(10,13,4,2,'b');pair(17,11,4,3,'~');pair(21,12,3,2,'b');
      pair(17,14,2,4,'g');pair(5,17,2,2,'>');pair(12,17,2,2,'g');
      pair(1,18,3,2,'b');break;
    case 3: // Fast side approaches around a sheltered harbour.
      pair(2,6,5,2,'b');pair(9,6,2,2,'g');pair(18,6,2,2,'>');
      pair(0,10,8,2,'~');pair(8,10,2,2,'s');pair(12,9,3,2,'b');
      pair(18,10,4,2,'g');pair(22,10,4,2,'~');pair(4,13,2,2,'>');
      pair(6,14,3,2,'g');pair(11,14,4,2,'s');pair(17,13,2,3,'b');
      pair(21,15,3,2,'b');rect(12,16,2,2,'g');break;
    case 4: // Opposite openings in the two long canals.
      pair(0,6,4,2,'g');pair(5,7,3,2,'b');pair(12,7,2,2,'>');
      pair(17,6,4,2,'g');pair(22,8,4,2,'s');
      pair(0,10,16,2,'~');pair(16,10,2,2,'b');pair(3,12,5,2,'g');
      pair(12,12,2,2,'b');pair(20,12,4,2,'g');pair(6,15,2,2,'s');
      pair(8,15,2,2,'b');pair(1,16,4,2,'~');rect(12,16,2,2,'b');break;
    case 5: // Split the middle into short sight lines with a central boost.
      mirror(0,6,4,2,'~');pair(4,6,3,2,'b');pair(20,6,2,2,'s');
      pair(10,8,2,2,'s');pair(12,8,4,2,'b');pair(1,11,2,6,'g');
      pair(5,12,2,2,'>');pair(7,12,2,4,'b');pair(11,12,4,2,'g');
      pair(16,12,2,2,'b');pair(20,11,4,2,'~');pair(19,15,2,2,'s');
      pair(10,16,2,2,'s');pair(12,16,3,2,'b');pair(4,18,4,2,'g');
      rect(12,18,2,2,'>');break;
  }
  // A 2 × 2 HQ sits flush against the edge inside a 6 × 4 fort.
  pair(CX-3,0,2,2,armored?'h':'f');
  pair(CX+1,0,2,2,'h');
  pair(CX-3,2,6,2,'h');
  return cells;
}
const solid=c=>'bshf~'.includes(c),hard=c=>c==='s'||c==='h',brick=c=>c==='b'||c==='f';
const hitsBox=(x,y,o)=>Math.abs(x-o.x)<.82&&Math.abs(y-o.y)<.82;
// Step back to the face the shell actually entered. With oblique fire that
// face can differ from the dominant axis of travel.
function adjacentPlate(b,i){
  const x=b.x%1,y=b.y%1;
  const entered=(u,v)=>Math.abs(v)<1e-9?Infinity:(v>0?u:1-u)/Math.abs(v);
  const tx=entered(x,b.dx),ty=entered(y,b.dy),side=tx<ty?y-b.dy*tx:x-b.dx*ty;
  if(side>.32&&side<.68)return -1;
  return i+(tx<ty?W:1)*(side<.5?-1:1);
}
const inside=(x,y,height,r=0)=>x>=r&&x<W-r&&y>=r&&y<height-r;
const touches=(x,y,i,j,r)=>sq(x-clip(x,i,i+1))+sq(y-clip(y,j,j+1))<r*r;
class Battle{
  constructor(level=0,seed=Date.now(),emit=()=>{},options={}){
    this.extended=options.mode==='extended';
    this.mode=this.extended?'extended':'classic';
    this.difficulty=difficultyOf(options.difficulty);
    this.enemy=DIFFICULTIES[this.difficulty];
    this.online=Array.isArray(options.seats);
    this.kit=this.extended?loadout(options.vehicle,options.xp):loadout(0);
    this.l=level; this.rand=randomStream(seed);this.emit=emit;
    this.map=makeMap(level);this.height=ARENAS[level].height;this.cy=this.height/2;
    this.armored=ARENAS[level].armored;this.change=0; this.time=120;this.elapsed=0;
    this.left=120;this.first=-1;this.score=[0,0];this.result=null;
    this.bases=[0,1].map(team=>({x:CX,y:team?1:this.height-1,hp:4,team,hit:0,base:true,alarm:null}));
    this.shots=[];this.loot=[];this.boxes=[];this.drops=[];this.tanks=[];this.open=false;this.demolition=null;
    const cells=this.map.length;
    this.terrainCosts=new Uint8Array(cells);this.rev=-1;this.stamps=new Int32Array(cells);
    this.trace=new Int32Array(cells);this.cost=new Float32Array(cells);this.stamp=0;
    for(let id=0;id<6;id++){
      const team=Number(id>=3),slot=id%3,player=this.online?!!options.seats[id]:id===0;
      const name=options.seats?.[id]||(id===0&&this.online?'海星':['我','飞鱼','阿栗','黑鸦','大熊','闪电'][id]);
      const tank={id,team,slot,player,max:player?this.kit.hp:3,name,kills:0,deaths:0,best:0,streak:0,items:0,jumps:0,baseHits:0,bricks:0,damage:0};
      this.tanks.push(tank);this.spawn(tank,true);
    }
    this.hero=this.tanks[0];
  }
  // The room clock is authoritative, including when a client rejoins mid-round.
  get roomFinal(){return this.online&&this.left<=30}
  get capacity(){return this.roomFinal?6:4}
  spawn(t,initial){
    const k=t.team?-1:1,dir=t.team?Math.PI/2:-Math.PI/2;
    const home=this.bases[t.team].y;
    const spots=[[CX-6*k,home],[CX,home-4*k],[CX+6*k,home],[CX+9*k,home-2*k],[CX-9*k,home-2*k]];
    const [x,y]=[...spots.slice(t.slot),...spots.slice(0,t.slot)].find(([x,y])=>this.clear(x,y)&&!this.tanks.some(o=>o!==t&&o.hp>0&&dist(o,{x,y})<R*2))||spots[t.slot];
    Object.assign(t,{x,y,angle:dir,face:dir,hp:t.max,ammo:this.capacity,reload:0,dead:0,cd:0,hit:0,gun:t.player?this.kit.gun:'',reserve:t.player?this.kit.rounds:0,jump:false,ghost:0,reveal:0,boost:0,protect:initial?0:1.85,fly:null,walk:0,moving:false,fire:0,ai:{tick:.05+.1*this.rand(),yaw:dir,v:0,wait:.36,flank:(t.slot-1)*k,roam:0,hold:0,lock:-1,burst:0,blocked:0,depart:1.4+this.rand()*.45},vx:0,vy:0});
    if(!initial)this.emit('spawn',t);
  }
  clear(x,y,skipBoxes=false){
    if(!inside(x,y,this.height,R))return false;
    for(let j=Math.floor(y-R);j<=y+R;j++)for(let i=Math.floor(x-R);i<=x+R;i++)
      if(solid(this.map[j*W+i])&&touches(x,y,i,j,R))return false;
    if(this.bases.some(b=>dist({x,y},b)<1.77))return false;
    return skipBoxes||!this.boxes.some(b=>dist({x,y},b)<1.35);
  }
  move(t,dx,dy,steering=false){
    const x=t.x+dx,y=t.y+dy;
    if(this.clear(x,y)){t.x=x;t.y=y;return}
    if(steering){
      // Keep the motion along a wall responsive. Never exceed this step's
      // travel budget, including when aligning the tracks with a narrow turn.
      const step=len(dx,dy),vertical=Math.abs(dy)>Math.abs(dx);
      const forward=vertical?dy:dx,side=vertical?dx:dy;
      const free=(f,s)=>this.clear(t.x+(vertical?s:f),t.y+(vertical?f:s));
      const slide=s=>{if(vertical)t.x+=s;else t.y+=s};
      if(free(forward,0)){if(vertical)t.y+=forward;else t.x+=forward;return}
      if(Math.abs(side)<step*.12){
        // A near-straight input just grazing a corner can find a real
        // opening, but a solid wall or a one-brick slit cannot pull us aside.
        for(const sign of [-1,1]){
          if(free(Math.sign(forward)*.58,sign*.52)&&free(0,step*sign)){
            slide(step*sign);return;
          }
        }
      }else{
        const along=Math.sign(side)*Math.min(step,Math.abs(side)*1.75);
        if(free(0,along)){slide(along);return}
      }
      if(free(0,side))slide(side);
      return;
    }
    if(dx&&this.clear(x,t.y))t.x=x;
    if(dy&&this.clear(t.x,y))t.y=y;
    // Slide around corners of single blocks when steering close to an edge.
    if(Math.abs(dy)<.001&&dx&&t.x!==x){
      for(const s of [-1,1])if(this.clear(x,t.y+s*.42)&&this.clear(t.x,t.y+s*Math.abs(dx))){t.y+=s*Math.abs(dx);break}
    }else if(Math.abs(dx)<.001&&dy&&t.y!==y){
      for(const s of [-1,1])if(this.clear(t.x+s*.42,y)&&this.clear(t.x+s*Math.abs(dy),t.y)){t.x+=s*Math.abs(dy);break}
    }
  }
  // Visibility stays team-based. A shot breaks cover for a short time.
  visible(t,team){
    if(!t.hp||t.team===team||t.reveal>0||t.fly)return true;
    if(t.ghost>0)return false;
    return this.map[index(t.x,t.y)]!=='g'||this.tanks.some(o=>o.team===team&&o.hp&&dist(t,o)<2.15);
  }
  line(a,b,canAP=false,flank=false){
    const d=dist(a,b),n=Math.ceil(d*5);
    for(let i=1;i<n;i++){
      const c=this.map[index(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n)];
      if(c==='b'||(c==='f'&&!flank)||(!canAP&&hard(c)))return false;
    }
    return !this.boxes.some(q=>q!==b&&dist(a,q)<d-.3&&Math.abs(delta(aim(a,b),aim(a,q)))<Math.atan2(.73,dist(a,q)));
  }
  // Bots can deliberately shoot cover. Player assist must never pull towards
  // something behind it, even with AP, which stops at the first plate.
  clearAim(t,o,dir,distance){
    const dx=Math.cos(dir),dy=Math.sin(dir),step=(t.gun==='ap'?TUNE.ap:TUNE.shell)*DT;
    for(let s=TUNE.muzzle+step;s<distance;s+=step){
      const x=t.x+dx*s,y=t.y+dy*s,c=this.map[index(x,y)];
      if(hard(c)||brick(c)||this.boxes.some(q=>q!==o&&hitsBox(x,y,q)))return false;
    }
    return true;
  }
  guided(t,angle){
    let answer=angle,best=Infinity,nearest=Infinity;
    for(const group of [this.tanks,this.bases,this.boxes]){
      for(const o of group){
        if(!o.hp||o.team===t.team||o.fly||o.protect>0||o.ai&&!this.visible(o,t.team))continue;
        const d=dist(t,o);
        if(d>TUNE.reach+1e-9)continue;
        const dir=aim(t,o),diff=Math.abs(delta(angle,dir));
        if(diff>TUNE.halfCone+1e-9||diff>best+1e-9)continue;
        if(Math.abs(diff-best)<1e-9&&d>=nearest)continue;
        if(this.clearAim(t,o,dir,d)){answer=dir;best=diff;nearest=d}
      }
      if(best<Infinity)break;
    }
    return answer;
  }
  // A navigation vertex lies between four cells, so a two-cell corridor fits a tank.
  nav(){
    if(this.rev===this.change)return;
    this.rev=this.change;
    for(let y=1;y<this.height;y++)for(let x=1;x<W;x++){
      const i=y*W+x;
      let v=1;
      for(const k of [i,i-1,i-W,i-W-1]){
        const c=this.map[k]; if(hard(c)||c==='~')v=255;else if(brick(c)&&v===1)v=7;
      }
      if(this.bases.some(b=>sq(b.x-x)+sq(b.y-y)<3.2))v=255;
      this.terrainCosts[i]=v;
    }
  }
  waypoint(t,g){
    this.nav();
    const cost=this.cost,seen=this.stamps,path=this.trace,code=++this.stamp,grid=this.terrainCosts;
    let start=-1,goal=-1,minS=1e3,minG=1e3;
    for(let y=1;y<this.height;y++)for(let x=1;x<W;x++){
      const i=y*W+x;if(grid[i]===255)continue;
      const ds=sq(t.x-x)+sq(t.y-y)+(grid[i]===7?1:0),dg=sq(g.x-x)+sq(g.y-y);
      if(ds<minS){minS=ds;start=i} if(dg<minG){minG=dg;goal=i}
    }
    if(goal<0||start<0||start===goal)return g;
    const heap=[],gx=goal%W,gy=goal/W|0;
    function push(i,f){
      let k=heap.length; const v={i,f};
      while(k>0){const p=(k-1)>>1;if(heap[p].f<=f)break; heap[k]=heap[p];k=p}
      heap[k]=v;
    }
    function pop(){
      const top=heap[0],v=heap.pop(); if(heap.length){
        let k=0;
        while(2*k+1<heap.length){
          let a=k*2+1;if(a+1<heap.length&&heap[a+1].f<heap[a].f)a++;
          if(heap[a].f>=v.f)break;heap[k]=heap[a];k=a;
        }
        heap[k]=v;
      }
      return top.i;
    }
    cost[start]=0;seen[start]=code;push(start,0);
    let best=start,closest=1e4;
    while(heap.length){
      const i=pop();if(seen[i]===-code)continue;
      seen[i]=-code;const x=i%W,y=i/W|0,h=sq(gx-x)+sq(gy-y);
      if(h<closest){best=i;closest=h}if(!h)break;
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        if(!(a||b)||x+a<1||x+a>=W||y+b<1||y+b>=this.height)continue;
        const j=i+a+b*W;if(seen[j]===-code||grid[j]===255)continue;
        if(a&&b&&(grid[i+a]===255||grid[i+b*W]===255))continue;
        const c=cost[i]+grid[j]*(a&&b?1.41:1);
        if(seen[j]!==code||cost[j]>c){
          cost[j]=c;path[j]=i;seen[j]=code;
          push(j,c+Math.sqrt(sq(gx-x-a)+sq(gy-y-b))*1.16);
        }
      }
    }
    if(best===start)return g;
    const nodes=[];
    while(best!==start){nodes.push({x:best%W,y:best/W|0});best=path[best]}
    for(let j=Math.max(0,nodes.length-4);j<nodes.length-1;j++){
      const p=nodes[j],n=Math.ceil(dist(t,p)*4);
      let ok=true;
      for(let r=1;r<=n;r++)if(!this.clear(t.x+(p.x-t.x)*r/n,t.y+(p.y-t.y)*r/n,true)){ok=false;break}
      if(ok)return p;
    }
    return nodes[nodes.length-1];
  }
  // Report the last observed firing position, never a live reference to a
  // concealed tank. A guard can check a damaged wall without seeing through it.
  alarm(home,attacker,impact){
    if(attacker.team===home.team)return;
    const p=this.visible(attacker,home.team)?attacker:impact;
    home.alarm={x:p.x,y:p.y,until:this.elapsed+180};
  }
  defense(t,visible,policy){
    const home=this.bases[t.team],k=t.team?1:-1,a=t.ai;
    const watch=policy.watch+(this.open?1.5:0);
    let intruder=null,range=watch,count=0;
    for(const o of visible){
      if(o.protect>.15)continue;
      const d=dist(home,o);
      if(d>watch)continue;
      count++;
      if(d<=range){intruder=o;range=d}
    }
    if(intruder)home.lastSeen={x:intruder.x,y:intruder.y,until:this.elapsed+72};
    const alarm=home.alarm?.until>this.elapsed?home.alarm:null;
    const threat=intruder||alarm||(home.lastSeen?.until>this.elapsed?home.lastSeen:null);
    const guard=this.online
      ?this.tanks.findLast(o=>o.team===t.team&&!o.player&&o.hp&&!o.fly)
      :this.tanks.find(o=>o.team===t.team&&o.slot===2&&o.hp&&!o.fly);
    const primary=t===guard;
    if(!primary){
      // One living teammate relieves a fallen guard or reinforces a siege.
      // The other attacker stays in the field, even on hard.
      if(!threat)return null;
      const needsHelp=!guard||dist(guard,home)>watch||alarm||count>1||dist(threat,home)<=policy.backup;
      if(!needsHelp)return null;
      const backup=this.tanks.filter(o=>o.team===t.team&&o!==guard&&!o.player&&o.hp&&!o.fly)
        .sort((l,r)=>dist(l,threat)-dist(r,threat)||l.id-r.id)[0];
      if(t!==backup)return null;
    }
    if(!threat){
      // Cover both approaches to an armored base, or patrol the breakable flank.
      const offset=this.open?(a.outside?2:-2):-k*(a.outside?5.9:4.9);
      const patrol=this.armored&&!this.open
        ?{x:CX+(a.outside?4:-4),y:home.y+k*4.25}
        :{x:CX+offset,y:home.y+k*(a.outside?2.8:1.1)};
      if(dist(t,patrol)<.6)a.outside=!a.outside;
      return {goal:patrol};
    }
    const dx=threat.x-CX,dy=k*(threat.y-home.y),wing=dx<0?-1:1;
    // Put the hull between the intruder and the exposed side. A second
    // defender cuts in from the front instead of queueing behind the first.
    let goal;
    if(!primary&&guard){
      goal={x:clip(threat.x+wing*1.3,CX-8,CX+8),y:home.y+k*4.25};
    }else if(this.open){
      const d=Math.max(1,dist(threat,home));
      goal={x:CX+dx*3/d,y:clip(home.y+k*dy*3/d,1,this.height-1)};
    }else if(Math.abs(dx)>3.2||dy<3){
      goal={x:CX+wing*4.9,y:home.y+k*clip(dy*.65,-.45,3.45)};
    }else{
      goal={x:CX+clip(dx,-3,3),y:home.y+k*3.5};
    }
    return {goal,intruder,urgent:true};
  }
  decide(t){
    const a=t.ai,r=this.rand,home=this.bases[t.team],base=this.bases[1-t.team],k=t.team?1:-1;
    const policy=this.online||t.team?this.enemy:DIFFICULTIES.normal;
    const q=t.player ? .59 : this.online||t.team ? policy.skill+this.l*policy.step : .3+this.l*.04;
    const nearest=(arr,from=t)=>arr.reduce((b,c)=>!b||dist(c,from)<dist(b,from)?c:b,null);
    const visible=this.tanks.filter(o=>o.hp&&o.team!==t.team&&!o.fly&&this.visible(o,t.team));
    const order=this.defense(t,visible,policy);
    const intercept=!!order?.urgent;
    if(intercept!==a.defending){
      a.defending=intercept;a.hold=0;a.roam=0;
    }
    a.role=order?(order.urgent?'intercept':'patrol'):'attack';
    const foe=nearest(visible),d=foe?dist(t,foe):Infinity,front=dist(t,base);
    const targets=visible.filter(o=>o.protect<.15&&dist(t,o)<7.6&&this.line(t,o));
    const sight=targets.includes(order?.intruder)?order.intruder:targets.find(o=>o.id===a.lock)||nearest(targets);
    const ally=t.gun==='repair'?nearest(this.tanks.filter(o=>o.team===t.team&&o!==t&&o.hp&&o.hp<o.max&&dist(t,o)<6&&this.line(t,o))):null;
    const box=nearest(this.boxes),item=nearest(this.loot.filter(o=>o.type!=='heal'||t.hp<t.max));
    const inLane=front<7.6&&this.line(t,base,false,true);
    const canSiege=this.open||t.gun==='ap'||inLane;
    const canFlank=!this.armored&&!canSiege&&t.slot!==2&&k*(t.x-CX)>2.5&&front<15;
    // Keep a destination for several seconds. Stay in the current lane until
    // cover breaks, an item becomes accessible, or the patrol reaches a turn.
    if(!order&&(a.roam<=0||!a.goal||dist(t,a.goal)<1.05||a.blocked>1.05)){
      a.roam=2.2+r()*2.6;
      if(a.goal&&r()<.33)a.flank=clip(a.flank+(r()>.5?1:-1),-1,1);
      if(a.blocked>1.05){a.flank=r()>.5?-1:1;a.blocked=0}
      const lane=a.flank*6.3+(r()-.5)*6;
      // Patrol cars seldom abandon a fight to attack a distant base.
      // A trailing team is more likely to take the exposed flank.
      const behind=this.score[t.team]<this.score[1-t.team];
      const urgency=this.open ? (behind ? .28 : .18) : canSiege ? .115 : behind ? .105 : .05;
      a.rush=(canSiege||canFlank)&&r()<urgency*(.23+q*.52);
      a.side=a.rush&&!canSiege;
      a.goal={x:clip(CX+lane,2,W-2),y:this.cy+k*(r()*8.2-(t.slot===2?6:2.2))};
      if(r()<.25){a.hold=.19+r()*.16;a.v=0}
    }
    let goal=order?order.goal:a.goal;
    if(order)a.rush=false;
    else{
      if(a.rush)goal=a.side?{x:CX+k*6,y:base.y}:{x:CX,y:base.y-k*4.5};
      if(foe&&d<5.6&&q>.53&&a.hold<=0&&!sight&&!a.rush)goal=foe;
      if(box&&dist(t,box)<5.2&&!t.gun&&d>4)goal=box;
      if(item&&dist(t,item)<4.1&&d>2.9)goal=item;
    }
    if(!intercept&&a.depart>0&&(!order||dist(t,home)<6.9)&&!a.blocked&&this.clear(t.x,t.y+k*.24)){
      a.v=1;a.yaw=Math.PI/2*k;return;
    }
    a.depart=0;
    const z=this.drops.find(z=>dist(t,z)<1.65&&z.wait<.8);
    if(z&&r()<.25+q*.7){a.yaw=aim(z,t);a.hold=.4;a.v=1;return}
    if(a.lock!==(sight?.id??-1)){
      a.lock=sight?.id??-1;a.burst=0;
      if(sight&&!(a.recent===sight.id&&this.elapsed<a.rememberUntil)){
        const reaction=(.4+r()*.48)*(1-.74*q);
        a.wait=Math.max(a.wait,intercept?reaction*.78:reaction);
      }
    }
    if(sight){a.recent=sight.id;a.rememberUntil=this.elapsed+72}
    const canAim=!order&&(a.rush?front<7.7&&this.line(t,base,t.gun==='ap',true):(inLane&&front<5.65&&(!sight||d>5)));
    const target=canAim?base:sight||ally||(box&&goal===box&&this.line(t,box)?box:null);
    if(!order&&t.jump&&(d<5.6||canAim)&&a.wait<=0){
      t.angle=aim(t,canAim?base:foe);this.leap(t);a.wait=.65;return;
    }
    if(target&&t.ammo&&a.wait<=0){
      const lead=dist(t,target)/TUNE.shell*Math.max(0,q-(intercept ? .03 : .16));
      const error=target.ai ? (.485-.38*q)*(intercept ? .72 : 1) : target.base ? .064 : .048;
      const angle=Math.atan2(target.y-t.y+(target.vy||0)*lead,target.x-t.x+(target.vx||0)*lead)+(r()*2-1)*error;
      a.yaw=angle;t.angle=angle;this.fire(t,angle);
      // A short stop or a rolling shot, followed by a stretch of driving.
      a.v=!order&&target.ai&&d>2.25&&r()<.54?1:0;
      a.hold=a.v?.32:.18+r()*.16;
      const burstChance=target.ai ? .1+q*.41+(intercept ? .26 : 0) : .43;
      if(!a.burst&&t.ammo&&r()<burstChance){
        a.burst=1;a.wait=.19+r()*.12;
      }else{
        a.burst=0;
        a.wait=target.ai?(1.20+r()*.78)*(1-.69*q)*(intercept ? .68 : 1):(target.base?1.04-q*.55:.67);
      }
      return;
    }
    if(target&&!target.ai&&(!target.base||a.rush)&&t.ammo&&a.wait<.68){a.yaw=aim(t,target);a.v=0;return}
    if(a.hold>0&&a.blocked<.14)return;
    if(q>.66&&r()<q*.42){
      const missile=this.shots.find(b=>b.t.team!==t.team&&dist(t,b)<4.1&&Math.abs(delta(b.dir,aim(b,t)))<.22);
      if(missile){a.yaw=missile.dir+(r()<.5?-1:1)*Math.PI/2;a.v=1;a.hold=.38;return}
    }
    a.v=1;
    if(d<2.1&&foe&&!a.rush&&!order){
      // Pass to the side of the opponent instead of pursuing the hull centre.
      a.yaw=aim(t,foe)+(a.flank||k)*(1.15+r()*.9);a.hold=.44+r()*.36;
    }else{
      const onPatrol=order&&!intercept&&dist(t,goal)<4&&this.line(t,goal);
      const next=onPatrol?goal:this.waypoint(t,goal),bearing=aim(t,next);
      const axis=Math.round(bearing/(Math.PI/2))*Math.PI/2;
      a.yaw=!onPatrol&&Math.abs(delta(axis,bearing))<.36&&!a.blocked?axis:bearing;
      a.hold=order ? .13 : .31+r()*.36;
      if(dist(t,goal)<(order ? .55 : .8))a.v=0;
      if(onPatrol)return; // Don't blast bricks from a clear sentry route.
    }
    if(t.ammo&&a.wait<=0){
      for(let r=.5;r<2.8;r+=.22){
        const x=t.x+Math.cos(a.yaw)*r,y=t.y+Math.sin(a.yaw)*r;
        if(!inside(x,y,this.height))break;
        const c=this.map[index(x,y)];
        if(c==='b'||((c==='f'||(hard(c)&&t.gun==='ap'))&&dist(t,home)>6)||this.boxes.some(b=>dist({x,y},b)<.75)){
          t.angle=a.yaw;this.fire(t,t.angle);a.wait=.34;return;
        }
        if(hard(c))break;
      }
      if(a.blocked>.24){
        let near=box&&dist(t,box)<2.6?box:null;
        if(!near)for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
          const v=index(t.x+i,t.y+j);
          if(this.map[v]==='b'&&dist(t,mid(v))<2.25&&(!near||dist(t,mid(v))<dist(t,near)))near=mid(v);
        }
        if(near){a.yaw=aim(t,near);t.angle=a.yaw;this.fire(t,a.yaw);a.wait=.4}
        else{a.yaw+=(a.flank||k)*1.57;a.hold=.42}
      }
    }
  }
  fire(t,dir,repeat=false){
    if(!t.hp||t.cd>0||t.ammo<=0||t.fly)return;
    t.ammo--;t.fired=true;t.cd=t.player?(repeat?TUNE.repeat:TUNE.tap):.15;t.reveal=1.05;t.fire=.125;
    t.fireDir=dir;
    const multi=t.gun==='spread'||t.gun==='repair';
    for(const off of multi?[-.22,0,.22]:[0])this.shell(t,dir+off,t.gun,t.gun==='ap'?TUNE.apReach:TUNE.reach);
    if(t.reserve>0&&--t.reserve===0)t.gun='';
    this.emit('shot',t);
  }
  shell(t,dir,kind,range){
    const ap=kind==='ap',v=ap?TUNE.ap:TUNE.shell,offset=TUNE.muzzle;
    this.shots.push({x:t.x+offset*Math.cos(dir),y:t.y+offset*Math.sin(dir),dx:Math.cos(dir)*v,dy:Math.sin(dir)*v,life:(range-offset)/v,t,dir,kind,ap});
  }
  leap(t){
    if(!t.jump||!t.hp||t.fly)return;
    for(let r=5.5;r>.4;r-=.15){
      const x=t.x+Math.cos(t.angle)*r,y=t.y+Math.sin(t.angle)*r;
      if(!this.clear(x,y))continue;
      t.fly={sx:t.x,sy:t.y,x,y,p:0};t.jump=false;t.jumps++;t.reveal=1;
      this.emit('jump',t);return;
    }
  }
  collect(t,o){
    t.items++;const type=o.type;
    if(['spread','ap','repair'].includes(type)){t.gun=type;t.reserve=0;t.ammo=this.capacity;t.reload=0}
    if(type==='heal')t.hp=Math.min(t.hp+3,t.max);
    if(type==='ghost'){t.ghost=8;t.reveal=0}
    if(type==='jump')t.jump=true;
    if(type==='breach')this.unlock(t);
    this.emit('item',{...o,t});
  }
  unlock(t){
    if(this.open)return;
    this.open=true;this.demolition={name:t.name,team:t.team,left:this.left};
    for(let i=0;i<this.map.length;i++){
      const c=this.map[i];
      if(c==='f'||c==='h'){
        this.map[i]='.';this.emit('debris',{...mid(i),brick:brick(c),gold:c==='f'});
      }
    }
    this.change++;this.emit('open',this.demolition);
  }
  hurt(o,n,killer){
    if(o.hp<=0||o.fly||(killer&&o.protect>0))return;
    o.hp=Math.max(0,o.hp-n);o.hit=.14;o.reveal=.55;
    if(killer)killer.damage+=n;
    this.emit('hit',{o,killer,n});
    if(o.base){
      this.alarm(o,killer,o);
      killer.baseHits+=n;
      if(!o.hp){this.emit('boom',o);this.finish(1-o.team,'基地被摧毁')}
    }else if(!o.hp){
      this.emit('boom',o);o.deaths++;o.dead=5;o.streak=0;
      if(killer){
        if(this.first<0)this.first=killer.team;
        this.score[killer.team]++;killer.kills++;
        killer.best=Math.max(killer.best,++killer.streak);
      }
      this.emit('kill',{o,killer});
    }
  }
  contact(b){
    if(!inside(b.x,b.y,this.height))return true;
    const t=b.t,cell=index(b.x,b.y);
    let i=cell,c=this.map[i];
    // An earlier long shot can leave a one-cell slit that fits the shell but
    // traps the tracks. Only the muzzle at point-blank range can chip its rim.
    if(!solid(c)&&b.kind!=='jump'&&dist(t,b)<1.35&&Math.min(Math.abs(b.dx),Math.abs(b.dy))<1.5){
      const horizontal=Math.abs(b.dx)>Math.abs(b.dy);
      const step=horizontal?W:1,side=horizontal?b.y:b.x;
      const first=(side%1<.5?-step:step);
      if((horizontal||i%W>0&&i%W<W-1)&&solid(this.map[i-first])&&solid(this.map[i+first])){
        const edge=this.map[i+first]==='b'?i+first:i-first;
        if(this.map[edge]==='b'){i=edge;c='b'}
      }
    }
    if(brick(c)||hard(c)){
      if(c==='f'||c==='h')this.alarm(this.bases[b.y<this.cy?1:0],t,b);
      if(brick(c)||b.ap){
        this.map[i]='.';this.change++;t.bricks++;
        this.emit('debris',{...mid(i),brick:brick(c),gold:c==='f'});
        // A wide AP nose straddling a seam can chip two plates across the
        // same course of base armour. It never tunnels through a second row.
        if(c==='h'&&b.ap){
          const j=adjacentPlate(b,i);
          if(this.map[j]==='h'){
            this.map[j]='.';t.bricks++;this.emit('debris',{...mid(j),brick:false});
          }
        }
        // At close range the shell also clips the next brick across the tank's width.
        // A single-file breach is narrower than the tracks.
        if(i===cell&&brick(c)&&dist(t,b)<3.6){
          const horiz=Math.abs(b.dx)>Math.abs(b.dy),step=horiz?W:1;
          const side=horiz?b.y:b.x,first=(side-Math.floor(side)<.49999?-1:1);
          for(const sign of [first,-first]){
            const j=i+sign*step;
            if(this.map[j]!==c||(!horiz&&Math.floor(j/W)!==Math.floor(i/W)))continue;
            this.map[j]='.';this.emit('debris',{...mid(j),brick:true,gold:c==='f'});t.bricks++;break;
          }
        }
        if(c==='b'&&this.rand()<.275){
          // Rare items can also drop during the opening moves.
          const n=this.rand();
          const shovel=n>=.93&&!this.open&&!this.loot.some(o=>o.type==='breach');
          const type=shovel?'breach':n<.26?'heal':n<.43?'ghost':n<.65?'spread':n<.82?'ap':'repair';
          this.loot.push({...mid(i),type,life:23});
        }
      }else this.emit('spark',b);
      return true;
    }
    for(const o of this.boxes)if(hitsBox(b.x,b.y,o)){
      o.hp-=b.ap?2:1;o.hit=.15;this.emit('spark',b);
      if(o.hp<=0){
        this.boxes.splice(this.boxes.indexOf(o),1);this.emit('unbox',o);
        this.loot.push({x:o.x,y:o.y,type:o.type,life:29});
      }
      return true;
    }
    const base=this.bases[1-t.team];
    if(dist(b,base)<1.23){
      this.hurt(base,b.ap?2:1,t);return true;
    }
    for(const o of this.tanks){
      if(o===t||o.hp===0||o.fly||dist(o,b)>.8)continue;
      if(o.team===t.team){
        if(b.kind==='repair'&&o.hp<o.max){o.hp++;this.emit('heal',o);return true}
        continue;
      }
      if(o.protect>0)this.emit('spark',b);
      this.hurt(o,b.ap?2:1,t);return true;
    }
    return false;
  }
  drop(round){
    const left=[6,10,W-10,W-6][round];
    for(let j=0;j<2;j++)for(let z=0;z<70;z++){
      const x=clip((j?W-left:left)+Math.floor(this.rand()*8-4),2,W-3)+.5;
      const y=this.cy+(j?1:-1)*(1+Math.floor(this.rand()*5));
      const type=(j===round%2&&(round>0||this.l===4))?'jump':['ap','spread','ap','repair','spread'][Math.floor(this.rand()*5)];
      if(!this.clear(x,y)||this.drops.some(d=>dist(d,{x,y})<4)||this.boxes.some(d=>dist(d,{x,y})<2.8))continue;
      this.drops.push({x,y,wait:2.25,hp:4,hit:0,type});break;
    }
    this.emit('supply',{round});
  }
  finish(win,why){
    if(this.result)return;
    const p=this.hero,stars=[win===0,win===0&&this.bases[1].hp===0,win===0&&STAGES[this.l][3](p)];
    this.result={win,why,stars};this.emit('finish',this.result);
  }
  step(inputs={}){
    if(this.result)return;
    const dt=DT,previousCapacity=this.capacity;
    this.elapsed++;this.time=Math.max(0,120-this.elapsed/60);
    const prev=this.left;this.left=Math.ceil(this.time);
    if(prev!==this.left){
      // Fill only newly opened slots. Keep the existing reload fraction,
      // shot cooldown and special ammunition intact. Respawns use the new cap.
      const added=this.capacity-previousCapacity;
      if(added>0)for(const t of this.tanks)if(t.hp)t.ammo+=added;
      if(DROPS.includes(this.left))this.drop(DROPS.indexOf(this.left));
      if(this.left<=10&&this.left>0)this.emit('tick',{});
    }
    for(const o of this.bases)o.hit=Math.max(0,o.hit-dt);
    for(const o of this.boxes)o.hit=Math.max(0,o.hit-dt);
    for(let i=this.drops.length-1;i>=0;i--){
      const z=this.drops[i];z.wait-=dt;
      if(z.wait<=0){
        for(const t of this.tanks)if(t.hp&&!t.fly&&dist(t,z)<1.36)this.hurt(t,t.hp,null);
        this.drops.splice(i,1);this.boxes.push(z);this.emit('land',z);
      }
    }
    for(let i=this.loot.length-1;i>=0;i--){
      const o=this.loot[i];o.life-=dt;
      const t=this.tanks.find(t=>t.hp&&!t.fly&&dist(t,o)<1.12);
      if(t)this.collect(t,o);
      if(t||o.life<=0)this.loot.splice(i,1);
    }
    const capacity=this.capacity,reload=this.roomFinal?TUNE.roomFinalReload:TUNE.reload;
    for(const t of this.tanks){
      t.fired=false;
      if(!t.hp){t.dead-=dt;if(t.dead<.00001)this.spawn(t,false);continue}
      for(const k of ['cd','hit','fire','boost','protect','ghost','reveal'])t[k]=Math.max(0,t[k]-dt);
      if(t.ammo<capacity){
        t.reload+=dt/(reload*(t.player?1:1.28-.045*this.l));
        if(t.reload>=1-1e-9){t.ammo++;t.reload=t.ammo===capacity?0:Math.max(0,t.reload-1)}
      }
      if(t.fly){
        const f=t.fly;f.p+=dt/.36;const k=Math.min(f.p,1);
        t.x=f.sx+(f.x-f.sx)*k;t.y=f.sy+(f.y-f.sy)*k;
        if(k===1){
          if(!this.clear(t.x,t.y)){t.x=f.sx;t.y=f.sy}
          t.fly=null;
          for(let i=0;i<18;i++)this.shell(t,i*TAU/18,'jump',6.5);
          this.emit('blast',t);t.protect=.38;
        }
        continue;
      }
      let vx=0,vy=0;
      if(this.map[index(t.x,t.y)]==='>')t.boost=1.02;
      const keys=inputs.controls?inputs.controls[t.id]:inputs;
      const manual=t.player&&keys&&!keys.bot;
      if(manual){
        const drive=driveVector(keys.x||0,keys.y||0,t.boost);
        if(drive){
          t.angle=drive.dir;
          vx=drive.vx*this.kit.speed;vy=drive.vy*this.kit.speed;
        }
        if(keys.aim!=null)t.angle=keys.aim;
        if(keys.leap)this.leap(t);
        if(keys.shoot&&(!keys.repeat||this.extended)&&!t.cd&&t.ammo&&!t.fly){
          const press=keys.taps?.[0],dir=press?.dir??t.angle;
          const assist=press?.assist??(keys.assist!==false&&keys.aim==null);
          this.fire(t,assist?this.guided(t,dir):dir,keys.repeat);
        }
      }else{
        const a=t.ai;
        a.tick-=dt;a.wait-=dt;a.roam-=dt;a.hold-=dt;a.depart-=dt;
        if(a.tick<=0){
          a.tick=this.online||t.team?this.enemy.think+this.rand()*.063-this.l*.007:.215+this.rand()*.065-this.l*.008;
          this.decide(t);
        }
        t.angle=a.yaw;
        const speed=(this.online||t.team?4.02+.066*this.l:4.09+.035*this.l)*a.v*(t.boost>0?1.48:1);
        vx=Math.cos(a.yaw)*speed;vy=Math.sin(a.yaw)*speed;
      }
      t.face=manual?driverFace(t.face,t.angle):t.face+delta(t.face,t.angle)*.57;
      if(t.fly)continue;
      const x=t.x,y=t.y;
      if(vx||vy)this.move(t,vx*dt,vy*dt,manual);
      t.vx=(t.x-x)/dt;t.vy=(t.y-y)/dt;
      const travel=len(t.x-x,t.y-y);
      t.walk+=travel;t.moving=travel>.002;
      t.ai.blocked=(vx||vy)&&travel<.012?(t.ai.blocked||0)+dt:0;
    }
    for(let i=0;i<this.tanks.length;i++){
      const a=this.tanks[i];if(!a.hp||a.fly)continue;
      for(let j=i+1;j<this.tanks.length;j++){
        const b=this.tanks[j];if(!b.hp||b.fly)continue;
        const d=dist(a,b);if(d>=1.32)continue;
        const off=(1.32-d)*.32,dir=aim(a,b),dx=Math.cos(dir)*off,dy=Math.sin(dir)*off;
        this.move(a,-dx,-dy);this.move(b,dx,dy);
      }
    }
    for(let i=this.shots.length-1;i>=0;i--){
      const b=this.shots[i],flying=advanceShell(b);
      if(this.contact(b))this.shots.splice(i,1);
      else if(!flying){this.emit('expire',b);this.shots.splice(i,1)}
      if(this.result)return;
    }
    if(!this.time){
      const diff=this.score[0]-this.score[1];
      if(diff)this.finish(diff>0?0:1,'时间到，击毁数较多的一方获胜');
      else this.finish(this.first,this.first<0?'双方均无击毁记录':'击毁数相同，首杀方获胜');
    }
  }
}
if(typeof module!=='undefined')module.exports={Battle,STAGES,makeMap,MAP_VERSION,W,H:ARENAS[0].height,DT,R,KIT,TUNE,DIFFICULTIES,GARAGE,loadout,experience,cameraScale,profile,recordResult,tapFire,finishInput};
