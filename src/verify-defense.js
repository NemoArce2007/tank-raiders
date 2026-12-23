const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Battle, W, DT, R, TUNE, profile } = require('./battle.js');

const modes = ['easy', 'normal', 'hard'];
const create = (difficulty='normal',seed=444,level=0) => new Battle(level,seed,()=>{},{difficulty});

test('old saves have normal opponents and standard steering, each mode remembers its own difficulty',()=>{
  const old=profile({classic:{games:9},extended:{level:3},sensitivity:99});
  assert.equal(old.classic.games,9);
  assert.equal(old.classic.difficulty,'normal');
  assert.equal(old.extended.difficulty,'normal');
  assert.equal(old.sensitivity,1);
  old.classic.difficulty='hard'; old.extended.difficulty='easy'; old.sensitivity=2;
  assert.deepEqual(profile(JSON.parse(JSON.stringify(old))),old);
  assert.equal(create('__proto__').difficulty,'normal');
});

test('harder opponents react sooner on every map without changing armour, ammo or the round clock',()=>{
  for(let l=0;l<6;l++){
    const times=modes.map(mode=>{
      const b=create(mode,2222,l),t=b.tanks[3],p=b.hero;
      assert.deepEqual(b.tanks.map(o=>o.hp),[6,3,3,3,3,3]);
      assert.ok(b.tanks.every(o=>o.ammo===4));
      assert.equal(b.left,120);
      b.map.fill('.'); b.tanks=[p,t];
      Object.assign(p,{x:14.5,y:20});Object.assign(t,{x:14.5,y:16});
      Object.assign(t.ai,{depart:0,tick:0,wait:0,hold:0});
      b.step();
      assert.equal(t.ai.lock,p.id);
      assert.equal(t.ammo,4);
      return [t.ai.wait,t.ai.tick];
    });
    for(const i of [0,1])assert.ok(times[0][i]>times[1][i]&&times[1][i]>times[2][i]);
  }
});

test('both teams patrol the fort on all six maps instead of chasing distant pickups',()=>{
  for(const mode of modes)for(let l=0;l<6;l++){
    const b=create(mode,400+l,l);
    for(const guard of [b.tanks[2],b.tanks[5]]){
      const home=b.bases[guard.team],k=guard.team?1:-1;
      b.tanks=[guard];
      b.loot=[{x:guard.x,y:guard.y+k*7,type:'ap',life:22}];
      for(let i=0;i<600;i++){
        b.step();
        assert.ok(Math.hypot(guard.x-home.x,guard.y-home.y)<8.5);
      }
      assert.equal(guard.ai.role,'patrol');
      assert.equal(guard.items,0);
      assert.ok(guard.walk>6);
    }
  }
});

test('guards patrol the vulnerable flank in training, extended games and rooms',()=>{
  for(const options of [{},{mode:'extended',vehicle:3},{seats:['blue',null,null,'red']}]){
    for(let level=0;level<6;level++){
      const b=new Battle(level,444,()=>{},options);
      for(const guard of [b.tanks[2],b.tanks[5]]){
        const home=b.bases[guard.team],goal=b.defense(guard,[],b.enemy).goal;
        if(level===0)assert.ok(Math.abs(goal.y-home.y)>4);
        else assert.ok((goal.x-home.x)*(guard.team?-1:1)>4);
      }
    }
  }
});

test('the guard prioritises an intruder, calls backup and never aims at a hidden target',()=>{
  const b=create(),p=b.hero,g=b.tanks[5],home=b.bases[1];
  b.map.fill('.');
  Object.assign(g,{x:9,y:3});
  Object.assign(p,{x:9,y:8});
  b.loot=[{x:7,y:3,type:'spread',life:10}];
  b.decide(g);
  assert.equal(g.ai.role,'intercept');
  assert.equal(g.ai.lock,p.id);
  assert.ok(g.ai.wait>0);
  const responders=()=>b.tanks.slice(3,5).filter(t=>{ b.decide(t); return t.ai.role==='intercept' });
  assert.equal(responders().length,1);
  p.ghost=8; p.x=22; p.y=2; g.ai.wait=0;
  b.decide(g);
  assert.equal(g.ai.lock,-1);
  assert.equal(g.ai.role,'intercept');
  assert.equal(home.lastSeen.x,9);
  assert.equal(b.shots.length,0);
  b.elapsed+=73; b.decide(g);
  assert.equal(g.ai.role,'patrol');
  p.ghost=0;b.hurt(g,3,p);
  assert.equal(responders().length,1);
});

