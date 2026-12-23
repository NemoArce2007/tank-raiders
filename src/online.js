// Private room links identify the room only. The seat key stays in this tab.
const roomKey=id=>'tank.seat.'+id,nickKey='tank.nickname';
const readNick=()=>{try{return localStorage.getItem(nickKey)||''}catch{return ''}};
const inviteId=()=>/^#room=([a-zA-Z0-9_-]{22})$/.exec(location.hash)?.[1];
const doorUrl=id=>location.origin+location.pathname+(id?'#room='+id:'');
function roomHome(){
  reset();hideDialog();loopStop();phase='home';match=null;field=null;
  show('arena',false);show('lobby',true);show('toast',false);
}
class Friends{
  constructor(id){
    this.id=id;this.name=readNick();this.pass=null;this.tries=0;
    if(id)try{this.pass=sessionStorage.getItem(roomKey(id))}catch{}
  }
  enter(error=''){
    roomHome();
    if(location.protocol==='file:'){
      dialog('entry','好友联机','<p class="c">创建房间和加入对局需要联网。打开网页版后即可邀请好友。</p>',
        [['返回',home,'blue'],['打开网页版',()=>location.assign('https://tank.yu3jia.top/#friends')]]);
      return;
    }
    if(this.pass&&!error){this.connect();return}
    dialog('entry',this.id?'好友邀你参战':'创建好友房间',
      '<form id="nicknameForm"><label for="nickname">你的昵称</label>'+
      '<input id="nickname" maxlength="20" placeholder="输入 1 至 10 个字" autocomplete="nickname" enterkeyhint="go" required>'+
      '<p id="nameHint" role="status"></p></form><p class="c sub">'+
      (this.id?'加入后可以和好友同队，也可以分队对战。':'创建后复制链接给好友，房主可选地图和难度。')+
      '<br>3V3 · 每局 120 秒 · 空位由电脑补齐</p>',
      [['返回营地',home,'blue'],[this.id?'加入房间':'创建房间',()=>$('nicknameForm').requestSubmit()]]);
    $('nameHint').textContent=error;
    const nick=$('nickname');nick.value=this.name;
    $('nicknameForm').onsubmit=e=>{
      e.preventDefault();
      this.name=nick.value.normalize('NFC').trim();
      if(!this.name||Array.from(this.name).length>10||/[\p{C}<>&"'\u2028\u2029]/u.test(this.name)){
        $('nameHint').textContent='请用 1 至 10 个字，避开特殊符号。';nick.focus();return;
      }
      enableAudio();this.tries=0;this.connect();
    };
    if(!touch){nick.focus();nick.select()}
  }
  send(msg){
    if(this.ws?.readyState!==WebSocket.OPEN)return false;
    this.ws.send(JSON.stringify(msg));return true;
  }
  close(){
    clearTimeout(this.retry);clearInterval(this.pulse);clearTimeout(this.timeout);
    if(!this.ws)return;
    this.ws.onclose=this.ws.onmessage=this.ws.onopen=null;
    this.ws.close();this.ws=null;
  }
  forget(){
    if(this.id)try{sessionStorage.removeItem(roomKey(this.id))}catch{}
    this.pass=null;
  }
  disconnect(){
    this.send({type:'leave'});this.close();this.forget();
    if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  }
  connect(){
    this.close();
    const limit=this.pass?5:2;
    if(!match)dialog('connecting',this.pass?'正在重连':'正在连接',
      '<p class="c">'+(this.tries?'连接未建立，正在重试 '+this.tries+' / '+limit+'…':'正在进入好友房间…')+'</p>',
      [['取消',home,'blue']]);
    const ws=this.ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/room');
    // Some networks leave the upgrade pending without ever delivering
    // onclose. Retry that handshake independently of room admission.
    const interrupted=()=>{
      if(this.ws!==ws)return;
      this.close();
      if(this.tries<limit){
        this.tries++;reset();
        if(match)toast('连接中断，正在重连…');
        this.retry=setTimeout(()=>this.connect(),this.tries*450);
      }else this.enter('连接中断，请检查网络后重试。');
    };
    ws.onclose=interrupted;
    this.timeout=setTimeout(interrupted,6500);
    ws.onopen=()=>{
      clearTimeout(this.timeout);
      this.timeout=setTimeout(interrupted,11000);
      this.lastSeen=performance.now();
      this.send({type:this.id?'join':'create',room:this.id,name:this.name,pass:this.pass,mapVersion:MAP_VERSION});
      const ping=()=>{
        const at=performance.now();
        if(at-this.lastSeen>10000){ws.close();return}
        this.send({type:'ping',at});
      };
      ping();this.pulse=setInterval(ping,2600);
    };
    ws.onmessage=e=>{
      this.lastSeen=performance.now();
      const data=JSON.parse(e.data);
      if(data.type==='pong'){this.latency=this.lastSeen-data.at;return}
      if(data.type==='denied'){
        this.close();this.forget();this.enter(data.reason);
      }else if(data.type==='notice')toast(data.reason);
      else if(data.type==='welcome'){
        clearTimeout(this.timeout);this.tries=0;
        this.seat=data.seat;this.id=data.room;this.pass=data.pass;
        try{
          sessionStorage.setItem(roomKey(this.id),this.pass);
          if(this.name)localStorage.setItem(nickKey,this.name);
        }catch{}
        history.replaceState(null,'',doorUrl(this.id));
        if(match){this.resetPrediction();toast('已恢复连接')}
      }else if(data.type==='lobby'){
        if(data.mapVersion!==MAP_VERSION){
          this.disconnect();this.enter('对战版本已更新，请刷新页面后重新建房。');return;
        }
        const ended=this.state?.running&&!data.running;
        this.state=data;
        if(data.running){
          if(!match||match.round!==data.round)this.begin();
        }else if(ended&&data.summary)this.results();
        else if(scene!=='roomEnd')this.lobby();
      }else if(data.type==='frame'&&match?.round===data.round)this.apply(data);
    };
  }
  lobby(){
    const s=this.state,host=s.host===this.seat,side=Math.floor(this.seat/3);
    const crew=team=>{
      const title=team?'红方 ↓':'蓝方 ↑';
      let html='<section class="squad '+(team?'ruby':'')+'"><h3>'+title+
        (side===team?'<span>我的队伍</span>':'<button type="button" id="swap">换到这队</button>')+'</h3>';
      for(let i=0;i<3;i++){
        const seat=team*3+i,m=s.members.find(p=>p.seat===seat);
        const role=!m?'电脑补位':!m.connected?'掉线':s.host===seat?'房主':'';
        html+='<div class="pilot'+(seat===this.seat?' self':'')+(m?'':' empty')+'">'+
          '<span class="tankMark"></span><b>'+(m?escapeText(m.name):role)+'</b>'+
          (m&&role?'<small>'+role+'</small>':'')+'</div>';
      }
      return html+'</section>';
    };
    const select=(id,value,labels)=>'<select id="'+id+'" '+(host?'':'disabled')+'>'+
      Object.entries(labels).map(([k,n])=>'<option value="'+k+'" '+(String(value)===k?'selected':'')+'>'+n+'</option>').join('')+'</select>';
    const settings='<div class="roomPrefs"><label>地图 '+select('roomMap',s.level,STAGES.map(([name],i)=>name+' · '+fortLabel(i,side)+' · '+fieldSize(i)))+
      '</label><label>电脑 '+select('roomBots',s.difficulty,Object.fromEntries(Object.entries(DIFFICULTIES).map(([k,v])=>[k,v.name])))+'</label></div>';
    const playing=s.members.filter(m=>m.connected).length;
    const actions=[['退出',home,'blue'],['复制邀请链接',()=>this.copy(),'blue']];
    if(host)actions.push(['开始对战',()=>this.send({type:'start',round:s.round})]);
    const scroll=scene==='members'?$('content').scrollTop:0;
    dialog('members','好友房间 · '+playing+'/6',
      '<div class="squads">'+crew(0)+crew(1)+'</div>'+settings+
      '<p class="roomTip">'+(host?'邀请好友后开战，空位由电脑补齐。':'等待房主开始对战，空位由电脑补齐。')+'</p>'+
      '<input id="invitation" aria-label="房间邀请链接" readonly hidden>',actions);
    $('content').scrollTop=scroll;
    $('invitation').value=doorUrl(this.id);
    all('.tankMark').forEach((el,i)=>el.appendChild(tankSprite(i<3?2:1,'',0)));
    bind('swap',()=>this.send({type:'team',team:1-side}));
    if(host){
      $('roomMap').onchange=()=>this.send({type:'settings',level:Number($('roomMap').value)});
      $('roomBots').onchange=()=>this.send({type:'settings',difficulty:$('roomBots').value});
    }
  }
  async copy(){
    try{await navigator.clipboard.writeText(doorUrl(this.id));toast('邀请链接已复制，发给好友即可加入')}
    catch{
      const link=$('invitation');if(!link)return;
      link.hidden=false;link.focus();link.select();link.scrollIntoView({block:'nearest'});
      toast('请长按或手动复制链接');
    }
  }
  results(){
    const s=this.state.summary,won=s.win===Math.floor(this.seat/3);
    roomHome();sound(won?'win':'lose');
    const board={score:s.score,tanks:s.teams.map(([name,kills,deaths],i)=>({name,kills,deaths,team:Math.floor(i/3),player:this.seat===i}))};
    dialog('roomEnd',s.win<0?'平局':won?'我方胜利':'我方失利',
      '<p class="c">'+escapeText(s.why)+' · 用时 '+s.seconds+' 秒</p>'+scores(board),
      [['退出房间',home,'blue'],['返回房间',()=>this.lobby()]]);
  }
  begin(){
    reset();hideDialog();loopStop();phase='game';stage=this.state.level;
    count=3.2;acc=0;this.lastPacket=null;this.resetPrediction();
    match=new Battle(stage,1,onEvent,{difficulty:this.state.difficulty});
    match.online=true;match.round=this.state.round;match.hero=match.tanks[this.seat];
    for(const t of match.tanks)t.player=t===match.hero;
    setTouch(touch||innerHeight>innerWidth);
    show('arena',true);show('lobby',false);show('jump',false);show('toast',false);
    $('pause').setAttribute('aria-label','联机菜单');$('pause').title='对局菜单 Esc';
    $('live').textContent='准备出击';
    size();initArt();sound('start');lastFrame=performance.now();requestId=requestAnimationFrame(frame);
  }
  resetPrediction(){
    this.step=0;this.sentAt=0;this.lastKeys=null;
    this.moves=[];this.predicted=null;this.stopStep=0;
  }
  apply(f){
    const m=match,now=performance.now();
    if(f.elapsed<m.elapsed)return;
    if(count>0&&f.count<=0){
      sound('ready');input.taps.length=0;
      announce(m.hero.team?'红方 · 向下进攻蓝方基地':'蓝方 · 向上进攻红方基地',cream,2.3);
    }
    // The room owns the start signal. Animate the camera between countdown packets.
    count=this.lastPacket==null?f.count:Math.min(count,f.count);this.lastPacket=now;
    const wasFinal=m.roomFinal,firstFrame=!m.hero.net;
    m.elapsed=f.elapsed;m.time=120-f.elapsed/60;m.left=Math.ceil(m.time);m.score=f.score;
    if(!wasFinal&&m.roomFinal&&!firstFrame)announce('六发弹仓 · 装填加快',cream,1.7);
    f.bases.forEach(([hp,hit],i)=>Object.assign(m.bases[i],{hp,hit}));
    m.open=!!f.open;m.demolition=f.open;
    if(f.holes.length!==m.change){
      for(const i of f.holes)m.map[i]='.';
      m.change=f.holes.length;
    }
    m.drops=f.drops;m.boxes=f.boxes;m.loot=f.loot;
    f.tanks.forEach((row,i)=>{
      const t=m.tanks[i],alive=t.hp>0;
      let x,y,face,angle,fly,ack;
      [x,y,face,angle,t.hp,t.max,t.walk,t.gun,t.ammo,t.reload,t.protect,t.dead,t.reveal,t.ghost,
        t.boost,t.jump,t.fire,t.hit,t.moving,fly,t.kills,t.deaths,t.name,t.human,t.streak,ack]=row;
      t.fly=fly==null?null:{p:fly};
      const fresh=!t.net||!alive||!t.hp;
      t.net={x,y,face,angle};
      let goal=t.net;
      if(t.player){
        // Replay only movement the server has not simulated.
        const next=ack?ack[0]+f.elapsed-ack[1]:0;
        this.moves=fresh||t.fly?[]:this.moves.filter(v=>v.step>=next);
        goal=this.predicted={x,y,face,angle};
        for(const v of this.moves){
          m.move(goal,v.dx,v.dy,true);
          goal.angle=v.angle;
        }
        // A late frame collected before the release can still contain an
        // extra driving tick. Hold the local stop until the server catches up.
        if(fresh||t.fly||(ack&&ack[0]>=this.stopStep))this.stopStep=0;
        if(this.stopStep&&len(t.x-x,t.y-y)<1.65){
          goal.x=t.x;goal.y=t.y;goal.angle=t.angle;
        }
      }
      t.angle=goal.angle;
      if(fresh||len(t.x-goal.x,t.y-goal.y)>1.65){
        t.x=goal.x;t.y=goal.y;t.face=goal.face;t.prevX=null;
      }
    });
    m.shots=f.shots.map(([x,y,dir,kind,id,life])=>{
      const ap=kind==='ap',v=ap?TUNE.ap:TUNE.shell;
      return {x,y,dir,kind,life,t:m.tanks[id],ap,dx:Math.cos(dir)*v,dy:Math.sin(dir)*v};
    });
    for(const [kind,id,k,n] of f.events){
      if(typeof id!=='number'){onEvent(kind,id);continue}
      const o=id<6?m.tanks[id]:m.bases[id-6];
      if(kind==='shot')o.fireDir=k;
      if(kind==='hit'||kind==='kill')onEvent(kind,{o,killer:m.tanks[k],n});
      else if(kind==='item')onEvent(kind,{...o,t:o,type:k});
      else onEvent(kind,o);
    }
    syncStatus();
  }
  neutral(){
    this.lastKeys=null;this.moves=[];this.stopStep=0;
    if(match?.online)this.send({type:'input',round:match.round,seq:++this.step,x:0,y:0,cancel:true});
  }
  advance(){
    if(this.lastPacket==null)return;
    if(count>0){
      const prev=Math.ceil(count);
      count=Math.max(.001,count-DT);
      if(prev<=3&&Math.ceil(count)<prev)sound('tick');
      return;
    }
    const now=performance.now(),age=(now-this.lastPacket)/1000;
    this.step++;
    updateInput();
    const tap=input.taps[0],fire=!!tap&&input.shoot;
    const {x,y,aim,leap}=input,assist=tap?.assist??input.assist;
    const changed=!this.lastKeys||x!==this.lastKeys.x||y!==this.lastKeys.y||aim!==this.lastKeys.aim||
      assist!==this.lastKeys.assist;
    if(fire||leap||changed||now-this.sentAt>120){
      const packet={type:'input',round:match.round,seq:this.step,x,y,aim,assist,fire,shotAngle:tap?.dir,jump:leap};
      if(this.send(packet)){
        if(x||y)this.stopStep=0;
        else if(this.lastKeys?.x||this.lastKeys?.y)this.stopStep=this.step;
        this.lastKeys=packet;this.sentAt=now;
      }
    }
    if(tap)input.taps.shift();
    input.leap=false;
    rememberPoses();
    // Predict just the local tracks. Hits, items, collisions and scoring
    // always come from the host simulation, including after a reconnect.
    for(const t of match.tanks){
      const target=t.net;if(!target)continue;
      if(t.player&&t.hp&&!t.fly&&age<.24&&this.predicted){
        const goal=this.predicted;
        const drive=driveVector(x,y,t.boost);
        if(drive||aim!=null){
          const dx=drive?drive.vx*DT:0,dy=drive?drive.vy*DT:0,angle=aim??drive.dir;
          this.moves.push({step:this.step,dx,dy,angle});
          if(this.moves.length>36)this.moves.shift();
          match.move(goal,dx,dy,true);goal.angle=angle;
          match.move(t,dx,dy,true);
        }
        const nx=t.x+(goal.x-t.x)*.17,ny=t.y+(goal.y-t.y)*.17;
        if(match.clear(nx,ny)){t.x=nx;t.y=ny}
        else{t.x=goal.x;t.y=goal.y}
        t.angle=goal.angle;
        t.face=driverFace(t.face,t.angle);
      }else{
        t.x+=(target.x-t.x)*.34;t.y+=(target.y-t.y)*.34;
        t.face+=delta(t.face,target.face)*.44;
      }
    }
    if(age<.06)match.shots=match.shots.filter(advanceShell);
  }
}
function openFriends(id){
  if(phase!=='home'||roomPlay)return;
  roomPlay=new Friends(id);roomPlay.enter();
}
function openInvite(){
  const id=inviteId();
  if(id||location.hash==='#friends')openFriends(id);
  else if(location.hash.startsWith('#room='))toast('邀请链接不完整，请重新复制');
}
bind('friends',()=>openFriends());
window.addEventListener('hashchange',openInvite);
openInvite();
