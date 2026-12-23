function groundArt(l,map){
  const H=map.length/W;
  const e=edge*T,worldW=W*T,worldH=H*T,n=randomStream(68574+l*157);
  const sand=l===5?['#a8b9bb','#abbfbf','#90a9b1','#c5d2ce','#7f96a8']:l===3?['#e3a061','#eaa969','#ce894f','#f5c286','#b7683e']:['#eac07b','#edc681','#d9ae6c','#ffe09c','#c89158'];
  const turf=l===3?['#db872d','#eda839','#ffda69','#b15c2f']:l===5?['#54ab7d','#73c189','#b4db8c','#39846a']:['#84c743','#9fd74e','#d1ec69','#4d9e42'];
  const moat=(x,y)=>!inside(x,y,H)||map[index(x,y)]==='~';
  return tile(worldW+e*2,worldH+e*2,({r,cut,oval,pixels,poly},ctx)=>{
    ctx.translate(e,e);
    r(-e,-e,worldW+e*2,worldH+e*2,l===5?'#2879a4':'#189fc9');
    for(let j=0;j<4200;j++){
      const x=n()*(worldW+e*2)-e,y=n()*(worldH+e*2)-e;
      if(x>0&&x<worldW&&y>0&&y<worldH)continue;
      cut(x,y,Math.floor(10+n()*72),6+(n()*14|0),3,n()>.5?'#1585d532':'#31d7df35');
    }
    function rock(x,y,size){
      const a=size,b=Math.ceil(size*.68);
      oval(x,y+3,a+4,b+3,'#007fb4');oval(x,y+2,a+4,b+2,'#8cf4ef');
      oval(x,y,a,b,'#224265');oval(x,y-3,a-1,b-1,'#46607c');
      oval(x-2,y-b+2,a-3,Math.ceil(b*.6),'#7693a4');r(x-a+3,y-b,4,2,'#abced1')
    }
    for(let i=0;i<600;i++){
      const x=n()*(worldW+e*2)-e,y=n()*(worldH+e*2)-e;
      if(x>-40&&x<worldW+40&&y>-40&&y<worldH+40)continue;
      if(n()>.86){rock(x,y,9+(n()*14|0));rock(x+22,y+12,6)}
      else {r(x,y,9+n()*21|0,2,'#55e2eaa3');r(x-5,y+2,7,1,'#b0fff7aa');}
    }
    for(let layer=0;layer<3;layer++){
      const s=[33,19,12][layer],col=['#24bfd8','#64e3e2','#dcfff2'][layer];
      for(let x=0;x<worldW;x+=4){r(x,-s+n()*5,5,s,col);r(x,10+n()*5+worldH,5,s+2,col)}
      for(let y=-7;y<worldH+17;y+=4){r(-s+n()*5,y,s+1,5,col);r(worldW,y,s+n()*5|0,5,col)}
    }
    cut(-10,-10,worldW+20,worldH+37,8,'#153d58');
    for(let i=0;i<W;i++){
      const x=i*T;
      r(x,worldH,23,25,'#834631');r(x+1,worldH,14,24,'#b5613a');r(x+1,worldH+6,6,10,'#d37d44');
      r(x+3,worldH+18,14,2,'#7d4935');r(x+17,worldH+15,4,8,'#6a402f');
      r(x+3,worldH+25,18,1,'#2f8f90')
    }
    cut(-9,-9,worldW+18,worldH+20,5,turf[3]);cut(-8,-8,worldW+16,worldH+14,5,turf[1]);
    // Subtle ground texture and winding lawn edges.
    r(0,0,worldW,worldH,sand[0]);
    const grass=(x,y)=>Math.min(x,y,W-x,H-y)<.48||
      (Math.sin(x*.68+Math.sin(y*.84)*.8+l)+Math.cos(y*.91+Math.sin(x*.56))+Math.cos(x*.46+y*.4+l)*.64+
      (Math.abs(x-CX)>10?.9:0)+(inside(x,y,H)&&map[index(x,y)]==='g'?2:0))>1.45;
    for(let y=0;y<worldH;y+=4)for(let x=0;x<worldW;x+=4){
      if(grass(x/T,y/T)){
        const a=n()>.08?turf[1]:turf[0];r(x,y,4,4,a);
        if(!grass(x/T,(y+4)/T))r(x,y+3,4,2,turf[3]);
        if(!grass(x/T,(y-4)/T))r(x,y,4,1,turf[2]);
      }else if(n()<.115)r(x,y,4+(n()*11|0),2+(n()*5|0),sand[1]);
    }
    const flower=(x,y)=>{r(x,y,1,5,turf[3]);r(x-2,y+2,2,1,turf[0]);r(x-2,y-1,5,3,cream);r(x-1,y-2,3,5,'#fff');r(x-1,y-1,2,2,'#ff9a1b')};
    function sprout(x,y){
      pixels(x-3,y-4,'...a.../a..b..a/.abbbba/..abab./...a...',{a:turf[3],b:turf[0]});
      r(x+1,y,3,1,'#785b313b')
    }
    for(let j=0;j<3000;j++){
      const x=4+n()*(worldW-8),y=4+n()*(worldH-8);
      if(grass(x/T,y/T)){
        if(n()<.08){flower(x,y);if(n()<.6)flower(x+5,y+4)}
        else if(n()<.3)sprout(x,y);
        else r(x,y,3+n()*3|0,2,n()>.5?turf[0]:turf[2]);
      }else{
        if(n()<.045){sprout(x,y);continue}
        if(n()<.11){cut(x,y,6,4,1,sand[2]);r(x+1,y,4,2,sand[3]);r(x+7,y+3,2,1,sand[2])}
        else r(x,y,1+n()*4|0,n()<.7?1:2,n()>.35?sand[2]:sand[3]);
      }
    }
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=y*W+x,c=map[i],a=x*T,b=y*T;
      if(c==='~'){
        r(a,b,T,T,'#23b8db');
        for(let v=0;v<6;v++)r(a+n()*17,b+n()*21,6,2,'#59d6da');
        if(!moat(x,y-1)){r(a,b,24,7,'#117da4');r(a,b,24,3,'#875433');r(a,b,24,1,'#d58d41');r(a,b+7,24,2,'#83e8e8')}
        if(!moat(x-1,y)){r(a,b,2,24,'#16809d');r(a+2,b,1,24,'#b2f4ec')}
        if(!moat(x+1,y))r(a+22,b,2,24,'#b8fffa');
        if(!moat(x,y+1)){r(a,b+21,24,3,'#91eced');r(a,b+22,24,1,'#e4fff9')}
      }
      if(c==='>'&&map[i-W]!=='>'&&map[i-1]!=='>')ctx.drawImage(sprites.acc,a,b);
    }
    // Dashed chalk safety lines run along the island perimeter.
    for(let x=2;x<worldW;x+=14){r(x,-4,9,2,'#ffffafdf');r(x,worldH+2,9,2,'#ffffafdf')}
    for(let y=2;y<worldH;y+=14){r(-4,y,2,9,'#ffffafdf');r(worldW+2,y,2,9,'#ffffafdf')}
    for(let x of [-5,worldW+5])for(let i=0;i<=H;i+=4){
      const y=i*T;
      cut(x-5,y-6,10,14,2,'#553335');cut(x-4,y-5,8,10,1,'#e48738');cut(x-4,y-8,8,8,2,'#693d34');cut(x-3,y-7,6,6,1,'#ffcd6a');r(x-1,y-5,3,3,'#b6693d');
    }
    for(let i=0;i<28;i++){
      const x=n()*(worldW+170)-85,y=n()*(worldH+140)-70;if(x>-45&&x<worldW+45&&y>-38&&y<worldH+58)continue;
      rock(x,y,9+(n()*12|0))
    }
  })
}
function mapArt(b){
  const c=canvas(W*3,b.height*3),ctx=c.getContext('2d'),{r}=brush(ctx);
  const colors={'~':'#08b7db',s:'#6f8097',b:'#d96737',f:'#ffdf77',h:'#586784',g:'#41994a','>':'#20bebc','.':'#edc582'};
  for(let i=0;i<b.map.length;i++)r(i%W*3,Math.floor(i/W)*3,3,3,colors[b.map[i]]);
  for(const base of b.bases){r(base.x*3-4,base.y*3-4,8,8,outline);r(base.x*3-3,base.y*3-3,6,6,base.team?'#f33c3e':'#006bff')}
  return c;
}
