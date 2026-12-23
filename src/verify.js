const assert=require('node:assert/strict'),{Battle,STAGES,W,DT,R,GARAGE,TUNE,cameraScale,loadout,experience,profile,recordResult}=require('./battle.js');
function test(name,run){run();console.log('PASS',name)}
const fixture=(options={})=>{
 const b=new Battle(0,3881,()=>{},options);
 b.tanks=[b.hero];b.hero.x=14.5;b.hero.y=14.5;b.map.fill('.');return b
};
const wait=(b,n)=>{while(n-->0)b.step()};
test('26-cell islands have symmetric starts and open routes for full-size tanks',()=>{
 const heights=[38,34,38,34,34,38];
 assert.equal(W,26);assert.equal(STAGES.length,heights.length);
 for(const [i,h] of heights.entries()){
  const b=new Battle(i,135);
  assert.equal(b.height,h);assert.equal(b.map.length,W*h);
  assert.deepEqual(b.map,b.map.slice().reverse());
  assert.deepEqual(b.tanks.map(t=>[t.x,t.y]),[[7,h-1],[13,h-5],[19,h-1],[19,1],[13,5],[7,1]]);
  // Flood fill using real hull clearance, without breaking bricks or jumping.
  const reachable=new Set([b.hero.y*W+b.hero.x]);
  for(const k of reachable)for(const n of [k+1,k-1,k+W,k-W]){
   if(!reachable.has(n)&&b.clear(n%W,Math.floor(n/W)))reachable.add(n);
  }
  for(const t of b.tanks)assert.ok(reachable.has(t.y*W+t.x),'island '+(i+1)+' blocked spawn '+t.id);
 }
});
test('four round bursts, cooldown and progressive reload',()=>{
  const b=fixture();
  for(let i=0;i<4;i++){b.step({shoot:true});assert.equal(b.hero.ammo,3-i);wait(b,8)}
  b.step({shoot:true});assert.equal(b.hero.ammo,0);wait(b,19);assert.equal(b.hero.ammo,1);wait(b,180);assert.equal(b.hero.ammo,4)
});
test('camera coverage, unboosted travel, shell speed and reach',()=>{
 const s=cameraScale(1920,1080);
 assert.ok(Math.abs(1920/s-33.87)<.01&&Math.abs(1080/s-19.05)<.01);
 for(const [w,h] of [[918,516],[667,320],[844,390],[932,430],[960,432]]){
  const k=cameraScale(w,h);
  assert.ok(Math.abs(h/k-19.05)<.001);
  assert.ok(Math.abs(1.35*k/h-.071)<.001);
 }
 const b=fixture(),p=b.hero;p.x=7.5;
 for(let n=0;n<54;n++)b.step({x:0,y:-1});
 assert.ok(Math.abs(p.y-(14.5-3.78))<.0001);
 b.step({shoot:true});const sh=b.shots[0];assert.ok(Math.abs(sh.dy+12.35)<1e-6);
 wait(b,35);assert.equal(b.shots.length,1);assert.ok(p.y-sh.y<8.1);
 b.step();assert.equal(b.shots.length,0);assert.ok(Math.abs(p.y-sh.y-8.1)<1e-8);
 for(const aspect of [[320,800],[932,430],[1366,768],[3840,960]]){
  const [x,y]=aspect,s=cameraScale(x,y);assert.ok(x/s<=43.001&&y/s<=25.001);
 }
});
test('the full visible sector, including the arc and both edges, matches the assist test',()=>{
 const b=new Battle(0,12),p=b.hero,e=b.tanks[3];
 b.tanks=[p,e];b.map.fill('.');p.x=13;p.y=17;
 const rad=Math.PI/180;
 for(const axis of [0,179*rad,-179*rad])for(const side of [-1,1]){
   for(const [d,degrees,lock] of [[2,11,true],[2,11.01,false],[8.1,11,true],[8.1,11.01,false],[8.101,4,false]]){
     const dir=axis+side*degrees*rad;
     e.x=p.x+d*Math.cos(dir);e.y=p.y+d*Math.sin(dir);
     const error=b.guided(p,axis)-(lock?dir:axis);
     assert.ok(Math.cos(error)>.999999999);
   }
 }
});
test('moving shots correct once without steering, slowing, following or overriding manual aim',()=>{
 for(const control of [{},{assist:false},{aim:0}]){
   const b=new Battle(0,20),p=b.hero,e=b.tanks[3];
   b.tanks=[p,e];b.map.fill('.');p.x=10;p.y=15;e.x=16;e.y=16;e.ai.tick=100;
   b.step({x:1,shoot:true,...control});
   const sh=b.shots[0],expected=control.assist===false||control.aim===0?0:Math.atan2(1,6);
   assert.equal(sh.dir,expected);assert.equal(p.fireDir,expected);
   assert.equal(p.angle,0);assert.equal(p.face,0);assert.equal(p.x,10.07);
   e.y=13;
   for(let k=0;k<10;k++)b.step({x:-1});
   assert.equal(p.angle,Math.PI);assert.equal(p.face,Math.PI);
   assert.ok(Math.abs(p.walk-11*TUNE.drive*DT)<1e-8);
   assert.equal(sh.dir,expected);assert.ok(Math.abs((sh.y-15)-(sh.x-10)*Math.tan(expected))<1e-8);
 }
});
test('assist checks exposure, shield, cover and target priority even for AP',()=>{
 const b=new Battle(1,77),p=b.hero,e=b.tanks[3],second=b.tanks[4],ally=b.tanks[1];
 b.tanks=[p,e,ally];b.map.fill('.');p.x=6;p.y=15;e.x=12;e.y=16;
 ally.x=10;ally.y=15.1;p.gun='ap';
 const dir=Math.atan2(1,6);
 assert.equal(b.guided(p,0),dir);
 for(const cell of ['b','s','h','f','~']){
   b.map[W*15+9]=cell;assert.equal(b.guided(p,0),cell==='~'?dir:0);
 }
 b.map[W*16+12]='g';assert.equal(b.guided(p,0),0);
 e.reveal=1;assert.equal(b.guided(p,0),dir);
 b.map.fill('.');e.reveal=0;
 for(const key of ['ghost','protect','fly']){
   e[key]=1;assert.equal(b.guided(p,0),0);e[key]=0;
 }
 second.x=10;second.y=14.7;b.tanks.push(second);
 assert.equal(b.guided(p,0),Math.atan2(second.y-p.y,4));
 b.boxes.push({hp:4,x:8,y:15});assert.equal(b.guided(p,0),0);
 b.boxes[0].x=14;assert.equal(b.guided(p,0),Math.atan2(second.y-p.y,4));
});
test('ordinary and AP projectiles stop at their own range and hit on the last partial step',()=>{
 for(const [gun,range] of [['',8.1],['ap',9.2]]){
   const b=fixture(),p=b.hero;p.gun=gun;
   let end;b.emit=(event,o)=>{if(event==='expire')end=o};
   b.step({shoot:true});wait(b,45);
   assert.ok(end&&Math.abs(p.y-end.y-range)<1e-8);
   // The last fraction of a tick just crosses this cell boundary.
   p.y=10+range-.005;b.map[W*9+14]='b';
   b.step({shoot:true});wait(b,45);assert.equal(b.map[W*9+14],'.');
   p.y=10+range+.005;b.map[W*9+14]='b';
   b.step({shoot:true});wait(b,45);assert.equal(b.map[W*9+14],'b');
 }
});
test('tap intervals and optional extended held fire preserve the first reload from empty',()=>{
 for(const repeat of [false,true]){
  const b=fixture({mode:repeat?'extended':'classic'}),times=[];b.emit=e=>{if(e==='shot')times.push(b.elapsed)};
  for(let i=0;i<55;i++)b.step({shoot:true,repeat});
  assert.deepEqual(times,repeat?[1,11,21,31,55]:[1,9,17,25,55])
 }
});
test('fixed standard kit, local upgrades, special bursts and respawn',()=>{
 assert.equal(loadout(0,999).hp,6);assert.equal(loadout(0,999).lv,1);
 assert.equal(experience(false),1);assert.equal(experience(true),2);
 assert.deepEqual([0,1,2,5,6].map(n=>loadout(1,n).hp),[8,8,9,9,10]);
 for(const id of [2,3,4]){
  assert.deepEqual([0,2,6].map(n=>loadout(id,n).rounds),[4,6,8]);
  const b=new Battle(0,997,()=>{},{mode:'extended',vehicle:id}),p=b.hero;
  assert.equal(p.gun,GARAGE[id].gun);assert.equal(p.ammo,4);
  assert.ok(b.tanks.slice(1).every(t=>t.gun===''&&t.max===3));b.tanks=[p];
  for(let i=0;i<4;i++){b.step({shoot:true});wait(b,7);assert.equal(p.reserve,3-i)}
  assert.equal(p.gun,'');b.collect(p,{type:'repair'});b.step({shoot:true});assert.equal(p.gun,'repair');assert.equal(p.reserve,0);
  b.hurt(p,100,null);wait(b,300);assert.equal(p.gun,GARAGE[id].gun);assert.equal(p.ammo,4);assert.equal(p.reserve,4)
 }
});
test('2018 training ignores saved vehicle and XP even after respawn',()=>{
 for(let i=0;i<6;i++){
  const b=new Battle(i,99,()=>{},{vehicle:i%4+1,xp:6,timed:true});
  assert.equal(b.mode,'classic');assert.equal(b.left,120);assert.equal(b.kit.id,0);
  assert.equal(b.hero.y,b.bases[0].y);assert.equal(b.hero.x,b.bases[0].x-6);
  assert.deepEqual(b.tanks.map(t=>t.hp),[6,3,3,3,3,3]);
  assert.ok(b.tanks.every(t=>t.ammo===4&&t.gun===''&&t.reserve===0));
  b.tanks=[b.hero];b.collect(b.hero,{type:'ap'});b.hurt(b.hero,9,null);wait(b,300);
  assert.equal(b.hero.hp,6);assert.equal(b.hero.gun,'');assert.equal(b.hero.ammo,4);
 }
});
test('older saves retain records and XP, the modes save progress separately',()=>{
 const old={vehicle:3,xp:[0,1,6,1,5],timed:true,level:3,games:11,wins:7,best:5,total:62,record:[{kills:7,stars:[true,false,true]}],sound:false};
 const cfg=profile(old);
 assert.equal(cfg.legacy.games,11);assert.deepEqual(cfg.legacy.record[0],old.record[0]);assert.equal(cfg.sound,false);
 assert.equal(cfg.vehicle,3);assert.equal(cfg.timed,undefined);assert.equal(cfg.classic.level,3);
 cfg.classic.level=1;assert.equal(cfg.extended.level,3);
 const match=mode=>new Battle(cfg[mode].level,634,()=>{},{mode,vehicle:cfg.vehicle,xp:cfg.xp[cfg.vehicle]});
 const a=match('classic');a.hero.kills=6;a.finish(0,'win');recordResult(cfg,a);
 assert.equal(cfg.extended.games,0);assert.deepEqual(cfg.xp,old.xp);assert.equal(cfg.classic.record[1].kills,6);
 const e=match('extended');e.finish(1,'loss');recordResult(cfg,e);
 assert.equal(cfg.classic.games,1);assert.equal(cfg.classic.wins,1);assert.equal(cfg.extended.wins,0);assert.equal(cfg.extended.games,1);
 assert.equal(cfg.xp[3],2);assert.equal(match('extended').hero.reserve,6);
 assert.equal(match('classic').hero.reserve,0);assert.equal(cfg.legacy.games,11);
 assert.deepEqual(profile(JSON.parse(JSON.stringify(cfg))),cfg);
});
test('solo training and extended keep four slots, normal reload and both forts through the last 30 seconds',()=>{
 for(const mode of ['classic','extended'])for(const timed of [true,false]){
  const b=new Battle(0,988,()=>{},{mode,timed,vehicle:1,xp:6});
  b.tanks=[b.hero];const initial=b.map.slice();b.elapsed=5340;b.left=31;
  assert.equal(b.hero.max,mode==='extended'?10:6);
  b.step({shoot:true});wait(b,53);assert.equal(b.hero.ammo,3);b.step();assert.equal(b.hero.ammo,4);
  for(const left of [30,29,26,20,10,1,0]){
   wait(b,(120-left)*60-b.elapsed);assert.equal(b.left,left);
   assert.equal(b.open,false);assert.equal(b.capacity,4);assert.equal(b.hero.ammo,4);assert.deepEqual(b.map,initial);
   if(left>0){b.step({shoot:true});wait(b,53);assert.equal(b.hero.ammo,3);b.step();assert.equal(b.hero.ammo,4)}
  }
 }
});
test('the last 30 seconds change neither tap cooldown nor projectile speed in either mode',()=>{
 for(const online of [false,true])for(const elapsed of [5100,5396,5500]){
   const b=fixture(online?{seats:['蓝方']}:{}),times=[];
   b.elapsed=elapsed;b.left=Math.ceil(120-elapsed/60);
   b.emit=e=>{if(e==='shot')times.push(b.elapsed-elapsed)};
   for(let i=0;i<25;i++)b.step({shoot:true});
   assert.deepEqual(times,[1,9,17,25]);
   assert.ok(b.shots.every(o=>Math.abs(o.dy+12.35)<1e-6));
 }
});
test('only the short-pool opener has solid steel, every other island has a mirrored 2x2 brick flank',()=>{
 for(let stage=0;stage<6;stage++)for(const mode of ['classic','extended'])for(const team of [0,1]){
  const b=new Battle(stage,99,()=>{},{mode,vehicle:1}),p=b.tanks[team?3:0],base=b.bases[1-team];
  p.player=true;b.tanks=[p];p.x=base.x+(team?6:-6);p.y=base.y;p.angle=team?Math.PI:0;
  const steel=stage===0;
  assert.equal(b.armored,steel,mode+' stage '+(stage+1));
  const rows=[0,1,2,3].map(d=>{
    const start=(team?b.height-1-d:d)*W+base.x-3;
    return b.map.slice(start,start+6).join('');
  });
  const side=steel?'hh..hh':team?'hh..ff':'ff..hh';
  assert.deepEqual(rows,[side,side,'hhhhhh','hhhhhh']);
  assert.equal(b.map.filter(c=>c==='f').length,steel?0:8);
  assert.ok(!b.line(p,base));assert.equal(b.line(p,base,false,true),!steel);
  for(let i=0;i<2;i++){b.step({shoot:true});wait(b,19)}
  assert.equal(base.hp,4);assert.equal(b.line(p,base),!steel);b.step({shoot:true});wait(b,30);
  assert.equal(base.hp,steel?4:3);assert.ok(b.left>118);assert.equal(b.open,false);
  assert.equal(b.map.filter(c=>c==='h').length,steel?40:32);
 }
});
test('extended starting AP opens both courses and damages the base only on subsequent shots',()=>{
 for(const level of [0,4]){
  const b=new Battle(level,99,()=>{},{mode:'extended',vehicle:3}),p=b.hero;
  b.tanks=[p];p.x=W/2;p.y=6.5;
  for(const [shots,hp] of [4,4,2,0].entries()){
   b.step({shoot:true});wait(b,25);
   assert.equal(b.bases[1].hp,hp);
   assert.equal(p.reserve,3-shots);
   assert.equal(p.bricks,Math.min(shots+1,2)*2);
  }
  assert.equal(b.result.win,0);
 }
});
test('ordinary shots bounce and AP clears two steel layers one plate at a time',()=>{
 const b=new Battle(0,99),p=b.hero;b.tanks=[p];p.x=W/2+.5;p.y=6.5;
 const gate=3*W+W/2;b.step({shoot:true});wait(b,19);
 assert.equal(b.map[gate],'h');assert.equal(b.bases[1].hp,4);
 b.collect(p,{type:'ap'});b.step({shoot:true});wait(b,22);
 assert.equal(b.map[gate],'.');assert.equal(b.map[gate-1],'h');assert.equal(b.bases[1].hp,4);
 assert.equal(b.map[gate-W],'h');
 b.step({shoot:true});wait(b,20);assert.equal(b.map[gate-W],'.');assert.equal(b.bases[1].hp,4);
 b.step({shoot:true});wait(b,20);assert.equal(b.bases[1].hp,2);
 b.step({shoot:true});wait(b,20);assert.ok(b.left>118);assert.equal(b.result.win,0);
});
test('an AP hit across a base seam opens two adjacent plates in the outer layer only',()=>{
 for(const side of [false,true]){
   const b=new Battle(0,73),p=b.hero;b.tanks=[p];p.gun='ap';
   p.x=side?7:13.75;p.y=side?1:7;p.angle=side?0:-Math.PI/2;
   b.step({shoot:true});wait(b,28);
   const holes=side?[10,W+10]:[3*W+13,3*W+14];
   for(const i of holes){assert.equal(b.map[i],'.');assert.equal(b.map[i+(side?1:-W)],'h')}
   assert.equal(p.bricks,2);assert.equal(b.bases[1].hp,4);assert.equal(b.open,false);
 }
});
test('a glancing AP shot follows the face it crossed without chipping the row behind it',()=>{
 const b=new Battle(0,73),p=b.hero;b.tanks=[p];p.gun='ap';
 // Cross the front at (13.1,4) with more horizontal than vertical speed.
 p.x=9.1;p.y=6;p.angle=Math.atan2(-2,4);
 b.step({shoot:true,assist:false});wait(b,23);
 assert.equal(b.map[3*W+13],'.');assert.equal(b.map[3*W+12],'.');
 assert.equal(b.map[2*W+13],'h');assert.equal(b.map[2*W+12],'h');
 assert.equal(p.bricks,2);assert.equal(b.bases[1].hp,4);
});
test('only collecting the shovel clears both forts without touching regular terrain',()=>{
 for(let i=0;i<6;i++){
  const b=new Battle(i,167),p=b.tanks[i%2?0:4],before=b.map.slice();
  b.loot.push({type:'breach',x:p.x,y:p.y,life:22});b.step();assert.equal(b.open,true);assert.deepEqual(b.demolition,{left:120,name:p.name,team:p.team});
  assert.deepEqual(b.map,before.map(c=>c==='f'||c==='h'?'.':c));
  assert.deepEqual(b.bases.map(base=>base.hp),[4,4]);assert.equal(b.loot.length,0);
 }
});
test('damage and exact five second respawn',()=>{
 const b=new Battle(0,9204),p=b.hero,t=b.tanks[5];b.hurt(p,6,t);b.tanks=[p];assert.equal(b.score[1],1);assert.equal(p.hp,0);wait(b,299);assert.equal(p.hp,0);b.step();assert.equal(p.hp,6);assert.ok(p.protect>0);b.hurt(p,6,t);assert.equal(p.hp,6)
});
test('all four warnings, crate impact, first-kill tiebreak and draw',()=>{
 let events=[];const b=fixture();b.emit=(e)=>{if(e==='supply')events.push(b.left)};
 wait(b,1200);const z=b.drops[0];assert.ok(z);Object.assign(b.hero,{x:z.x,y:z.y});wait(b,138);assert.equal(b.hero.hp,0);assert.equal(b.boxes[0].hp,4);wait(b,7200-1338);
 assert.deepEqual(events,[100,70,40,20]);assert.equal(b.left,0);assert.equal(b.result.win,-1);assert.equal(b.open,false);
 for(let k=0;k<=1;k++){const t=fixture();t.elapsed=7199;t.score=[3,3];t.first=k;t.step();assert.equal(t.result.win,k);const t2=fixture();t2.elapsed=7199;t2.score[k]=3;t2.step();assert.equal(t2.result.win,k)}
});
test('brick, steel, water and AP collision',()=>{
 const b=fixture(),p=b.hero;
 b.map[W*11+14]='b';b.step({shoot:true});wait(b,16);assert.equal(b.map[W*11+14],'.');
 b.map[W*11+14]='s';b.step({shoot:true});wait(b,16);assert.equal(b.map[W*11+14],'s');
 b.collect(p,{type:'ap'});b.step({shoot:true});wait(b,16);assert.equal(b.map[W*11+14],'.');
 b.map[W*11+14]='~';b.map[W*9+14]='b';b.step({shoot:true});wait(b,22);assert.equal(b.map[W*9+14],'.');assert.equal(b.clear(14.5,11.5),false)
});
test('two close shots open a driveable route through stage 2 starting wall',()=>{
 const b=new Battle(1,993),p=b.hero;b.tanks=[p];
 const advance=d=>{for(let i=0;i<Math.ceil(d/(TUNE.drive*DT));i++)b.step({x:0,y:-1})};
 advance(3.33);
 assert.ok(p.y>=b.height-6);b.step({shoot:true});wait(b,12);b.step({shoot:true});wait(b,12);
 advance(4.45);assert.ok(p.y<b.height-8-R,'stuck at '+p.y);
});
test('a point-blank shot widens a one-cell slit, a ranged shot leaves it intact',()=>{
 for(const dir of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const b=fixture(),p=b.hero;p.angle=dir;
  const dx=Math.round(Math.cos(dir)),dy=Math.round(Math.sin(dir));
  const offsets=[-1,1].map(off=>(14+4*dy+off*dx)*W+14+4*dx+off*dy);
  for(const i of offsets)b.map[i]='b';
  b.step({shoot:true});wait(b,42);assert.ok(offsets.every(i=>b.map[i]==='b'));
  for(let n=0;n<57;n++)b.step({x:dx,y:dy});
  assert.ok(p.walk<3.5);
  b.step({shoot:true});assert.equal(offsets.filter(i=>b.map[i]==='b').length,1);
  for(let n=0;n<56;n++)b.step({x:dx,y:dy});
  assert.ok(p.walk>6);
 }
});
test('the computer can fire at a yellow flank before a shovel drops',()=>{
 const b=new Battle(1,1048),t=b.tanks[3],base=b.bases[0];b.tanks=[t];
 Object.assign(t,{x:base.x+5,y:base.y});Object.assign(t.ai,{wait:0,depart:0,tick:0});
 b.decide(t);assert.equal(t.ammo,3);assert.ok(Math.cos(t.angle)<-.99);wait(b,20);
 assert.ok(b.map.filter(c=>c==='f').length<8);assert.equal(b.bases[1].hp,4);
});
test('base destruction immediately ends the round',()=>{
 const b=new Battle(0,812),p=b.hero;b.tanks=[p];p.x=W/2;p.y=6.5;
 b.collect(p,{type:'breach'});for(let i=0;i<4;i++){b.step({shoot:true});wait(b,8)}
 wait(b,31);assert.equal(b.bases[1].hp,0);assert.deepEqual(b.result.stars,[true,true,false]);assert.equal(b.result.win,0);
});
test('jump is unavailable without a pickup and single-use after collecting it',()=>{
 const b=fixture(),p=b.hero;b.step({leap:true});assert.equal(p.fly,null);assert.equal(p.jumps,0);
 b.collect(p,{type:'jump'});assert.equal(p.jump,true);b.step({leap:true});assert.ok(p.fly);assert.equal(p.jump,false);
 wait(b,23);b.step({leap:true});assert.equal(p.jumps,1);assert.equal(p.fly,null);
});
test('7 pickups, three-way healing fire, camouflage and water jump',()=>{
 const b=fixture(),p=b.hero;b.collect(p,{type:'spread'});b.step({shoot:true});assert.equal(b.shots.length,3);wait(b,45);
 p.hp=2;b.collect(p,{type:'heal'});assert.equal(p.hp,5);b.collect(p,{type:'ghost'});assert.ok(!b.visible(p,1));
 b.collect(p,{type:'repair'});b.step({shoot:true});assert.ok(b.visible(p,1));assert.equal(b.shots.length,3);
 let ally={...p,id:1,x:14.5,y:13.5,hp:1,max:3};b.tanks.push(ally);b.contact(b.shots[1]);assert.equal(ally.hp,2);b.tanks.pop();
 wait(b,50);b.map[W*11+14]='~';b.collect(p,{type:'jump'});b.step({leap:true});wait(b,22);assert.ok(p.y<10);assert.equal(b.shots.length,18);
 b.map[0]='f';b.map[1]='h';b.collect(p,{type:'breach'});assert.equal(b.map[0],'.');assert.equal(b.map[1],'.');
 b.collect(p,{type:'ap'});assert.equal(p.items,7);
});
test('bots advance in lanes and first contact includes a reaction delay',()=>{
 const b=new Battle(0,926);
 const starts=b.tanks.map(t=>t.x);
 for(let n=0;n<48;n++){
  b.step();
  for(const t of b.tanks.slice(1))if(t.walk<=2)assert.equal(t.x,starts[t.id]);
 }
 assert.ok(b.tanks.slice(1).every(t=>t.walk>2));
 // The centre pair now encounters steel earlier. Both must steer around it.
 for(let n=48;n<160;n++)b.step();
 for(const t of [b.tanks[1],b.tanks[4]])assert.ok(Math.abs(t.x-W/2)>2&&b.clear(t.x,t.y));
 const t=b.tanks[3],p=b.hero;b.tanks=[p,t];b.map.fill('.');
 Object.assign(p,{x:14.5,y:14.5});Object.assign(t,{x:14.5,y:10.5});
 Object.assign(t.ai,{depart:0,tick:0,wait:0,hold:0,lock:-1});
 b.step();assert.equal(t.ammo,4);assert.ok(t.ai.wait>=.3);assert.equal(t.ai.lock,p.id);
 wait(b,14);assert.equal(t.ammo,4);
});
for(let i=0;i<6;i++)test('island '+(i+1)+' / start positions, fair rules, accessible and finite matches',()=>{
 let wins=0,loss=0,firstEnd=120;
 for(let n=0;n<12;n++){
  const b=new Battle(i,444+107*n);assert.equal(b.tanks.length,6);
  for(const t of b.tanks)assert.ok(b.clear(t.x,t.y));
  let maxdist=0;
  for(let k=0;k<=7200&&!b.result;k++){
    b.step({bot:true});if(k%15===0)for(const t of b.tanks){
      assert.ok(Number.isFinite(t.x+t.y)&&t.x>0&&t.x<W&&t.y>=0&&t.y<b.height);
      assert.ok(t.ammo>=0&&t.ammo<=4&&t.hp>=0&&t.hp<=t.max);
      if(t.team===0)maxdist=Math.max(maxdist,b.height-t.y)
    }
  }
  assert.ok(maxdist>14);assert.ok(b.result);assert.equal(b.score[0],b.tanks.slice(0,3).reduce((a,x)=>a+x.kills,0));
  if(b.result.win===0)wins++;else loss++;
  firstEnd=Math.min(firstEnd,b.elapsed/60);
 }
 console.log('  automated blue win / other / shortest',wins,loss,firstEnd.toFixed(1));
});
