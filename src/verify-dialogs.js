// Run the actual menu callbacks without a display or rendering loop.
// Browser checks cover hit testing, viewport insets and native touch events.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');
const app = ['battle.js', 'app.js'].map(name => readFileSync(join(__dirname, name), 'utf8')).join('\n');

function menu() {
  const noop = () => {};
  const elements = new Map();
  function element() {
    return {
      style: {}, dataset: {}, children: [], classList: { toggle: noop, remove: noop, add: noop },
      setAttribute(k, v) { this[k] = String(v) },
      appendChild(child) { this.children.push(child) },
      replaceChildren(...children) { this.children = children },
      listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn },
      contains(node) { return this === node }, prepend: noop, removeAttribute: noop
    };
  }
  function get(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const context = {
    innerWidth: 667, innerHeight: 320, vw: 667, vh: 320, events: {},
    document: { body: element(), createElement: element, getElementById: get,
      querySelectorAll: () => [], addEventListener: noop },
    view: element(), field: null, matchMedia: () => ({ matches: true }),
    addEventListener: (name, fn) => { context.events[name] = fn },
    requestAnimationFrame: () => 1, cancelAnimationFrame: noop, performance,
    initArt: noop, size: noop, tankSprite: noop, mapArt: noop, onEvent: noop
  };
  context.window = context;
  runInNewContext(app, context);
  const click = id => get(id).onclick({ target: get(id) });
  const action = name => get('actions').children.find(b => b.textContent.startsWith(name)).onclick();
  function closed() {
    assert.equal(get('overlay').hidden, true, 'Still showing ' + get('heading').textContent);
    assert.equal(get('lobby').inert, false);
    assert.equal(get('arena').inert, false);
  }
  return { get, click, action, closed, context };
}

test('difficulty follows each mode through selections and rematches', () => {
  const { click, get, action, context } = menu();
  const current = () => runInNewContext('match.difficulty', context);
  const bar = id => get(id).children;
  assert.equal(bar('trainingDifficulty')[1]['aria-pressed'], 'true');
  bar('trainingDifficulty')[2].onclick();
  click('choose');
  assert.equal(bar('matchDifficulty')[2]['aria-pressed'], 'true');
  bar('matchDifficulty')[0].onclick();
  click('back');
  assert.equal(bar('trainingDifficulty')[0]['aria-pressed'], 'true');
  click('garage');
  assert.equal(bar('matchDifficulty')[1]['aria-pressed'], 'true');
  bar('matchDifficulty')[2].onclick();
  action('扩展出击'); assert.equal(current(), 'hard');
  click('pause'); action('返回营地'); click('start');
  assert.equal(current(), 'easy');
  runInNewContext('match.finish(1,"test"); end()', context);
  action('再来'); assert.equal(current(), 'easy');
});

test('the mobile pad stays fixed, reverses across its centre and releases independently of fire', () => {
  const { click, get, context } = menu();
  const read = expr => runInNewContext(expr, context);
  let measures = 0;
  get('stick').clientWidth=112;get('knob').offsetWidth=72;
  get('stick').getBoundingClientRect = () => {
    measures++;
    return { left: 10, top: 170, width: 120, height: 120 };
  };
  const touch = (id,x,y=230) => ({
    pointerId:id, pointerType:'touch', clientX:x, clientY:y, currentTarget:context.view, preventDefault() {}
  });
  click('start'); read('count=0');
  const down = context.view.listeners.pointerdown;
  const move = x => context.events.pointermove(touch(1,x));
  down(touch(1,238));move(70);
  assert.equal(read('joy.id'),null,'a swipe starting outside the pad is ignored');
  down(touch(1,70)); move(71);
  assert.equal(read('joy.dx'), 0);
  move(82); const standard = read('joy.dx');
  assert.ok(standard > .25 && standard < .32);
  move(100);assert.ok(read('joy.dx')>.75&&read('joy.dx')<1);
  move(220); assert.equal(read('joy.dx'), 1);
  assert.equal(get('knob').style.transform,'translate3d(32px,0px,0)','left edge leaves room for the thumb');
  context.events.pointermove(touch(1,185,233));
  assert.equal(read('joy.dy'),0);
  context.events.pointermove(touch(1,185,242));
  assert.ok(read('joy.dy>.09 && joy.dx>.98'),'a six-degree adjustment should steer');
  context.events.pointermove(touch(1,120,180));
  assert.ok(Math.abs(read('joy.dy + joy.dx'))<.0001);
  assert.ok(Math.abs(read('Math.hypot(joy.dx,joy.dy)')-1)<.0001);
  move(181); assert.equal(read('joy.dx'),1);
  assert.equal(get('stick').style.transform,undefined);
  move(70);assert.equal(read('joy.dx'),0);
  move(55);assert.ok(read('joy.dx')<-.35);
  assert.equal(measures, 2, 'no repeated layout reads during a drag');
  down(touch(2,560));
  read('updateInput()');
  assert.ok(read('input.x < 0 && input.shoot'));
  context.events.pointerup(touch(2,560));
  assert.ok(read('joy.dx < 0'));
  context.events.lostpointercapture(touch(1,55));
  assert.equal(get('knob').style.transform,'');
  assert.equal(read('joy.dx'), 0);
  click('pause'); get('sensitivity').children[2].onclick();
  click('back'); down(touch(1,70)); move(82);
  assert.ok(read('joy.dx')>standard);
  context.events.pointercancel(touch(1,82));
  assert.equal(read('joy.id'), null);
});

