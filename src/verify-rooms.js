const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {WebSocket}=require('ws');
const {Room,cleanName,validId}=require('./room');
const {attach}=require('./hub');
const {MAP_VERSION,W,Battle}=require('./battle');

function player(room,name,pass){
  const p={received:[],send(data){this.received.push(data)}};
  room.join(p,{name,pass});return p;
}
test('private invitations, balanced 3v3, host authority, capacity and names',()=>{
  const r=new Room(),a=player(r,'蓝车'),b=player(r,'红车');
  assert.ok(validId(r.id));
  assert.equal(cleanName(' <a>\u0000 '),'a');
  assert.equal(player(r,'蓝车').received[0].type,'denied');
  assert.ok(!JSON.stringify(r.lobby()).includes(a.member.pass));
  r.command(b,{type:'start',round:0});assert.equal(r.game,null);
  r.command(b,{type:'settings',level:4});assert.equal(r.level,0);
  r.command(a,{type:'settings',level:2,difficulty:'hard'});assert.equal(r.level,2);
  r.command(b,{type:'team',team:0});assert.equal(b.member.seat,1);
  for(let i=0;i<4;i++)player(r,'车'+i);
  assert.equal(player(r,'老七').received[0].type,'denied');
  assert.equal(new Set(r.members.map(m=>m.seat)).size,6);
  r.command(a,{type:'team',team:1});assert.equal(a.member.seat,0);
  r.command(a,{type:'start',round:0});
  assert.equal(r.game.tanks.filter(t=>t.player).length,6);
  assert.equal(r.game.difficulty,'hard');
  assert.equal(r.game.left,120);
});
test('server runs both sides, AI takes empty and disconnected seats, clients never dictate HP',()=>{
  const r=new Room(),a=player(r,'小蓝'),b=player(r,'小红'),key=b.member.pass;
  r.command(a,{type:'start',round:0});
  const g=r.game;
  assert.equal(g.tanks.filter(t=>!t.player).length,4);
  assert.equal(player(r,'迟到').received[0].type,'denied');
  r.started=Date.now();
  for(const p of [a,b]){
    r.command(p,{type:'input',round:1,x:.4,y:p===a?-1:1,fire:true,hp:999,team:1});
  }
  r.tick(r.started+180);
  assert.ok(g.tanks[0].y<g.bases[0].y-.1&&g.tanks[3].y>g.bases[1].y+.1);
  assert.deepEqual(g.tanks.map(t=>t.hp),[6,3,3,6,3,3]);
  assert.equal(g.tanks[3].ammo,3);
  assert.ok(g.tanks[4].walk>0);
  r.detach(b);assert.equal(g.tanks[3].player,false);
  const back=player(r,'小红',key);
  assert.equal(back.member.seat,3);assert.equal(g.tanks[3].player,true);
  assert.ok(back.received.some(m=>m.type==='frame'));
  r.detach(a,true);assert.equal(r.host,back.member);
  g.bases[0].hp=1;g.hurt(g.bases[0],1,g.tanks[3]);r.tick();
  assert.equal(r.summary.win,1);assert.equal(r.game,null);
  r.command(back,{type:'start',round:1});assert.equal(r.round,2);
  assert.ok(!r.game.tanks[0].player&&r.game.tanks[3].player);
});
test('batched taps, stop, and cancel keep the same speed and cadence for both teams',()=>{
  const r=new Room(),blue=player(r,'小蓝'),red=player(r,'小红');
  r.start();r.started=Date.now();
  const send=(p,body)=>r.command(p,{type:'input',round:1,...body});
  const tanks=[r.game.tanks[0],r.game.tanks[3]];
  for(const p of [blue,red])for(let i=0;i<2;i++)send(p,{fire:true,y:p===blue?-1:1});
  r.tick(r.started+134); // eight 60 Hz ticks
  assert.deepEqual(tanks.map(t=>t.ammo),[3,3]);
  r.tick(r.started+151);
  assert.deepEqual(tanks.map(t=>t.ammo),[2,2]);
  for(const t of tanks)assert.ok(Math.abs(t.walk-4.2*9/60)<1e-6);
  for(const p of [blue,red]){send(p,{fire:true});send(p,{cancel:true})}
  r.tick(r.started+340);
  for(const t of tanks){
    assert.ok(Math.abs(t.walk-4.2*9/60)<1e-6);
    assert.equal(t.ammo,2);
  }
});
test('room shots keep per-press heading and assist through batched turns, with identical flight for both viewers',()=>{
  const r=new Room(),a=player(r,'蓝'),b=player(r,'红');
  r.start();r.started=Date.now();
  const g=r.game,p=g.hero,enemy=g.tanks[3];
  g.map.fill('.');p.x=8;p.y=15;enemy.x=14;enemy.y=16;
  const input=msg=>r.command(a,{type:'input',round:1,...msg});
  input({fire:true,x:1,shotAngle:0,assist:true});
  input({fire:true,x:1,shotAngle:0,assist:false});
  input({y:-1,assist:true});
  r.tick(r.started+17);
  const first=g.shots[0];
  assert.equal(first.dir,Math.atan2(1,6));assert.equal(p.angle,-Math.PI/2);
  const frame=peer=>peer.received.filter(m=>m.type==='frame').at(-1);
  const f=frame(a);
  assert.deepEqual(f.shots,frame(b).shots);
  assert.deepEqual(f.events.find(([k])=>k==='shot'),['shot',0,f.shots[0][2]]);
  assert.ok(Math.abs(f.shots[0][5]-first.life)<.001);
  r.tick(r.started+151);
  assert.equal(g.shots.length,2);assert.equal(g.shots[1].dir,0);
  assert.equal(p.angle,-Math.PI/2);assert.equal(p.fireDir,0);
  assert.equal(first.dir,Math.atan2(1,6));
  assert.ok(Math.abs(p.y-(15-4.2*9/60))<1e-8);
  assert.deepEqual(frame(a).shots,frame(b).shots);
});

