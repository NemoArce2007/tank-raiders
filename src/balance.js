const {Battle}=require('./battle');
const count=Number(process.argv[2]||16),bot=process.argv[3]!=='idle';
for(let stage=0;stage<6;stage++){
 const r={stage:stage+1,played:count,won:0,timeout:0,shovel:0,viaGap:0,seconds:0,fastest:120,blue:0,red:0};
 for(let n=0;n<count;n++){
   const b=new Battle(stage,444+107*n);
   while(!b.result)b.step({bot});
   if(b.result.win===0)r.won++;
   if(!b.left)r.timeout++;else if(!b.open)r.viaGap++;
   if(b.open)r.shovel++;
   r.blue+=b.score[0];r.red+=b.score[1];
   r.seconds+=120-b.left;r.fastest=Math.min(r.fastest,120-b.left);
 }
 console.log(Object.entries(r).map(([k,v])=>k+' '+(['seconds','blue','red'].includes(k)?(v/count).toFixed(1):v)).join(' / '));
}