test('two touch shots preserve their own directions as the thumb turns again before a frame',()=>{
  const {context,get,click}=menu();
  context.rememberPoses=()=>{};
  const read=expr=>runInNewContext(expr,context);
  click('start');
  read('count=0;match.tanks=[match.hero];match.map.fill(".");match.hero.y=18');
  const point=(id,x,y,target)=>({pointerType:'touch',pointerId:id,clientX:x,clientY:y,
    currentTarget:target,preventDefault(){}});
  get('stick').getBoundingClientRect=()=>({left:10,top:170,width:120,height:120});
  get('knob').offsetWidth=60;
  context.view.listeners.pointerdown(point(1,70,180,context.view));
  const tap=id=>{
    const e=point(id,580,250,get('fire'));
    get('fire').listeners.pointerdown(e);context.events.pointerup(e);
  };
  tap(2);
  context.events.pointermove(point(1,140,230));
  tap(3);
  context.events.pointermove(point(1,0,230));
  read('for(let i=0;i<9;i++)simulation()');
  assert.equal(read('match.shots[0].dir'),-Math.PI/2);
  assert.equal(read('match.shots[1].dir'),0);
  assert.equal(read('match.hero.angle'),Math.PI);
  assert.equal(read('match.hero.fireDir'),0);
  assert.ok(Math.abs(read('match.hero.x')-6.37)<1e-7);
  assert.equal(read('match.hero.y'),18);
});

test('training ignores an old held-fire preference on touch and keyboard, while taps still work',()=>{
  const {context,click,get}=menu();
  context.rememberPoses=()=>{};
  const read=expr=>runInNewContext(expr,context);
  read('cfg.auto=true');click('start');
  read('count=0;match.tanks=[match.hero];match.map.fill(".");match.hero.y=18');
  const e={pointerType:'touch',pointerId:2,currentTarget:get('fire'),preventDefault(){}};
  const run=()=>read('for(let i=0;i<20;i++)simulation()');
  get('fire').listeners.pointerdown(e);run();
  assert.equal(read('match.hero.ammo'),3);
  context.events.pointerup(e);
  context.events.keydown({code:'KeyJ',preventDefault(){}});
  context.events.keydown({code:'KeyJ',repeat:true,preventDefault(){}});
  run();assert.equal(read('match.hero.ammo'),2);
  context.events.keyup({code:'KeyJ'});
  click('pause');
  assert.doesNotMatch(get('content').innerHTML,/data-setting="auto"/);
  assert.equal(read('cfg.auto'),true);
});

test('extended held fire follows the next turn and a quick mouse click keeps its exact bearing',()=>{
  const {context,click}=menu();
  context.rememberPoses=()=>{};context.scale=20;context.cam={x:7,y:18};
  const read=expr=>runInNewContext(expr,context);
  read('start(0,"extended");count=0;cfg.auto=true;match.tanks=[match.hero];match.map.fill(".");match.hero.y=18');
  click('pause');assert.match(context.document.getElementById('content').innerHTML,/data-setting="auto"/);click('back');
  const key=(code)=>context.events.keydown({code,preventDefault(){}});
  key('KeyW');key('KeyJ');read('simulation()');
  context.events.keyup({code:'KeyW'});key('KeyD');
  read('for(let i=0;i<8;i++)simulation()');
  assert.equal(read('match.shots[0].dir'),-Math.PI/2);
  assert.equal(read('match.shots[1].dir'),0);
  context.events.keyup({code:'KeyJ'});
  const e={pointerType:'mouse',pointerId:1,button:0,buttons:1,currentTarget:context.view,
    clientX:333.5,clientY:290,preventDefault(){}};
  const target=read('mouseDir({x:333.5,y:290})');
  context.view.listeners.pointerdown(e);context.events.pointerup(e);
  read('for(let i=0;i<10;i++)simulation()');
  assert.equal(read('match.shots[2].dir'),target);
  assert.equal(read('match.hero.angle'),0);
});