test('a wall hit raises a temporary alarm and a destroyed wall shifts the patrol to the centre',()=>{
  const b=create(),p=b.hero,g=b.tanks[5],home=b.bases[1];
  Object.assign(p,{x:8.5,y:1.5});
  b.contact({x:11.1,y:1.5,dx:1,dy:0,t:p,kind:''});
  assert.ok(home.alarm.until>b.elapsed);
  p.ghost=8;p.x=21;
  b.decide(g);assert.equal(g.ai.role,'intercept');
  assert.equal(home.alarm.x,8.5);
  assert.equal(g.ai.lock,-1);
  b.elapsed=181;b.unlock(p);
  const order=b.defense(g,[],b.enemy);
  assert.ok(Math.abs(order.goal.x-home.x)<=2);
  assert.equal(order.urgent,undefined);
});

test('steering slides along walls and clears a grazing corner without crossing solid terrain',()=>{
  const b=create(),p=b.hero;b.tanks=[p];b.map.fill('.');
  const start=9-R-.001;
  for(let j=5;j<=20;j++)b.map[j*W+9]='s';
  Object.assign(p,{x:start,y:17});
  for(let i=0;i<30;i++){
    const x=p.x,y=p.y;
    b.step({x:.8,y:-.6});
    assert.ok(Math.hypot(x-p.x,y-p.y)<=TUNE.drive*DT+1e-8);
    assert.ok(b.clear(p.x,p.y));
  }
  assert.ok(17-p.y>2.1);
  const y=p.y;
  for(let i=0;i<30;i++)b.step({x:1,y:0});
  assert.equal(p.y,y);
  assert.ok(p.x<=9-R);
  Object.assign(p,{x:8.76,y:21.65});
  for(let i=0;i<50;i++){
    b.step({x:.025,y:-.999});
    assert.ok(b.clear(p.x,p.y));
  }
  assert.ok(p.y<19.5);
  assert.ok(p.x>7.9&&p.x<9);
});

// Never engage defenders. Use identical seeds and steering on every run.
// A head-on dash should be less reliable against quicker reinforcements.
function rush(mode,seed){
  const b=create(mode,seed),p=b.hero,base=b.bases[1];
  // Start with AP so a raider can actually breach the new steel walls.
  b.collect(p,{type:'ap'});
  const lane=base.x-5;
  let defended=false;
  for(let i=0;i<18*60&&!b.result&&p.hp;i++){
    const x=p.x<lane-.04?1:p.x>lane+.04?-1:0;
    if(p.y<=base.y+.24&&p.x<base.x-3)b.step({shoot:true,aim:0,assist:false});
    else b.step({x,y:-1,shoot:p.vy>-.25&&i>0,assist:false,aim:-Math.PI/2});
    if(p.y<10&&b.tanks.some(t=>t.team&&t.hp&&Math.hypot(t.x-base.x,t.y-base.y)<8))defended=true;
  }
  return {defended,won:b.result?.win===0&&b.bases[1].hp===0};
}

test('first-map armor-piercing left-flank raid across 48 seeds per setting',()=>{
  const stats=modes.map(mode=>{
    const runs=Array.from({length:48},(_,i)=>rush(mode,444+107*i));
    const wins=runs.filter(r=>r.won).length,guards=runs.filter(r=>r.defended).length;
    console.log(mode,'base raids won',wins,'/ 48, defenders present',guards);
    assert.ok(guards>=40);
    return wins;
  });
  assert.ok(stats[0]>stats[1]&&stats[1]>stats[2]);
  assert.ok(stats[1]<32&&stats[2]<16);
});
