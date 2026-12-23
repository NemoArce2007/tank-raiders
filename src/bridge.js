// Most peers share one Fluid instance and never use this data path. For a
// different instance, use short-lived regional mailboxes. The room owner
// still executes every command. No browser can address a mailbox directly.
const {token}=require('./room');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const key=(id,suffix)=>'tank:v1:'+id+':'+suffix;
const read=(cache,id,suffix)=>cache.get(key(id,suffix)).catch(()=>null);
const write=(cache,id,suffix,value)=>cache.set(key(id,suffix),value,{ttl:30,name:'tank-room-'+suffix}).catch(()=>{});

async function listen(cache,room,exists){
  const links=new Map();
  let pulse=0;
  while(exists()){
    if(Date.now()-pulse>9000){
      pulse=Date.now();await write(cache,room.id,'live',pulse);
    }
    const req=await read(cache,room.id,'door');
    if(req&&Date.now()-req.at<7000&&!links.has(req.id)&&links.size<16){
      links.set(req.id,true);
      serve(cache,room,req,exists).finally(()=>setTimeout(()=>links.delete(req.id),8000).unref());
    }
    await wait(room.game?520:250);
  }
}
async function serve(cache,room,req,exists){
  const out={ack:0,seq:0,frameId:0,noticeId:0},id=req.id;
  let active=Date.now(),written=0,sent=0;
  const virtual={send(msg){
    out[msg.type]=msg;out.seq++;
    if(msg.type==='frame')out.frameId++;
    if(msg.type==='notice')out.noticeId++;
    if(msg.type==='lobby'&&!msg.running)delete out.frame;
  }};
  room.join(virtual,req.hello);
  try{
    while(exists()&&Date.now()-active<9500){
      if(out.seq!==sent||Date.now()-written>1400){
        written=Date.now();sent=out.seq;
        await write(cache,id,'down',{...out,at:written});
      }
      if(out.denied||!virtual.member)break;
      const input=await read(cache,id,'up');
      if(input){
        active=input.at;
        for(const [n,msg] of input.pending)if(n>out.ack){
          out.ack=n;room.command(virtual,msg);
        }
      }
      await wait(room.game?35:170);
    }
  }finally{room.detach(virtual)}
}
async function connect(cache,peer,hello){
  const room=hello.room,id=token();
  const start=Date.now();
  let welcome=null,lobby=0,frame=0,notice=0,nonce=0,waiting=[],written=0,readAt=start,knock=0,playing=false;
  peer.forward=msg=>{waiting.push([++nonce,msg]);if(waiting.length>48)waiting.shift()};
  while(!peer.closed&&Date.now()-readAt<9000){
    if(welcome===null&&Date.now()-knock>850){
      const alive=await read(cache,room,'live');
      if(alive&&Date.now()-alive<20000){
        knock=Date.now();
        await write(cache,room,'door',{id,at:knock,hello});
      }else if(Date.now()-start>3000)break;
    }
    if(waiting.length||Date.now()-written>1400){
      written=Date.now();
      await write(cache,id,'up',{at:written,pending:waiting.slice()});
    }
    const out=await read(cache,id,'down');
    if(out){
      readAt=out.at;
      waiting=waiting.filter(([n])=>n>out.ack);
      if(out.denied){peer.send(out.denied);return}
      if(out.welcome&&welcome!==out.welcome.seat){welcome=out.welcome.seat;peer.send(out.welcome)}
      if(out.notice&&notice<out.noticeId){notice=out.noticeId;peer.send(out.notice)}
      if(out.lobby&&lobby<out.lobby.rev){lobby=out.lobby.rev;playing=out.lobby.running;peer.send(out.lobby)}
      if(out.frame&&frame<out.frameId){frame=out.frameId;peer.send(out.frame)}
    }
    await wait(playing?35:160);
  }
  if(peer.closed){
    await write(cache,id,'up',{at:0,pending:waiting});
  }else if(welcome===null)peer.send({type:'denied',reason:'没有找到房间，请向房主要一条新链接。'});
  else peer.drop();
}
module.exports={listen,connect};