test('two touch taps in one animation frame survive cooldown without becoming held fire',()=>{
  const {context,get,click}=menu();
  context.rememberPoses=()=>{};
  const read=expr=>runInNewContext(expr,context);
  click('start');
  read('count=0;match.tanks=[match.hero];match.map.fill(".")');
  const tap=id=>{
    const e={pointerType:'touch',pointerId:id,currentTarget:get('fire'),preventDefault(){}};
    get('fire').listeners.pointerdown(e);context.events.pointerup(e);
  };
  tap(2);tap(3);
  read('for(let i=0;i<8;i++)simulation()');
  assert.equal(read('match.hero.ammo'),3);
  read('simulation()');
  assert.equal(read('match.hero.ammo'),2);
  read('for(let i=0;i<30;i++)simulation()');
  assert.equal(read('match.hero.ammo'),2);
  tap(4);tap(5);read('simulation()');click('pause');click('back');
  read('for(let i=0;i<10;i++)simulation()');
  assert.equal(read('match.hero.ammo'),1);
});

for (const target of ['back', 'overlay']) {
  test(target + ' fully dismisses extended level selection', () => {
    const { click, action, closed } = menu();
    click('garage'); action('选关'); click(target); closed();
  });
  test(target + ' dismisses the manual opened from pause and resumes once', () => {
    const { click, action, closed, get } = menu();
    click('start'); click('pause'); action('作战手册'); click(target); closed();
    assert.equal(get('arena').hidden, false);
    click('pause'); assert.equal(get('heading').textContent, '战斗暂停');
    action('作战手册'); action('返回暂停菜单');
    assert.equal(get('heading').textContent, '战斗暂停');
    assert.equal(get('arena').inert, true);
    action('继续战斗'); closed();
  });
}

test('explicit back button still goes to vehicle selection', () => {
  const { click, action, get } = menu();
  click('garage'); action('选关'); action('返回选车');
  assert.equal(get('overlay').hidden, false);
  assert.match(get('heading').textContent, /选车升级/);
});

test('touch release closes once and ignores drags into another element', () => {
  const { click, get, context, closed } = menu();
  click('garage');
  const layer = get('overlay'), control = get('back');
  let prevented = 0;
  const event = {
    target: control, touches: [], changedTouches: [{ clientX: 20, clientY: 20 }],
    cancelable: true, preventDefault() { prevented++ }
  };
  context.document.elementFromPoint = () => get('content');
  layer.listeners.touchend(event);
  assert.equal(layer.hidden, false);
  assert.equal(prevented, 0);
  context.document.elementFromPoint = () => control;
  layer.listeners.touchend(event);
  layer.listeners.touchend(event);
  assert.equal(prevented, 1);
  closed();
});

test('the results screen can be dismissed without playing another match', () => {
  const { click, closed, get, context } = menu();
  click('start');
  runInNewContext('match.finish(0,"test"); end()', context);
  assert.equal(get('heading').textContent, '战斗胜利');
  assert.notEqual(get('back').hidden, true);
  click('back'); closed();
  assert.equal(get('lobby').hidden, false);
  assert.equal(get('arena').hidden, true);
});

test('an embedded browser owning window.close cannot intercept dismissals', () => {
  const { click, closed, context } = menu();
  context.close = () => {};
  for (const name of ['record', 'choose', 'garage', 'guide']) {
    click(name); click('back'); closed();
  }
});

test('room HUD uses the server clock across skipped frames and late joins, never the extended auto switch', () => {
  const {context,get}=menu();
  const {Room}=require('./room');
  const r=new Room(),peer={send(){}};
  r.join(peer,{name:'蓝鲸'});r.start();r.started=Date.now()-91000;
  const g=r.game;
  g.elapsed=5399;g.left=31;
  const notices=[],commands=[];
  Object.assign(context,{location:{hash:''},cream:'#fff',rememberPoses(){},
    announce:msg=>notices.push(msg),before:r.snapshot(),commands});
  for(let i=0;i<5;i++)g.step();
  context.after=r.snapshot();
  const read=s=>runInNewContext(s,context);
  read(readFileSync(join(__dirname,'online.js'),'utf8'));
  read(`
    cfg.auto=true;roomPlay=new Friends();roomPlay.seat=0;
    roomPlay.state={level:0,difficulty:'normal',round:1};
    roomPlay.send=msg=>{commands.push(msg);return true};
    roomPlay.begin();roomPlay.apply(before);
  `);
  assert.equal(read('match.capacity'),4);
  read('roomPlay.apply(after);roomPlay.apply(before);roomPlay.apply(after)');
  assert.equal(read('match.capacity'),6);
  assert.match(get('live').textContent,/炮弹 6 \/ 6/);
  assert.equal(notices.filter(s=>s.includes('六发')).length,1);
  read('roomPlay.begin();roomPlay.apply(after)');
  assert.equal(notices.filter(s=>s.includes('六发')).length,1);
  assert.equal(read('match.hero.ammo'),6);
  const e={pointerType:'touch',pointerId:2,currentTarget:get('fire'),preventDefault(){}};
  get('fire').listeners.pointerdown(e);
  read('for(let i=0;i<30;i++)roomPlay.advance()');
  assert.equal(commands.filter(m=>m.fire).length,1);
  assert.ok(commands.every(m=>!m.repeat));
});

