const {WebSocketServer,WebSocket}=require('ws');
const {Room,validId,cleanName}=require('./room');
const bridge=require('./bridge');
const {MAP_VERSION}=require('./battle');

function attach(server,cache=null){
  const rooms=new Map();
  const wss=new WebSocketServer({server,maxPayload:2048,perMessageDeflate:false,
    verifyClient:({origin,req})=>{
      try{return !origin||new URL(origin).host===req.headers.host}catch{return false}
    }});
  let clock;
  function tick(){
    const now=Date.now();
    for(const [id,r] of rooms){
      if((r.emptyAt&&now-r.emptyAt>30000)||(!r.game&&now-r.lastActivity>600000)){
        r.broadcast({type:'denied',reason:'房间已关闭，请重新创建。'});
        rooms.delete(id);continue;
      }
      r.tick(now);
    }
    if(!rooms.size){clearInterval(clock);clock=null}
  }
  wss.on('close',()=>clearInterval(clock));
  wss.on('connection',socket=>{
    let hello=false,since=Date.now(),packets=0,alive=true;
    const peer={
      send(msg){
        if(socket.readyState!==WebSocket.OPEN)return;
        if(msg.type==='frame'&&socket.bufferedAmount>45000)return;
        socket.send(JSON.stringify(msg));
        if(msg.type==='denied')socket.close(1008);
      },
      drop:()=>socket.terminate()
    };
    const timeout=setTimeout(()=>{if(!hello)socket.terminate()},10000);
    const heartbeat=setInterval(()=>{
      if(!alive)return socket.terminate();
      alive=false;socket.ping();
    },12000);
    socket.on('pong',()=>{alive=true});
    socket.on('error',()=>socket.terminate());
    socket.on('close',()=>{
      clearInterval(heartbeat);clearTimeout(timeout);
      peer.closed=true;peer.room?.detach(peer);
    });
    socket.on('message',(data,binary)=>{
      if(binary)return socket.close(1003);
      const now=Date.now();
      if(now-since>1000){since=now;packets=0}
      if(++packets>85)return socket.close(1008);
      let msg;
      try{msg=JSON.parse(data)}catch{return socket.close(1007)}
      if(!msg||typeof msg!=='object')return;
      if(msg.type==='ping'){peer.send({type:'pong',at:Number(msg.at)});return}
      if(hello){
        if(peer.room)peer.room.command(peer,msg);
        else peer.forward?.(msg);
        return;
      }
      hello=true;
      const reject=reason=>peer.send({type:'denied',reason});
      if(msg.mapVersion!==MAP_VERSION)return reject('对战版本已更新，请刷新页面后重试。');
      if(msg.type==='create'){
        if(!cleanName(msg.name))return reject('请填写有效昵称。');
        if(rooms.size>=100)return reject('房间较多，请稍后再试。');
        const room=new Room();
        rooms.set(room.id,room);
        if(!clock)clock=setInterval(tick,16);
        if(cache)bridge.listen(cache,room,()=>rooms.has(room.id)).catch(()=>{});
        room.join(peer,{name:msg.name});
      }else if(msg.type==='join'&&validId(msg.room)){
        const local=rooms.get(msg.room);
        if(local)local.join(peer,msg);
        else if(cache)bridge.connect(cache,peer,msg).catch(()=>peer.drop());
        else reject('房间不存在或已经关闭。');
      }else reject('邀请链接无效。');
    });
  });
  return {rooms,wss};
}
module.exports={attach};
