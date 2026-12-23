const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s));
const KEY='archipelago.raid.2',PREVIOUS='archipelago.raid.1';
let saved={};
try{saved=JSON.parse(localStorage.getItem(KEY)||localStorage.getItem(PREVIOUS)||'{}')}catch(e){}
const cfg=profile(saved);
let keep=true;
function save(){try{localStorage.setItem(KEY,JSON.stringify(cfg));keep=true}catch(e){keep=false}}
let roomPlay=null;
let phase='home',match=null,scene='',count=0,stage=cfg.classic.level,frameDelta=0,bonus=0,lastFrame=0,acc=0,pending=null;
const fieldSize=level=>W+' × '+ARENAS[level].height+' 格';
// Directions refer to the enemy base as viewed by the attacking team.
const fortLabel=(level,team=0)=>ARENAS[level].armored?'全钢护墙':team?'右侧黄砖':'左侧黄砖';
const fortHint=(level,team=0)=>fortLabel(level,team)+(ARENAS[level].armored?' · 用穿甲弹或绿铲':' · 普通弹可击碎');
const held=new Set(),input={x:0,y:0,aim:null,shoot:false,leap:false,taps:[]},joy={id:null,cx:0,cy:0,dx:0,dy:0},fingers=new Set();
let mouse=null,touch=matchMedia('(pointer:coarse)').matches||innerHeight>innerWidth;
const setTouch=v=>{touch=v;document.body.classList.toggle('touch',v)};
function show(id,on){$(id).hidden=!on}
function bind(id,action){$(id).onclick=action}
function toast(str){
  $('toast').textContent=str;show('toast',true);
  clearTimeout(pending);pending=setTimeout(()=>show('toast',false),1650);
}
let audio=null,bus,noise;
function enableAudio(){
  if(!cfg.sound)return;
  try{
    if(!audio){
      const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
      audio=new A();bus=audio.createGain();bus.gain.value=.37;bus.connect(audio.destination);
      noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
      const a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch(e){}
}
const limits={};
function sound(key){
  if(!cfg.sound||!audio||audio.state!=='running')return;
  let now=audio.currentTime;
  if(now-(limits[key]??-1)<({rock:.08,pop:.11,hit:.07,tin:.08,boom:.15}[key]||.032))return;
  limits[key]=now;
  function note(f,v,d,to=f,type='square',delay=0){
    const t=now+delay,volume=audio.createGain();
    let node;
    if(type==='noise'){
      node=audio.createBufferSource();node.buffer=noise;
      const filter=audio.createBiquadFilter();filter.type='lowpass';
      filter.frequency.setValueAtTime(f,t);filter.frequency.exponentialRampToValueAtTime(to,t+d);
      node.connect(filter);filter.connect(volume);
    }else{
      node=audio.createOscillator();node.type=type;node.frequency.setValueAtTime(f,t);node.frequency.exponentialRampToValueAtTime(to,t+d);node.connect(volume)
    }
    volume.gain.setValueAtTime(.0001,t);volume.gain.linearRampToValueAtTime(v,t+.006);volume.gain.exponentialRampToValueAtTime(.0001,t+d);
    volume.connect(bus);node.start(t);node.stop(t+d+.02);node.onended=()=>{node.disconnect();volume.disconnect()};
  }
  const riff=(ns,d=.095,v=.145)=>ns.forEach((n,i)=>note(n,v,d*2.4,n,'square',i*d));
  switch(key){
    case 'click':note(530,.1,.1,820);break;
    case 'shot':note(235,.58,.23,36,'triangle');note(2500,.41,.17,115,'noise');break;
    case 'pop':note(170,.17,.19,39,'triangle');note(1180,.15,.14,115,'noise');break;
    case 'rock':note(1600,.14,.15,250,'noise');break;
    case 'tin':note(1290,.038,.09,850);break;
    case 'hit':note(280,.13,.12,119);break;
    case 'boom':case 'land':note(2600,key==='land'?.22:.73,.49,80,'noise');note(149,.45,.5,26,'triangle');break;
    case 'ready':riff([392,493,587,784],.07);break;
    case 'hurt':note(133,.17,.25,37,'sawtooth');break;
    case 'tick':note(679,.10,.12);break;
    case 'start':riff([392,523,659]);break;
    case 'jump':note(180,.15,.36,2330,'triangle');break;
    case 'alarm':riff([466,349,466],.18,.1);break;
    case 'supply':riff([440,587,880,587],.12,.09);break;
    case 'coin':riff([830,1174],.085);break;
    case 'kill':riff([587,784,988],.065,.1);break;
    case 'win':riff([393,523,659,784,659,784,1046],.13);break;
    case 'lose':riff([392,349,294,220,196],.18);break;
  }
}
function settingIcons(){
  for(const btn of all('.audio')){
    btn.querySelector('use').setAttribute('href',cfg.sound?'#speaker':'#mute');
    btn.title=(cfg.sound?'关闭':'开启')+'音效 M';btn.setAttribute('aria-pressed',String(cfg.sound))
  }
  for(const btn of all('.full'))btn.hidden=!document.fullscreenEnabled;
}
function toggleAudio(){
  cfg.sound=!cfg.sound;enableAudio();if(bus)bus.gain.value=cfg.sound?.37:0;save();settingIcons();sound('click');
}
async function toggleFull(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen({navigationUI:'hide'})}
  catch{toast('浏览器暂不支持全屏')}
}
function reset(){
  held.clear();fingers.clear();input.taps.length=0;mouse=null;joy.id=null;joy.dx=joy.dy=0;
  $('knob').style.transform='';$('fire').classList.remove('pressed');
  Object.assign(input,{x:0,y:0,aim:null,shoot:false,leap:false});
}
function hideDialog(){
  scene='';show('overlay',false);$('arena').inert=false;$('lobby').inert=false;document.activeElement?.blur();
}
function home(){
  if(roomPlay){roomPlay.disconnect();roomPlay=null}
  $('pause').setAttribute('aria-label','暂停');$('pause').title='暂停 Esc';
  reset();hideDialog();phase='home';match=null;field=null;loopStop();
  show('arena',false);show('lobby',true);setLevel();settingIcons();difficultyBar('classic','trainingDifficulty');
}
function switcher(id,labels,current,onChange){
  const buttons=Object.entries(labels).map(([value,label])=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=label;
    b.setAttribute('aria-pressed',String(current)===value);
    b.onclick=()=>{
      for(const btn of buttons)btn.setAttribute('aria-pressed',btn===b);
      onChange(value);save();
    };
    return b;
  });
  $(id).replaceChildren(...buttons);
}
const difficultyRow='<div class="preference"><b>人机难度</b><div id="matchDifficulty" class="switcher" role="group" aria-label="人机难度"></div></div>';
function difficultyBar(mode,id='matchDifficulty'){
  const labels=Object.fromEntries(Object.entries(DIFFICULTIES).map(([key,val])=>[key,val.name]));
  switcher(id,labels,cfg[mode].difficulty,value=>{
    cfg[mode].difficulty=value;
    if(mode==='classic'&&id==='matchDifficulty')difficultyBar('classic','trainingDifficulty');
  });
}
function setLevel(){
  stage=cfg.classic.level;
  $('current').innerHTML='<b>第 '+pad(stage+1)+' 关</b>'+STAGES[stage][0];
  $('miniTank').replaceChildren(tankSprite(3,'',0));
  save()
}
function start(l=cfg.classic.level,mode='classic'){
  reset();hideDialog();enableAudio();sound('start');
  cfg[mode].level=stage=l;save();phase='game';count=3.35;bonus=0;setTouch(touch||innerHeight>innerWidth);
  show('arena',true);show('lobby',false);show('jump',false);show('toast',false);$('live').textContent='准备出击';
  match=new Battle(l,Date.now(),onEvent,{mode,difficulty:cfg[mode].difficulty,vehicle:cfg.vehicle,xp:cfg.xp[cfg.vehicle]});size();initArt();acc=0;
  loopStop();lastFrame=performance.now();requestId=requestAnimationFrame(frame)
}
function pause(){
  if(phase!=='game'||match?.result)return;
  reset();roomPlay?.neutral();phase='pause';showPause()
}
function resume(){
  if(phase!=='pause')return;
  hideDialog();phase='game';reset();lastFrame=performance.now();acc=0;enableAudio();
  if(!requestId)requestId=requestAnimationFrame(frame)
}
// Closing a modal finishes the interaction. Only explicit return actions
// and Escape step back to the parent menu.
function dismissDialog(){
  if(!scene)return;
  if(phase==='pause')resume();
  else if(scene==='roomEnd')roomPlay.lobby();
  else if(phase==='end'||roomPlay)home();
  else hideDialog();
}
function previousDialog(){
  if(scene==='levels'&&$('levels').dataset.mode==='extended')garage();
  else if(scene==='help'&&phase==='pause')showPause();
  else dismissDialog()
}
function dialog(s,title,html,options=[]){
  scene=s;show('overlay',true);$('arena').inert=true;$('lobby').inert=true;
  $('heading').textContent=title;
  $('content').dataset.scene=s;$('content').innerHTML=html;$('content').scrollTop=0;
  $('actions').replaceChildren();
  for(const [txt,f,cls] of options){
    const b=document.createElement('button');b.textContent=txt;b.className=cls||'yellow';b.onclick=()=>f();$('actions').appendChild(b)
  }
}
const grade=(stars=[])=>'<span class="grade">'+[0,1,2].map(i=>'<svg class="'+(stars[i]?'gold':'')+'"><use href="#star"/></svg>').join('')+'</span>';
const options=()=>'<div class="preference"><b>摇杆灵敏度</b><div class="switcher" role="group" aria-label="摇杆灵敏度" id="sensitivity"></div></div>'+
  '<div class="options">'+[['auto','长按连发'],['assist','辅助瞄准'],['radar','小地图'],['sound','音效']]
    .filter(([k])=>k!=='auto'||match?.extended)
    .map(([k,v])=>'<button class="setting '+(cfg[k]?'on':'')+'" aria-pressed="'+cfg[k]+'" data-setting="'+k+'">'+v+' '+(cfg[k]?'开':'关')+'</button>').join('')+'</div>';