test('late online frames do not pull a stopped tank back before its inputs are acknowledged', () => {
  const { context } = menu();
  const { Room } = require('./room');
  const r = new Room(), peer = {send() {}};
  r.join(peer, {name: '蓝鲸'});
  r.start(); r.started = Date.now();
  Object.assign(context, {
    location: {hash: ''}, performance: {now: () => 100}, cream: '#fff', rememberPoses() {}, announce() {},
    firstFrame: r.snapshot(), commands: []
  });
  const read = expression => runInNewContext(expression, context);
  read(readFileSync(join(__dirname, 'online.js'), 'utf8'));
  read(`
    roomPlay=new Friends();
    roomPlay.state={level:0,difficulty:'normal',round:1};roomPlay.seat=0;
    roomPlay.send=msg=>{commands.push(msg);return true};
    roomPlay.begin();roomPlay.apply({...firstFrame,count:2.7});
    for(let i=0;i<6;i++)roomPlay.advance();
  `);
  assert.ok(Math.abs(read('count')-2.6)<.0001);
  assert.equal(context.commands.length,0);
  read(`
    roomPlay.apply({...firstFrame,count:2.68});
    if(count>2.61)throw Error('camera rewound');
    roomPlay.apply(firstFrame);held.add("KeyW");
    for(let i=0;i<18;i++)roomPlay.advance();
    held.clear();roomPlay.advance();
  `);
  const y = read('match.hero.y');
  assert.ok(Math.abs(y-(r.game.bases[0].y-4.2*18/60))<.0001);
  read('roomPlay.apply(firstFrame);roomPlay.advance()');
  assert.ok(Math.abs(read('match.hero.y') - y) < .001);
  r.command(peer,context.commands[0]);
  r.tick(r.started+150);
  context.secondFrame=r.snapshot();
  // A late snapshot with a slightly different drive time must not rock the camera.
  context.secondFrame.tanks[0][1]-=.09;
  read('roomPlay.apply(secondFrame);roomPlay.advance()');
  assert.equal(read('roomPlay.moves.length'),9);
  assert.ok(Math.abs(read('match.hero.y') - y) < .001);
  r.tick(r.started+300);
  r.command(peer,context.commands.at(-1));
  r.tick(r.started+350);
  context.finalFrame=r.snapshot();
  read('roomPlay.apply(finalFrame);roomPlay.advance()');
  assert.equal(read('roomPlay.moves.length'),0);
  assert.ok(Math.abs(read('match.hero.y') - r.game.tanks[0].y) < .001);
});

test('stalled handshakes retry twice, while cancel and server denials stop immediately', () => {
  const { context, click, get } = menu();
  const sockets=[],timers=new Map();
  let next=0;
  const cancel=id=>timers.delete(id);
  Object.assign(context,{
    location:{hash:'',host:'game.test',protocol:'https:'},
    setTimeout(fn,ms){timers.set(++next,{fn,ms});return next},
    clearTimeout:cancel,clearInterval:cancel,
    WebSocket:class {
      static OPEN=1;
      constructor(){sockets.push(this);this.readyState=0}
      close(){this.closed=true}
    }
  });
  const fire=ms=>{
    const [id,timer]=[...timers].find(([,t])=>t.ms===ms);
    timers.delete(id);timer.fn();
  };
  const read=expr=>runInNewContext(expr,context);
  read(readFileSync(join(__dirname,'online.js'),'utf8'));
  read('roomPlay=new Friends();roomPlay.connect()');
  fire(6500);assert.ok(sockets[0].closed);
  fire(450);assert.equal(sockets.length,2);
  sockets[1].onclose();fire(900);
  sockets[2].onclose();
  assert.equal(sockets.length,3);
  assert.equal(timers.size,0);
  assert.match(get('nameHint').textContent,/连接中断/);
  read('roomPlay.tries=0;roomPlay.connect()');
  sockets[3].onclose();click('back');
  assert.equal(timers.size,0);
  assert.equal(read('roomPlay'),null);
  read('roomPlay=new Friends();roomPlay.connect()');
  sockets[4].onmessage({data:JSON.stringify({type:'denied',reason:'房间已满'})});
  assert.equal(timers.size,0);
  assert.equal(get('nameHint').textContent,'房间已满');
});
