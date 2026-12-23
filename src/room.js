// Authoritative simulation. A transport supplies send(message) and owns one seat.
const {randomBytes} = require('node:crypto');
const {Battle, STAGES, DIFFICULTIES, makeMap, MAP_VERSION, tapFire, finishInput} = require('./battle');
const token=()=>randomBytes(16).toString('base64url');
const validId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{22}$/.test(s);
const short=n=>Math.round(n*1000)/1000;
const finite=(n,max=1)=>Number.isFinite(n)?Math.max(-max,Math.min(max,n)):0;
const cleanName=s=>typeof s==='string'?Array.from(s.normalize('NFC')
  .replace(/[\p{C}<>&"'\u2028\u2029]/gu,'').replace(/\s+/g,' ').trim()).slice(0,10).join(''):'';

class Room{
  constructor(){
    this.id=token();this.host=null;this.members=[];this.round=0;this.game=null;
    this.level=0;this.difficulty='normal';this.summary=null;
    this.emptyAt=0;this.lastActivity=Date.now();this.rev=0;
  }
  lobby(){
    return {type:'lobby',mapVersion:MAP_VERSION,room:this.id,rev:this.rev,round:this.round,host:this.host?.seat,level:this.level,
      difficulty:this.difficulty,running:!!this.game,summary:this.summary,
      members:this.members.map(m=>({seat:m.seat,name:m.name,connected:!!m.peer}))};
  }
  broadcast(data){
    for(const m of this.members)m.peer?.send(data);
  }
  refresh(){
    this.rev++;
    this.broadcast(this.lobby());
  }
  join(peer,request){
    const reject=reason=>peer.send({type:'denied',reason});
    let m=validId(request.pass)&&this.members.find(p=>p.pass===request.pass);
    if(!m){
      if(this.game)return reject('战斗已经开始，等这一局结束后再加入吧。');
      if(this.members.length>=6)return reject('房间已满，最多六位玩家。');
      const name=cleanName(request.name);
      if(!name)return reject('请填写有效昵称。');
      if(this.members.some(p=>p.name===name))return reject('这个昵称已有人使用，换个昵称吧。');
      const seat=[0,3,1,4,2,5].find(s=>!this.members.some(p=>p.seat===s));
      m={name,seat,pass:token()};
      this.members.push(m);
    }
    if(m.peer&&m.peer!==peer){
      m.peer.send({type:'denied',reason:'你已在另一个页面重新连入。'});
      m.peer.member=null;
    }
    this.emptyAt=0;
    this.lastActivity=Date.now();
    m.peer=peer;m.control={};m.lastInput=0;
    peer.member=m;peer.room=this;
    if(!this.host?.peer)this.host=m;
    if(this.game)Object.assign(this.game.tanks[m.seat],{player:true,ack:null});
    peer.send({type:'welcome',seat:m.seat,pass:m.pass,room:this.id});
    this.refresh();
    if(this.game)peer.send(this.snapshot());
  }
  detach(peer,quit=false){
    const m=peer.member;
    if(!m||m.peer!==peer)return;
    peer.member=null;m.peer=null;m.control={};m.leftAt=Date.now();
    if(this.game)this.game.tanks[m.seat].player=false;
    if(quit)this.members=this.members.filter(x=>x!==m);
    if(this.host===m)this.host=this.members.find(p=>p.peer)||null;
    if(!this.host)this.emptyAt=Date.now();
    this.refresh();
  }
  command(peer,msg){
    const m=peer.member;
    if(!m||m.peer!==peer)return;
    if(msg.type==='leave'){this.detach(peer,true);return}
    if(this.game){
      if(msg.type!=='input'||msg.round!==this.round)return;
      const c=m.control;
      // Acknowledge only a client sequence number. It never controls
      // position or the number of physics ticks played on the server.
      if(Number.isSafeInteger(msg.seq)&&msg.seq>0)
        this.game.tanks[m.seat].ack=[msg.seq,this.game.elapsed];
      c.x=finite(msg.x);c.y=finite(msg.y);c.aim=msg.aim==null?null:finite(msg.aim,Math.PI);
      c.assist=msg.assist!==false;c.hold=!!msg.repeat;
      if(msg.cancel){c.taps=[];c.leap=false}
      else if(msg.fire){
        const dir=Number.isFinite(msg.shotAngle)?finite(msg.shotAngle,Math.PI):undefined;
        tapFire(c,this.game.tanks[m.seat].angle,dir);
      }
      if(msg.jump)c.leap=true;
      m.lastInput=Date.now();
      return;
    }
    this.lastActivity=Date.now();
    if(msg.type==='team'&&(msg.team===0||msg.team===1)&&msg.team!==Math.floor(m.seat/3)){
      const seat=[0,1,2].map(i=>msg.team*3+i).find(s=>!this.members.some(p=>p.seat===s));
      if(seat==null){peer.send({type:'notice',reason:'这队已经满了。'});return}
      m.seat=seat;
      peer.send({type:'welcome',seat,room:this.id,pass:m.pass});
      this.refresh();
    }
    if(this.host!==m)return;
    if(msg.type==='settings'){
      if(Number.isInteger(msg.level)&&STAGES[msg.level])this.level=msg.level;
      if(typeof msg.difficulty==='string'&&Object.hasOwn(DIFFICULTIES,msg.difficulty))this.difficulty=msg.difficulty;
      this.refresh();
    }
    if(msg.type==='start'&&msg.round===this.round)this.start();
  }
  start(){
    this.members=this.members.filter(m=>m.peer);
    const seats=Array(6).fill(null);
    for(const m of this.members){m.control={};m.lastInput=0;seats[m.seat]=m.name}
    this.round++;this.summary=null;this.events=[];
    this.game=new Battle(this.level,Date.now(),(kind,o)=>this.event(kind,o),
      {seats,difficulty:this.difficulty});
    this.initial=makeMap(this.level);this.mapRevision=-1;
    this.controls=seats.map(()=>null);
    this.started=Date.now()+3200;this.sentAt=0;
    this.refresh();
    this.broadcast(this.snapshot());
  }
  event(kind,o){
    // Serialize small visual cues, never the full Battle graph or peer records.
    if(kind==='hit')this.events.push([kind,o.o.base?6+o.o.team:o.o.id,o.killer?.id,o.n]);
    else if(kind==='kill')this.events.push([kind,o.o.id,o.killer?.id]);
    else if(kind==='item')this.events.push([kind,o.t.id,o.type]);
    else if(kind==='open')this.events.push([kind,o]);
    else if(kind==='shot')this.events.push([kind,o.id,short(o.fireDir)]);
    else if(['heal','jump','blast','spawn','boom'].includes(kind))this.events.push([kind,o.base?6+o.team:o.id]);
    else if(['debris','expire','land','unbox','spark'].includes(kind))this.events.push([kind,{x:short(o.x),y:short(o.y),brick:o.brick,gold:o.gold}]);
    else if(kind==='supply'||kind==='tick')this.events.push([kind,{}]);
  }
  snapshot(now=Date.now()){
    const g=this.game;
    if(g.change!==this.mapRevision){
      this.holes=[];
      g.map.forEach((v,i)=>{if(v!==this.initial[i])this.holes.push(i)});
      this.mapRevision=g.change;
    }
    return {type:'frame',round:this.round,elapsed:g.elapsed,count:Math.max(0,this.started-now)/1000,
      score:g.score.slice(),bases:g.bases.map(b=>[b.hp,short(b.hit)]),open:g.demolition,
      holes:this.holes,loot:g.loot,boxes:g.boxes,drops:g.drops,
      tanks:g.tanks.map(t=>[short(t.x),short(t.y),short(t.face),short(t.angle),t.hp,t.max,short(t.walk),
        t.gun,t.ammo,short(t.reload),short(t.protect),short(t.dead),short(t.reveal),short(t.ghost),short(t.boost),
        +t.jump,short(t.fire),short(t.hit),+t.moving,t.fly?short(t.fly.p):null,t.kills,t.deaths,t.name,+t.player,t.streak,t.ack||null]),
      shots:g.shots.map(b=>[short(b.x),short(b.y),short(b.dir),b.kind,b.t.id,short(b.life)]),events:this.events};
  }
  tick(now=Date.now()){
    if(!this.game){
      const prev=this.members.length;
      this.members=this.members.filter(m=>m.peer||now-m.leftAt<15000);
      if(prev!==this.members.length)this.refresh();
      return;
    }
    const g=this.game,until=Math.min(7200,Math.floor((now-this.started)*.06));
    // The clock is server-owned. Never trust a client's reported position, HP or time.
    for(let i=0;i<12&&g.elapsed<until&&!g.result;i++){
      this.controls.fill(null);
      for(const m of this.members)if(m.peer){
        if(now-m.lastInput>450)m.control={};
        const c=m.control;
        c.shoot=!!c.taps?.length||c.hold;
        c.repeat=!c.taps?.length&&c.hold;
        this.controls[m.seat]=c;
      }
      g.step({controls:this.controls});
      for(const m of this.members){
        finishInput(m.control,g.tanks[m.seat]);
      }
    }
    if(g.result||now-this.sentAt>=(until<0?100:48)){
      this.broadcast(this.snapshot(now));this.events=[];this.sentAt=now;
    }
    if(g.result){
      this.summary={win:g.result.win,why:g.result.why,seconds:Math.ceil(g.elapsed/60),
        teams:g.tanks.map(t=>[t.name,t.kills,t.deaths]),score:g.score};
      this.game=null;this.lastActivity=now;this.refresh();
    }
  }
}
module.exports={Room,validId,token,cleanName};