test('the room changes slots at exactly 30 seconds, preserving reload, cover and both teams',()=>{
  const r=new Room(),a=player(r,'蓝'),b=player(r,'红');
  r.start();r.started=Date.now();
  const g=r.game,blue=g.tanks[0],red=g.tanks[3],terrain=g.map.slice();
  for(const t of g.tanks)t.ai.tick=99;
  g.elapsed=5372;g.left=31;
  blue.ammo=1;blue.gun='ap';
  // Keep all players under manual control and let the empty seats use their
  // normal bot reload multipliers.
  r.controls[0]={};r.controls[3]={};
  const step=n=>{for(let i=0;i<n;i++)g.step({controls:r.controls})};
  step(27);
  assert.equal(g.elapsed,5399);assert.equal(g.left,31);assert.equal(g.capacity,4);
  assert.ok(Math.abs(blue.reload-.5)<1e-8);
  step(1);
  assert.equal(g.left,30);assert.equal(g.capacity,6);
  assert.equal(blue.ammo,3);assert.equal(blue.gun,'ap');assert.equal(red.ammo,6);
  assert.ok(g.tanks.filter(t=>!t.player).every(t=>t.ammo===6));
  assert.ok(Math.abs(blue.reload-.5-1/30)<1e-8);
  red.ammo=4;
  step(13);assert.equal(blue.ammo,3);
  step(1);assert.equal(blue.ammo,4);
  step(15);assert.equal(red.ammo,4);
  step(1);assert.equal(red.ammo,5);
  step(30);assert.equal(red.ammo,6);assert.equal(red.reload,0);
  step(90);
  assert.ok(g.tanks.every(t=>t.ammo===6&&t.reload===0));
  assert.deepEqual(g.map,terrain);assert.equal(g.open,false);
  for(const t of [blue,red,g.tanks[2]])for(const type of ['ap','spread','repair']){
    t.ammo=0;t.reload=.4;g.collect(t,{type});
    assert.equal(t.ammo,6);assert.equal(t.reload,0);
  }
  const key=b.member.pass;
  r.detach(b);step(1);
  assert.equal(red.ammo,6);assert.equal(red.player,false);
  const back=player(r,'红',key),snapshot=back.received.at(-1);
  assert.equal(snapshot.tanks[3][8],6);assert.equal(snapshot.elapsed,g.elapsed);
  g.hurt(blue,100,red);step(300);
  assert.equal(blue.hp,6);assert.equal(blue.ammo,6);
  g.finish(0,'测试');r.tick();
  assert.ok(a.member);r.start();assert.equal(r.game.capacity,4);
  assert.ok(r.game.tanks.every(t=>t.ammo===4));
});