function bindOptions(){
  switcher('sensitivity',['柔和','标准','灵敏'],cfg.sensitivity,value=>{cfg.sensitivity=Number(value)});
  for(const o of all('[data-setting]'))o.onclick=()=>{
    const k=o.dataset.setting;if(k==='sound')toggleAudio();else{cfg[k]=!cfg[k];save()}
    o.textContent=o.textContent.slice(0,-1)+(cfg[k]?'开':'关');o.setAttribute('aria-pressed',cfg[k]);o.classList.toggle('on',cfg[k])
  }
}
function chosen(id=cfg.vehicle){return loadout(id,cfg.xp[id])}
function garage(){
  function select(id){
    cfg.vehicle=id;save();
    const spec=chosen(id),{hp,lv,xp,gun,rounds,speed}=spec;
    all('#vehicles button').forEach((b,i)=>{b.setAttribute('aria-pressed',i+1===id);b.classList.toggle('sel',i+1===id)});
    const stat=(name,value)=>'<div><small>'+name+'</small><b>'+value+'</b></div>';
    const threshold=lv===1?2:6;
    const upgrade=lv===3?'已满级':('经验 '+xp+' / '+threshold+'　下一级'+(gun?'特殊弹 +2':'耐久 +1'));
    $('spec').innerHTML='<div class="stats">'+stat('耐久',hp+' 格')+stat('移速',Math.round(speed*100)+'%')+stat('出场炮弹',gun?KIT[gun][0]+' ×'+rounds:'普通弹')+'</div>'+
      '<div class="specHint">'+spec.hint+'</div>'+
      '<div class="progress"><b>Lv.'+lv+'</b><div><i style="width:'+Math.min(100,xp/threshold*100)+'%"></i></div><span>'+upgrade+'</span></div>';
    $('growth').textContent=(gun?'复活补充特殊弹，打完换回普通弹。':'每级增加一格耐久，最高十格。')+'获胜 +2 经验，其他结算 +1。';
  }
  const l=cfg.extended.level;
  dialog('garage','扩展玩法 · 选车升级',difficultyRow+'<div id="vehicles"></div><div id="spec" aria-live="polite"></div><p id="growth" class="sub c"></p>',
    [['选关 · '+STAGES[l][0],()=>levels('extended'),'blue'],['扩展出击',()=>start(l,'extended')]]);
  difficultyBar('extended');
  GARAGE.forEach((spec,i)=>{
    if(!i)return;
    const el=document.createElement('button');el.className='stage car';
    el.innerHTML='<b>'+spec.name+'</b>';
    el.prepend(tankSprite(spec.color,spec.gun,0));el.onclick=()=>select(i);
    $('vehicles').appendChild(el)
  });
  select(cfg.vehicle);
}
function levels(mode='classic'){
  const ext=mode==='extended',s=cfg[mode];
  dialog('levels',ext?'扩展玩法 · '+chosen().name:'人机训练 · 选关',difficultyRow+'<div id="levels"></div><div id="tip"></div>',
    [[ext?'返回选车':'返回营地',previousDialog,'blue'],[ext?'扩展出击':'人机训练',()=>start(s.level,mode)]]);
  difficultyBar(mode);
  $('levels').dataset.mode=mode;
  const tip=()=>{$('tip').innerHTML='<p class="c">'+fieldSize(s.level)+'　'+STAGES[s.level][1]+'</p><p class="c sub">三星目标　获胜 · 摧毁敌方基地 · '+STAGES[s.level][2]+'</p>'};
  STAGES.forEach(([name],i)=>{
    const b=document.createElement('button');
    b.className='stage'+(i===s.level?' sel':'');
    const wall='<span class="fort'+(ARENAS[i].armored?' steel':'')+'">'+fortLabel(i)+'</span>';
    b.innerHTML='<b>'+pad(i+1)+' '+name+'</b>'+wall+grade(s.record[i]?.stars);
    const preview=new Battle(i,1);b.prepend(mapArt(preview));
    b.onclick=()=>{s.level=i;if(!ext)setLevel();else save();all('.stage').forEach((q,j)=>q.classList.toggle('sel',i===j));tip()};
    $('levels').appendChild(b);
  });tip();
}
function record(mode='classic'){
  const names={classic:'人机训练',extended:'扩展玩法'};
  if(cfg.legacy)names.legacy='旧版战绩';
  const s=cfg[mode],total=[['总场次',s.games],['获胜',s.wins],['总击毁',s.total]];
  const explanation=mode==='legacy'?'旧版未区分车型，历史战绩在此保留。':keep?'战绩保存在当前浏览器':'浏览器未允许保存，战绩仅本次有效';
  dialog('record','我的战绩','<div class="archive"><div class="tabs">'+Object.entries(names).map(([id,label])=>
    '<button data-page="'+id+'" class="'+(mode===id?'yellow':'blue')+'">'+label+'</button>').join('')+'</div></div>'+
    '<div class="total">'+total.map(([k,v])=>'<b><strong>'+v+'</strong>'+k+'</b>').join('')+'</div>'+
    STAGES.map(([name],i)=>'<div class="line"><b>'+pad(i+1)+'　'+name+'</b>'+grade(s.record[i]?.stars)+'<span>最佳击毁　'+(s.record[i]?.kills??'—')+'</span></div>').join('')+
    '<p class="sub c">'+explanation+'</p>',[['返回营地',dismissDialog]]);
  for(const btn of all('[data-page]'))btn.onclick=()=>record(btn.dataset.page);
}
function help(tab=0){
  const rule=(a,b)=>'<div class="rule"><b>'+a+'</b><p>'+b+'</p></div>';
  let desc;
  if(tab===0)desc=rule('电脑','WASD 或方向键移动并转向，松开后保持朝向。也能按住鼠标右键，朝指针方向行驶。')+
    rule('开火','按 J、空格或点击开火键，每点一次消耗一发。连续点击可快速打出多发。人机训练和好友联机只支持点射。扩展玩法可在暂停菜单开启长按连发。')+
    rule('弹仓','开局四发，逐颗自动装填。好友联机剩 30 秒时弹仓增至六格，在场坦克立即补两发，后续装填加快。人机训练全程四个弹位。')+
    rule('瞄准','敌车中心进入金色扇形且前方无遮挡时，开火会自动微调角度。边走边点射，每发记住按下时的方向。炮弹出膛后直飞，鼠标点射按指针方向发射。')+
    rule('手机','按住左下角固定摇杆，轻推慢走，回到中心停车，划过中心掉头。右手可同时点按炮弹开火。可在下方或对局菜单调整灵敏度。')+
    rule('难度','开局前可选简单、普通或困难。难度越高，敌人反应越快、瞄得越准，回防也越早。')+
    rule('突击','拾取闪电道具后才会出现突击键。按 K、Shift 或点闪电发动突击。')+
    rule('模式','人机训练固定六格耐久、四发普通弹，电脑三格。选车与升级只在「扩展玩法」中生效。')+
    rule('快捷键','Esc 或 P 暂停，M 切换音效，F 切换全屏。开局按空格跳过倒数。')+options();
  if(tab===1)desc=rule('联机','房主复制邀请链接发给好友，最多六人。蓝方向上进攻，红方向下进攻。联机时打开菜单，对战会继续。')+
    rule('人机','你和两名电脑队友组成蓝方。每局 120 秒，往地图上方进攻，先打掉对方基地的四格耐久即可获胜。')+
    rule('计分','时间到时比较击毁数，同分时首杀方胜。双方都没有击毁记录则平局。战车被毁后 5 秒复活。')+
    rule('地形','砖墙打碎后可能掉落道具。钢板需要穿甲弹。躲进草丛可隐蔽，近身或开火会暴露。加速带可短暂提速。')+
    rule('空投','剩余 100、70、40、20 秒时小心红圈。空投能砸毁坦克，打掉箱子四格耐久，再开车拾取道具。')+
    rule('基地','第 1 关全钢护墙。第 2 至 6 关红方基地左侧、蓝方基地右侧各有 2 × 2 格黄砖，普通弹可击碎。打钢板要用穿甲弹，朝同一位置打两发开出缺口，再打基地。穿甲型自带的特殊弹用完后会换回普通弹。')+
    rule('守卫','有电脑守卫时，它会在钢墙前方或黄砖一侧巡逻。先解决守卫，或借草丛和伪装绕行。')+
    rule('铲子','捡到绿色铲子会同时拆掉双方基地的护墙。倒计时不会拆墙。')+
    rule('星级','获胜得一星。获胜时摧毁基地、完成本关挑战各加一星。重复挑战可以补星。');
  if(tab===2)desc=Object.entries(KIT).map(([k,[n,d]])=>'<div class="rule"><span id="badge'+k+'"></span><b>'+n+'</b><p>'+d+'</p></div>').join('')+'<p class="sub c">捡到的弹种持续到换弹种或阵亡。金箱内有雷霆突击。</p>';
  dialog('help','作战手册','<div class="tabs">'+['操作','规则','道具'].map((s,i)=>'<button class="'+(i===tab?'yellow':'blue')+'">'+s+'</button>').join('')+'</div>'+desc,[[phase==='pause'?'返回暂停菜单':'知道了',previousDialog]]);
  all('.tabs button').forEach((b,i)=>b.onclick=()=>help(i));
  if(tab===2)for(const [k,v] of Object.entries(iconArt))$('badge'+k).append(v);
  bindOptions()
}
function escapeText(value){
  return String(value).replace(/[&<>]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[x]));
}
function scores(board=match){
  return '<div class="score">'+[0,1].map(k=>
    '<div class="team '+(k?'reds':'')+'"><h3>'+(k?'红方':'蓝方')+'<strong>'+board.score[k]+'</strong></h3><div><b>队员</b><b>击毁</b><b>阵亡</b></div>'+
    board.tanks.filter(t=>t.team===k).sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths).map(t=>'<div class="'+(t.player?'mine':'')+'"><b>'+escapeText(t.name)+'</b><b>'+t.kills+'</b><b>'+t.deaths+'</b></div>').join('')+'</div>').join('')+'</div>';
}
function modeLabel(){return (match.online?(match.hero.team?'联机 · 红方 ↓':'联机 · 蓝方 ↑'):match.extended?'扩展 · '+match.kit.name+' Lv.'+match.kit.lv:'人机训练 · 120 秒')+' · '+match.enemy.name}
function showPause(){
  const d=match.demolition;
  const event=d?'<p class="c sub">剩 '+d.left+' 秒时，'+(d.team?'红方':'蓝方')+'「'+escapeText(d.name)+'」拾取绿色铲子，双方护墙已拆除。</p>':'';
  dialog('pause',match.online?'对局进行中':'战斗暂停',scores()+'<p class="c">'+modeLabel()+'<br>第 '+pad(stage+1)+' 关 '+STAGES[stage][0]+ (match.online?'':' · '+STAGES[stage][2])+(d?'':'<br>'+fortHint(stage,match.hero.team))+'</p>'+event+options(),
    [[match.online?'退出房间':'返回营地',home,'blue'],['作战手册',()=>help(),'blue'],['继续战斗',resume]]);
  bindOptions()
}
function end(){
  phase='end';reset();
  const t=match.hero,r=match.result,won=r.win===0;
  recordResult(cfg,match);
  const kit=match.kit;
  let reward='';
  if(match.extended&&kit.id){
    const next=chosen(kit.id);
    reward='<p class="c earned">'+kit.name+'　'+(next.lv>kit.lv?'升级至 Lv.'+next.lv+'　'+(kit.gun?'出场特殊弹 '+next.rounds+' 发':'耐久 '+next.hp+' 格'):
      kit.lv===3?'Lv.3　已满级':'Lv.'+kit.lv+'　经验 +'+experience(won)+'　('+next.xp+' / '+(next.lv===1?2:6)+')')+'</p>';
  }
  save();sound(won?'win':'lose');
  if(!keep)reward+='<p class="c sub">浏览器未允许保存，本次进度仅在本页有效</p>';
  const mode=match.mode;
  const buttons=[['返回营地',home,'blue'],['再来一局',()=>start(stage,mode),won?'blue':'yellow']];
  if(won&&stage<5)buttons.push(['下一关',()=>start(stage+1,mode)]);
  if(won&&stage===5)buttons.push(['选择关卡',()=>{home();levels(mode)}]);
  dialog('end',won?'战斗胜利':r.win<0?'平局':'战斗失利',
    '<p class="c" style="margin:0 0 1em">'+(match.extended?'扩展玩法':'人机训练')+' · '+match.enemy.name+'　·　'+(r.why==='基地被摧毁'?(won?'红方':'蓝方'):'')+r.why+'　·　用时 '+Math.ceil(match.elapsed/60)+' 秒</p>'+scores()+
    '<p class="c">个人最高连击 '+t.best+'　·　拾取道具 '+t.items+'　·　击碎墙体 '+t.bricks+'</p>'+reward+
    '<div class="honor">'+[...GOALS,STAGES[stage][2]].map((s,i)=>'<span class="'+(r.stars[i]?'won':'')+'">'+s+'</span>').join('')+'</div>',buttons);
}
function updateInput(){
  const vx=Number(held.has('KeyD')||held.has('ArrowRight'))-Number(held.has('KeyA')||held.has('ArrowLeft'));
  const vy=Number(held.has('KeyS')||held.has('ArrowDown'))-Number(held.has('KeyW')||held.has('ArrowUp'));
  input.x=vx||joy.dx;input.y=vy||joy.dy;
  if(mouse?.move){
    const dx=mouse.x-(vw/2+(match.hero.x-cam.x)*scale),dy=mouse.y-(vh/2+(match.hero.y-cam.y)*scale);
    const d=Math.max(len(dx,dy),scale);input.x=dx/d;input.y=dy/d;
  }
  input.aim=mouse?.fire&&fingers.size?mouseDir(mouse):null;
  input.assist=cfg.assist&&input.aim==null;
  input.repeat=match.extended&&cfg.auto&&!input.taps.length&&
    (held.has('Space')||held.has('KeyJ')||fingers.size>0);
  input.shoot=(input.taps.length>0||input.repeat)&&match.hero.hp>0;
}
function queueShot(){
  if(!match.hero.hp||match.hero.fly)return;
  updateInput();
  tapFire(input,match.hero.angle);
}
function mouseDir(q){return Math.atan2(q.y-vh/2-(match.hero.y-cam.y)*scale,q.x-vw/2-(match.hero.x-cam.x)*scale)}
function syncStatus(){
  const m=match,p=m.hero;
  $('live').textContent='剩余 '+m.left+' 秒　蓝方 '+m.score[0]+'　红方 '+m.score[1]+'　'+m.kit.name+'　耐久 '+p.hp+(p.gun?'　'+KIT[p.gun][0]+(p.reserve?' ×'+p.reserve:''):'')+'　炮弹 '+p.ammo+' / '+m.capacity+'　位置 '+Math.round(p.x)+' / '+Math.round(p.y);
  show('jump',p.jump&&p.hp>0)
}
function simulation(){
  if(match.online){roomPlay.advance();return}
  if(count>0){
    const prev=Math.ceil(count);count-=DT;
    if(Math.ceil(count)!==prev&&prev<=3)sound(count<=0?'ready':'tick');
    if(count<=0){count=0;announce('向上进攻 · 摧毁红方基地',cream,2.2);input.taps.length=0}
    return;
  }
  if(match.result){bonus+=DT;if(bonus>.65)end();return}
  updateInput();
  rememberPoses();
  match.step(input);
  finishInput(input,match.hero);
  if(match.elapsed%10===1)syncStatus();
}
let requestId=0;
function loopStop(){if(requestId)cancelAnimationFrame(requestId);requestId=0}
function frame(now){
  requestId=0;if(phase!=='game')return;
  frameDelta=Math.min(.15,(now-lastFrame)/1000);lastFrame=now;acc+=frameDelta;
  while(acc>=DT&&phase==='game'){simulation();updateArt();acc-=DT}
  drawField();if(phase==='game')requestId=requestAnimationFrame(frame)
}
function skip(){
  if(match.online||count<=0)return;
  count=.01;cam.x=match.hero.x;cam.y=match.hero.y;
}
function startStick(e){
  // Start inside the fixed pad. Pointer capture keeps a drag active past its rim.
  const pad=$('stick'),box=pad.getBoundingClientRect();
  const cx=box.left+box.width/2,cy=box.top+box.height/2;
  if(len(e.clientX-cx,e.clientY-cy)>box.width/2)return;
  joy.id=e.pointerId;joy.cx=cx;joy.cy=cy;
  const radius=box.width/2;
  joy.dead=clip(radius*.065,2.5,5);
  const thumb=$('knob').offsetWidth/2;
  joy.travel=Math.max(0,Math.min(radius*.72,cx-thumb-2,vh-cy-thumb-3));
  joy.range=radius*[.88,.68,.48][cfg.sensitivity];
  drag(e);
}
function drag(e){
  const dx=e.clientX-joy.cx,dy=e.clientY-joy.cy,d=len(dx,dy),r=joy.range;
  const ux=d?dx/d:0,uy=d?dy/d:0;
  const throttle=clip((d-joy.dead)/(r-joy.dead),0,1);
  // Blend out small sideways thumb errors near straight lanes. Preserve diagonals.
  const axis=a=>a*clip((Math.abs(a)-.032)/.075,0,1);
  const x=axis(ux),y=axis(uy),v=throttle*(1.35-.35*throttle)/(len(x,y)||1);
  joy.dx=v*x;joy.dy=v*y;
  const offset=d<=joy.dead?0:Math.min(d,joy.travel);
  $('knob').style.transform='translate3d('+ux*offset+'px,'+uy*offset+'px,0)';
}
function point(e){
  if(phase!=='game'||match.result)return;e.preventDefault();enableAudio();
  const target=e.currentTarget,pt=e.pointerType!=='mouse';
  if(pt&&!touch)setTouch(true);
  target.setPointerCapture?.(e.pointerId);
  if(target.id==='jump'){input.leap=true;return}
  if(target===view&&pt&&e.clientX<vw*.56){
    if(joy.id===null)startStick(e);
    return;
  }
  if(target===view&&!pt){
    mouse={x:e.clientX,y:e.clientY,move:e.button===2||(mouse?.move&&e.buttons===3),fire:e.button===0};
    if(e.button===2)return;
  }
  if(count>0){skip();return}
  fingers.add(e.pointerId);queueShot();$('fire').classList.add('pressed');
}
for(const target of [view,$('fire'),$('jump')]){
  target.addEventListener('pointerdown',point);
  target.oncontextmenu=e=>e.preventDefault();
}
window.addEventListener('pointermove',e=>{
  if(e.pointerId===joy.id)drag(e);
  if(e.pointerType==='mouse'&&mouse){
    mouse.x=e.clientX;mouse.y=e.clientY;mouse.move=!!(e.buttons&2);
    const pressed=!mouse.fire&&(e.buttons&1)&&mouse.move&&phase==='game';
    if(mouse.fire&&!(e.buttons&1))fingers.delete(e.pointerId);
    mouse.fire=!!(e.buttons&1);
    if(pressed){fingers.add(e.pointerId);queueShot()}
  }
});
function pointerEnd(e){
  if(e.pointerId===joy.id){
    joy.id=null;joy.dx=joy.dy=0;$('knob').style.transform=''
  }
  if(e.pointerType==='mouse')mouse=null;
  fingers.delete(e.pointerId);if(!fingers.size)$('fire').classList.remove('pressed')
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,pointerEnd);
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const k=e.code;
  if(e.isComposing||k!=='Escape'&&['INPUT','SELECT'].includes(e.target?.tagName))return;
  if((k==='Space'||k==='Enter')&&e.target instanceof HTMLButtonElement&&phase!=='game')return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape','Enter'].includes(k))e.preventDefault();
  if(e.repeat)return;
  if(k==='Escape'||k==='KeyP'){
    if(scene)previousDialog();else if(phase==='game')pause();
    return;
  }
  if(k==='KeyM'){toggleAudio();const opt=document.querySelector('[data-setting=sound]');if(opt){opt.textContent='音效 '+(cfg.sound?'开':'关');opt.classList.toggle('on',cfg.sound);opt.setAttribute('aria-pressed',cfg.sound)}return}
  if(k==='KeyF'){toggleFull();return}
  if(scene){if(k==='Enter'&&['levels','garage','end'].includes(scene))$('actions').lastChild.click();return}
  if(phase==='home'){if(k==='Enter'||k==='Space')start();return}
  if(phase!=='game')return;
  held.add(k);enableAudio();
  if(k==='Space'||k==='KeyJ'){
    if(count>0){skip();return}
    if(mouse)mouse.fire=false;queueShot();
  }
  if(k==='ShiftLeft'||k==='ShiftRight'||k==='KeyK'){
    if(match.hero.jump)input.leap=true;
    else if(match.hero.hp&&count<=0)announce('击破金色空投，拾取闪电道具',cream,1.5);
  }
});
window.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',()=>{reset();pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('resize',()=>{
  if(!size())return;
  if(joy.id!==null)pointerEnd({pointerId:joy.id});
  if(field&&(phase==='game'||phase==='pause'))drawField()
});
document.addEventListener('click',e=>{if(e.target.closest('button:not(.round):not(.audio)')){enableAudio();sound('click')}},true);
for(const b of all('.audio'))b.onclick=toggleAudio;
for(const b of all('.full'))b.onclick=toggleFull;
bind('guide',()=>help());bind('choose',()=>levels());bind('start',()=>start());bind('pause',pause);bind('back',dismissDialog);bind('record',()=>record());bind('garage',garage);
const overlay=$('overlay'),dismissButton=$('back');
bind('overlay',e=>{if(e.target===overlay)dismissDialog()});
// Some touch browsers omit click after a small finger movement. Complete
// the tap on release only when it ends on the original dismiss control.
overlay.addEventListener('touchend',e=>{
  if(!scene||!e.cancelable||e.touches.length||e.changedTouches.length!==1)return;
  if(!dismissButton.contains(e.target)&&e.target!==overlay)return;
  const {clientX,clientY}=e.changedTouches[0];
  const end=document.elementFromPoint(clientX,clientY);
  if(e.target===overlay?end!==overlay:!dismissButton.contains(end))return;
  e.preventDefault(); // suppress the compatibility click on the reopened game
  dismissDialog();
},{passive:false});
for(let i=0;i<12;i++){
  const leaf=document.createElement('i');leaf.style.top=(28+Math.random()*69)+'%';
  leaf.style.animationDuration=(8+Math.random()*14)+'s';leaf.style.animationDelay=(-i*2.71)+'s';$('leaves').appendChild(leaf)
}
size();setTouch(touch);home();