test('one press fires once in a room, even with repeat packets and boosted reload',()=>{
  for(const elapsed of [30,5500]){
    const r=new Room(),a=player(r,'蓝');r.start();
    r.started=Date.now()-elapsed*1000/60;
    const g=r.game,p=g.hero;
    g.elapsed=elapsed;g.left=Math.ceil(120-elapsed/60);p.ammo=g.capacity;
    const fire=msg=>r.command(a,{type:'input',round:1,repeat:true,...msg});
    fire({fire:true});
    for(let i=1;i<=4;i++){r.tick(r.started+(elapsed+5*i)*1000/60+.1);fire({})}
    assert.equal(p.ammo,g.capacity-1);
    fire({fire:true});r.tick(r.started+(elapsed+21)*1000/60+.1);
    assert.equal(p.ammo,g.capacity-2);
  }
});

test('replacing a connection cannot vacate a reclaimed seat, and abandoned seats expire',()=>{
  const r=new Room(),a=player(r,'灰鲸'),b=player(r,'白鸥');
  const key=a.member.pass,back=player(r,'灰鲸',key);
  assert.equal(a.received.at(-1).type,'denied');
  r.detach(a);
  assert.equal(r.host.peer,back);
  assert.equal(r.members.length,2);
  r.detach(b);
  r.tick(Date.now()+16000);
  assert.equal(r.members.length,1);
  r.start();
  assert.equal(r.game.tanks.filter(t=>t.player).length,1);
  assert.ok(!JSON.stringify(r.snapshot()).includes(key));
});
test('all six room maps use the solo dimensions, spawns, terrain and destruction indices',()=>{
  for(let level=0;level<6;level++){
    const r=new Room(),a=player(r,'小蓝');
    r.command(a,{type:'settings',level});
    r.command(a,{type:'start',round:0});
    const local=new Battle(level,1),g=r.game;
    assert.equal(r.lobby().mapVersion,MAP_VERSION);
    assert.equal(g.map.length,W*local.height);
    assert.deepEqual(g.map,local.map);
    assert.deepEqual(g.bases,local.bases);
    assert.deepEqual(g.tanks.map(t=>[t.x,t.y]),local.tanks.map(t=>[t.x,t.y]));
    g.unlock(g.hero);
    const f=r.snapshot();
    assert.equal(f.holes.length,40);
    for(const i of f.holes)local.map[i]='.';
    assert.deepEqual(g.map,local.map);
  }
});
test('both crews see the same steel stops and brick breaches before any shovel is collected',()=>{
  for(let level=0;level<6;level++){
    const r=new Room(),blue=player(r,'蓝'),red=player(r,'红');
    r.command(blue,{type:'settings',level});
    r.command(blue,{type:'start',round:0});
    const g=r.game;
    // Tick a 1.2 second window ending now so simulated input never expires early.
    r.started=Date.now()-1200;
    for(const t of g.tanks)t.ai.tick=99;
    // Attack the opposing bases at the same time, away from the parked bots.
    Object.assign(g.tanks[0],{x:8.5,y:1});
    Object.assign(g.tanks[3],{x:W-8.5,y:g.height-1});
    for(let i=0;i<3;i++){
      for(const p of [blue,red])r.command(p,{type:'input',round:1,fire:true,shotAngle:p===blue?0:Math.PI,assist:false});
      for(let k=1;k<=4;k++)r.tick(r.started+(i*4+k)*100);
      const a=blue.received.at(-1),b=red.received.at(-1);
      assert.equal(a.type,'frame');
      assert.deepEqual(a.holes,b.holes);
      assert.deepEqual(a.bases,b.bases);
      assert.equal(!!a.open,false);
      assert.equal(a.holes.length,level===0?0:Math.min(i+1,2)*4,'level '+(level+1));
      assert.ok(a.holes.every(j=>r.initial[j]==='f'));
      const hp=level>0&&i===2?3:4;
      assert.deepEqual(a.bases.map(v=>v[0]),[hp,hp]);
    }
  }
});
test('one server clock plays a whole round and returns all clients to the same result',()=>{
  const r=new Room(),a=player(r,'甲'),b=player(r,'乙');r.start();
  for(let time=0;time<=120200&&r.game;time+=150)r.tick(r.started+time);
  assert.ok(r.summary.seconds<=120);
  assert.deepEqual(a.received.at(-1).summary,b.received.at(-1).summary);
  assert.equal(r.game,null);
});
test('separate function instances exchange invitations, controls and results through a shared mailbox',{timeout:13500},async t=>{
  const data=new Map(),cache={get:async k=>structuredClone(data.get(k)),set:async(k,v)=>data.set(k,structuredClone(v))};
  const hosts=[],peers=[];
  t.after(()=>{for(const p of peers)p.close();for(const h of hosts){h.rooms.clear();h.wss.close();h.server.close()}});
  async function open(){
    const server=http.createServer(),hub=attach(server,cache);hosts.push({...hub,server});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const s=new WebSocket('ws://127.0.0.1:'+server.address().port+'/api/room');
    peers.push(s);s.messages=[];
    s.on('message',data=>s.messages.push(JSON.parse(data)));
    await new Promise(resolve=>s.once('open',resolve));
    s.post=msg=>s.send(JSON.stringify({mapVersion:MAP_VERSION,...msg}));
    s.until=async fn=>{
      for(let i=0;i<240;i++){
        const m=s.messages.find(fn);if(m)return m;
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      assert.fail('missing message, got '+s.messages.slice(-3).map(m=>m.type));
    };
    return s;
  }
  const a=await open(),b=await open(),stale=await open();
  stale.post({type:'create',name:'旧版',mapVersion:MAP_VERSION-1});
  assert.match((await stale.until(m=>m.type==='denied')).reason,/刷新/);
  a.post({type:'create',name:'一'});
  const token=(await a.until(m=>m.type==='welcome')).room;
  b.post({type:'join',room:token,name:'二'});
  const seat=(await b.until(m=>m.type==='welcome')).seat;
  assert.equal(seat,3);
  const r=hosts[0].rooms.get(token);
  const extra=[player(r,'三'),player(r,'四'),player(r,'五')];
  b.post({type:'team',team:0});
  await b.until(m=>m.type==='notice'&&m.reason.includes('满'));
  for(const p of extra)r.detach(p,true);
  a.post({type:'start',round:0});
  await b.until(m=>m.type==='frame');
  r.started=Date.now();
  b.post({type:'input',y:1,round:1,fire:true});
  await a.until(m=>m.type==='frame'&&m.tanks[3][8]===3);
  await b.until(m=>m.type==='frame'&&m.tanks[3][1]>r.game.bases[1].y+.1);
  r.game.finish(0,'测试');
  await b.until(m=>m.type==='lobby'&&m.summary?.win===0);
});
