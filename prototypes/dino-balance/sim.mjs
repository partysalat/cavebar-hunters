// PROTOTYPE, throwaway code (JK-14). Rules and computer players. Flat ground, no obstacles. Distances in meters.
const R=Math.random, d20=()=>1+Math.floor(R()*20);
const roll=([n,s,p],c=1)=>{let t=p;for(let i=0;i<n*c;i++)t+=1+Math.floor(R()*s);return t;};
// free: below half health, Old Grumblegut Rumbles and bites in the same turn. help: how often Help works on one Hero.
export const P={qte:.7,smart:.6,leave:.9,bait:.35,free:1,help:99};
export const DINO={
 nn:{hp:28,ac:12,hit:5,move:12,init:3,r:.55,reach:1.5,weak:'pierce',dice:[1,8,3],opp:[1,6,2]},
 cap:{hp:56,ac:15,hit:6,move:9,init:0,r:.75,reach:1.5,weak:'spirit',dice:[2,8,5],opp:[1,8,2]},
 hb:{hp:95,ac:12,hit:6,move:6,init:-1,r:1,reach:2,weak:'blunt',dice:[2,8,4],opp:[1,8,2],bees:[1,6,0],heavy:1},
 rex:{hp:300,ac:15,hit:9,move:8,init:2,r:1.6,reach:2.5,weak:'blunt',dice:[3,8,12],opp:[1,10,5],rocks:[4,6,6],heavy:1},
};
const HERO={borr:[62,16,7.5,0],ulf:[38,13,9,3],tikk:[44,14,9,2],orm:[34,12,9,1]};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), edge=(a,b)=>Math.max(0,gap(a,b)-a.r-b.r);
export function party(meal=0){const plus=[0,5,8][meal];return Object.entries(HERO).map(([id,[hp,ac,mv,init]])=>({id,hero:1,r:.4,hp:hp+plus,max:hp+plus,ac:ac+meal,hit:5,move:mv,init,cd:{},adv:0,st:{}}));}
export function fight(hs,kinds,bag,meal){
 const S={rounds:0,downs:0,rockHero:0,rockRex:0,bites:0};
 hs.forEach((h,i)=>{h.x=-4-R()*3;h.z=(i-1.5)*2;h.cd={};h.st={};h.adv=meal||0;h.opp=1;h.slow=0;});
 const ds=kinds.map((k,i)=>({...DINO[k],k,id:k+i,max:DINO[k].hp,x:4+R()*3,z:(i-(kinds.length-1)/2)*3,head:Math.PI,st:{},opp:1,hurt:{}}));
 const H=()=>hs.filter(h=>h.hp>0),D=()=>ds.filter(d=>d.hp>0);
 let traps=[],rocks=null,heal=S;bag.heal??=2;
 const face=(d,t)=>{d.head=Math.atan2(t.z-d.z,t.x-d.x);};
 const behind=(h,d)=>{let a=Math.abs(Math.atan2(h.z-d.z,h.x-d.x)-d.head)%(2*Math.PI);if(a>Math.PI)a=2*Math.PI-a;return a>2*Math.PI/3;};
 const hurtH=(h,n)=>{if(h.hp<=0)return;if(h.st.taunt)n=Math.ceil(n/2);h.hp-=n;if(h.hp<=0){h.hp=0;S.downs++;h.st={};}};
 const hurtD=(h,d,n,type)=>{if(d.hp<=0)return;if(type===d.weak)n=Math.round(n*1.5);if(h&&d.st.haunt&&!d.st.haunt.has(h.id)){d.st.haunt.add(h.id);n+=Math.round(roll([1,6,0])*(d.weak==='spirit'?1.5:1));}d.hp-=n;if(h){d.hurt[h.id]=(d.hurt[h.id]||0)+n;d.last=h;}};
 const atk=(a,t,adv,ac)=>{const x=d20(),y=d20(),r=adv>0?Math.max(x,y):adv<0?Math.min(x,y):x;return r===20?2:r!==1&&r+a.hit>=(ac??t.ac)?1:0;};
 const dinoHit=(d,t,dice,adv=0)=>{
  if(t.st.smoke)adv--;if(d.st.blind){adv--;d.st.blind=0;}
  const b=hs.find(h=>h.id==='borr');let v=t;if(t.st.guard&&b.hp>0&&t!==b){v=b;t.st.guard=0;}
  const c=atk(d,v,Math.sign(adv));if(c)hurtH(v,roll(dice,c));return c?v:null;};
 const hHit=(h,d,dice,type,ranged)=>{if(h.hp<=0)return 0;
  let adv=behind(h,d)?1:0;if(h.adv>0){adv=1;h.adv--;}
  if(ranged&&h.id==='ulf'&&D().some(e=>edge(e,h)<=1.5))adv--;
  const c=atk(h,d,adv);if(c)hurtD(h,d,roll(dice,c),type);return c;};
 // straight walk; returns the distance walked
 const walk=(u,p,max)=>{
  const L=Math.hypot(p.x-u.x,p.z-u.z);if(L<.05)return 0;const go=Math.min(L,max),n=Math.ceil(go/.3),sx=(p.x-u.x)/L*go/n,sz=(p.z-u.z)/L*go/n;
  const foes=u.hero?D():H().filter(h=>h.id==='borr'||h.id==='tikk');let was=foes.map(f=>edge(f,u)<=(f.reach||1.5));
  for(let i=0;i<n;i++){
   foes.forEach((f,j)=>{const ex=edge(f,{x:u.x+sx,z:u.z+sz,r:u.r})<=(f.reach||1.5);if(was[j]&&!ex&&f.opp&&f.hp>0&&u.hp>0&&!f.st.stun){f.opp=0;if(u.hero){face(f,u);dinoHit(f,u,f.opp2||DINO[f.k].opp);}else hHit(f,u,f.id==='borr'?[1,8,3]:[1,6,3],'blunt');}was[j]=ex;});
   if(u.hp<=0)return max;u.x+=sx;u.z+=sz;
   if(!u.hero){const t=traps.findIndex(t=>Math.hypot(t.x-u.x,t.z-u.z)<.5+u.r);if(t>=0){traps.splice(t,1);hurtD(null,u,roll([2,6,3]),'pierce');S.traps=(S.traps||0)+1;return max;}}
  }const m=Math.hypot(u.x,u.z);if(m>11){u.x*=11/m;u.z*=11/m;}return go;};
 const near=(u,t,range)=>{const g=gap(u,t),w=u.r+t.r+range-.1;if(g<=w)return{x:u.x,z:u.z};return{x:t.x+(u.x-t.x)/g*w,z:t.z+(u.z-t.z)/g*w};};
 const push=(d,from,m)=>{const g=gap(d,from)||1;m=d.heavy?Math.min(m,1.5):m;d.x+=(d.x-from.x)/g*m;d.z+=(d.z-from.z)/g*m;const t=traps.findIndex(t=>Math.hypot(t.x-d.x,t.z-d.z)<.5+d.r);if(!d.hero&&t>=0){traps.splice(t,1);hurtD(null,d,roll([2,6,3]),'pierce');}};
 const inRock=u=>rocks&&rocks.some(c=>Math.hypot(c.x-u.x,c.z-u.z)<2+u.r*.5);
 const use=(h,k,c)=>{h.cd[k]=c+1;},ok=(h,k)=>!(h.cd[k]>0);
 function heroTurn(h){
  for(const k in h.cd)h.cd[k]--;h.opp=1;h.st.smoke=0;if(h.id==='borr'){h.st.taunt=0;ds.forEach(d=>d.st.taunt=0);hs.forEach(o=>o.st.guard=0);}
  if(h.id==='orm'){ds.forEach(d=>d.st.haunt=null);hs.forEach(o=>o.st.smoke=0);}
  if(h.hp<=0)return;let mv=h.move*(h.slow?.5:1);h.slow=0;const dcd=meal?2:3,rex=D().find(d=>d.k==='rex');
  const safe=p=>!rocks||!rocks.some(c=>Math.hypot(c.x-p.x,c.z-p.z)<2.3);
  const leaves=R()<P.leave;
  const goTo=(t,range,wantBehind)=>{ // best free spot around the target
   let best=null;for(let i=0;i<16;i++){const a=i/16*2*Math.PI,w=t.r+h.r+range-.15,p={x:t.x+Math.cos(a)*w,z:t.z+Math.sin(a)*w,r:h.r};const c=Math.hypot(p.x-h.x,p.z-h.z);if(c>mv||(leaves&&!safe(p)))continue;const s=c-(wantBehind&&!t.hero&&behind(p,t)?6:0);if(!best||s<best.s)best={p,s};}
   if(edge(h,t)<=range&&(!leaves||safe(h))&&(!wantBehind||!best||best.s>-.5))return true;
   if(best){mv-=walk(h,best.p,mv);return h.hp>0&&edge(h,t)<=range+.1;}
   return false;};
  const leaveRock=()=>{if(!leaves||safe(h))return;let b=null;for(let i=0;i<16;i++){const a=i/16*2*Math.PI;for(const m of[2,3.5,5]){const p={x:h.x+Math.cos(a)*m,z:h.z+Math.sin(a)*m};if(m<=mv&&safe(p)&&(!b||m<b.m))b={p,m};}}if(b)mv-=walk(h,b.p,mv);};
  const bonus=()=>{ // one Bonus Action
   if(h.hp<=0)return;
   if(h.hp<h.max*.45&&bag.n>0){bag.n--;S.snacks=(S.snacks||0)+1;h.hp=Math.min(h.max,h.hp+roll([2,4,4]));return;}
   const hurt=hs.find(o=>o!==h&&o.hp>0&&o.hp<o.max*.35&&edge(o,h)<=1.5);if(hurt&&bag.n>0){bag.n--;S.snacks=(S.snacks||0)+1;hurt.hp=Math.min(hurt.max,hurt.hp+roll([2,4,4]));return;}
   const weak=H().filter(o=>o!==h).sort((a,b)=>a.hp-b.hp)[0];
   if(h.id==='borr'&&weak&&ok(h,'step')&&edge(h,weak)<=4.5){weak.st.guard=1;use(h,'step',2);}
   if(h.id==='orm'&&ok(h,'smoke')){const t=H().sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];if(edge(h,t)<=10){t.st.smoke=1;use(h,'smoke',2);}}
   if(h.id==='tikk'&&ok(h,'bait')&&rex&&rocks&&S.fallNext&&R()<P.bait){const c=rocks.find(c=>gap({...c},rex)<8);if(c){rex.st.bait={x:c.x,z:c.z};use(h,'bait',3);S.baits=(S.baits||0)+1;}}};
  // get a Downed Hero up
  const down=hs.filter(o=>o.hp<=0);const can=down.filter(o=>(o.helped||0)<(P.help??99));
  const grp=hs.filter(o=>edge(o,h)<=10&&o.hp<o.max*.5);
  if(h.id==='orm'&&bag.heal>0&&(grp.length>=2||down.some(o=>edge(o,h)<=10))){bag.heal--;hs.forEach(o=>{if(edge(o,h)<=10)o.hp=Math.min(o.max,o.hp+roll([2,6,3]));});leaveRock();return bonus();}
  if(can.length&&(h.id!=='borr'||can.length>1)){const o=can.sort((a,b)=>gap(a,h)-gap(b,h))[0];if(goTo(o,1.5)){o.hp=Math.round(o.max*.25);o.helped=(o.helped||0)+1;S.helps=(S.helps||0)+1;return bonus();}}
  const E=D();if(!E.length||h.hp<=0)return;
  const score=d=>-d.hp/20-edge(d,h)/6+({borr:'blunt',tikk:'blunt',ulf:'pierce',orm:'spirit'}[h.id]===d.weak?.7:0);
  const t=E.slice().sort((a,b)=>score(b)-score(a))[0];
  if(h.id==='ulf'){
   const close=E.filter(e=>edge(e,h)<=1.5);
   if(close.length&&ok(h,'hop')){use(h,'hop',2);const g=gap(h,close[0])||1;h.x+=(h.x-close[0].x)/g*4.5;h.z+=(h.z-close[0].z)/g*4.5;h.hopped=1;}
   else{h.hopped=0;}
   leaveRock();if(h.hp<=0)return;
   if(ok(h,'eye')&&goTo(t,5.5)){use(h,'eye',dcd);if(R()<P.qte){hurtD(h,t,roll([4,8,3]),'pierce');t.st.blind=1;}else t.st.focus=h;}
   else{const c=E.find(e=>edge(e,h)<6);if(c&&!E.some(e=>edge(e,h)<=1.5)){const g=gap(h,c);mv-=walk(h,{x:h.x+(h.x-c.x)/g*mv,z:h.z+(h.z-c.z)/g*mv},mv);}
    const inr=E.filter(e=>edge(e,h)<=18);if(inr.length>=3&&ok(h,'multi')){use(h,'multi',3);inr.forEach(e=>hHit(h,e,[1,6,2],'pierce',1));}
    else if(ok(h,'pierce')){use(h,'pierce',2);hHit(h,t,[2,10,3],'pierce',1);}else hHit(h,t,[1,10,3],'pierce',1);}
   if(!h.hopped)bonus();return;}
  if(h.id==='orm'){
   leaveRock();if(h.hp<=0)return;
   if(h.hp>h.max*.5&&ok(h,'leap')&&R()<P.smart&&goTo(t,1.5)){use(h,'leap',dcd);if(R()<P.qte){hurtD(h,t,roll([2,6,3]),'spirit');const g=gap(h,t)||1,nx=t.x-(h.x-t.x),nz=t.z-(h.z-t.z);h.x=nx;h.z=nz;face(t,h);}else h.slow=1;}
   else{const c=E.find(e=>edge(e,h)<5);if(c&&!E.some(e=>edge(e,h)<=e.reach)){const g=gap(h,c);walk(h,{x:h.x+(h.x-c.x)/g*mv,z:h.z+(h.z-c.z)/g*mv},mv);}
    else if(edge(h,t)>14)walk(h,near(h,t,13),mv);
    if(edge(h,t)<=14){if(ok(h,'haunt')){use(h,'haunt',3);if(hHit(h,t,[1,8,2],'spirit',1))t.st.haunt=new Set([h.id]);}else hHit(h,t,[1,6,2],'spirit',1);}}
   return bonus();}
  if(h.id==='borr'){
   const thr=E.filter(e=>edge(e,h)<=12);
   if(ok(h,'taunt')&&R()<P.smart&&(thr.length>=2||rex)&&h.hp>h.max*.4&&H().some(o=>o!==h&&o.hp<o.max*.6)){use(h,'taunt',3);h.st.taunt=1;thr.forEach(e=>e.st.taunt=h);leaveRock();return bonus();}
   if(goTo(t,1.5,R()<P.smart)){
    if(ok(h,'ride')){use(h,'ride',dcd);let k=0;for(;k<3;k++){if(R()<P.qte)hurtD(h,t,roll([1,6,2]),'blunt');else{hurtH(h,roll([1,6,0]));h.slow=1;break;}}if(k===3){t.st.stun=1;S.stuns=(S.stuns||0)+1;}}
    else if(ok(h,'heavy')){use(h,'heavy',2);if(hHit(h,t,[2,8,3],'blunt'))push(t,h,3);}else hHit(h,t,[1,8,3],'blunt');}
   else if(h.hp>0){leaveRock();walk(h,near(h,t,1),mv+h.move);}
   return bonus();}
  // tikk
  if(ok(h,'trap')&&traps.length<2&&edge(h,t)<=12){const v=H().sort((a,b)=>gap(a,t)-gap(b,t))[0];if(edge(v,t)>2.2||R()<.25){use(h,'trap',2);const g=gap(v,t);traps.push({x:t.x+(v.x-t.x)/g*(t.r+.9),z:t.z+(v.z-t.z)/g*(t.r+.9)});leaveRock();return bonus();}}
  if(ok(h,'snare')&&goTo(t,4.4)){use(h,'snare',dcd);if(R()<P.qte){hurtD(h,t,roll([1,6,2]),'blunt');if(R()<P.qte)push(t,{x:2*t.x-h.x,z:2*t.z-h.z},t.heavy?1.5:3);}return bonus();}
  if(goTo(t,1.5,R()<P.smart))hHit(h,t,[1,6,3],'blunt');else if(h.hp>0){leaveRock();walk(h,near(h,t,1),mv+h.move);}
  bonus();
 }
 function pick(d){
  const hh=H();if(d.st.taunt&&d.st.taunt.hp>0)return d.st.taunt;if(d.st.focus?.hp>0){const f=d.st.focus;d.st.focus=0;return f;}
  const by=hh.slice().sort((a,b)=>gap(a,d)-gap(b,d));
  if(d.k==='nn'){const r=hh.filter(h=>edge(h,d)<=d.move+d.reach).sort((a,b)=>a.hp-b.hp);return r[0]||by[0];}
  if(d.k==='cap'){if(!(d.prey?.hp>0))d.prey=by[0];return d.prey;}
  if(d.k==='hb')return d.last?.hp>0?d.last:by[0];
  const m=hh.slice().sort((a,b)=>(d.hurt[b.id]||0)-(d.hurt[a.id]||0))[0];return d.hurt[m.id]?m:by[0];}
 function fall(d){for(const h of H())if(rocks.some(c=>Math.hypot(c.x-h.x,c.z-h.z)<2)){S.rockHero++;hurtH(h,roll(DINO.rex.rocks));}
  const on=rocks.some(c=>Math.hypot(c.x-d.x,c.z-d.z)<2);rocks=null;S.fallNext=0;if(on){S.rockRex++;hurtD(null,d,2*roll(DINO.rex.rocks));}return on;}
 function dinoTurn(d,slot){
  if(d.hp<=0||!H().length)return;d.opp=1;
  const rootd=d.st.root;d.st.root=0;
  if(d.st.stun){d.st.stun=0;if(d.k==='rex'&&slot==='B'&&rocks)fall(d);d.hurt={};return;}
  let mv=rootd?0:d.move;
  if(d.st.bait){if(mv)mv-=walk(d,d.st.bait,mv);d.st.bait=0;if(d.hp<=0)return;}
  let t=pick(d);d.hurt={};
  const falling=d.k==='rex'&&slot==='B'&&rocks;
  const run0=edge(d,t);
  const baited=falling&&rocks.some(c=>Math.hypot(c.x-d.x,c.z-d.z)<2);
  if(edge(d,t)>d.reach&&mv>0&&!baited)mv-=walk(d,near(d,t,d.reach),mv);
  if(d.hp<=0)return;
  if(falling&&fall(d)){return;}if(d.hp<=0||!H().length)return;
  if(d.k==='rex'&&slot==='B'){const half=d.hp<=d.max/2;d.n=(d.n||0)+1;
   if(half||d.n%2===1){const hh=H().sort(()=>R()-.5).slice(0,half?4:3);rocks=hh.map(h=>({x:h.x,z:h.z}));S.fallNext=1;if(!(half&&P.free))return;}}
  if(t.hp<=0)t=H()[0];
  if(edge(d,t)>d.reach+.1&&d.k!=='cap'){const o=H().filter(h=>edge(h,d)<=d.reach+.1)[0];if(o)t=o;}
  if(edge(d,t)>d.reach+.1){if(!rootd)walk(d,near(d,t,d.reach),d.move);return;}
  face(d,t);S.bites++;
  if(d.k==='hb'){for(const h of H()){if(edge(h,d)>d.reach+.5)continue;let a=Math.abs(Math.atan2(h.z-d.z,h.x-d.x)-d.head)%(2*Math.PI);if(a>Math.PI)a=2*Math.PI-a;if(a<=Math.PI/2)dinoHit(d,h,d.dice);}return;}
  const gang=d.k==='nn'&&D().some(o=>o!==d&&edge(o,t)<=1.6);
  const weak=d.k==='cap'&&run0<3;
  const v=dinoHit(d,t,weak?d.opp2||DINO.cap.opp:d.dice,gang?1:0);if(v&&d.k==='cap'&&!weak)push(v,d,3);
 }
 // initiative
 let order=[...hs,...ds.filter(d=>d.k!=='rex')].map(u=>({u,i:d20()+u.init})).sort((a,b)=>b.i-a.i).map(o=>({u:o.u}));
 const rex=ds.find(d=>d.k==='rex');if(rex){const i=d20()+rex.init,p=Math.min(3,hs.filter(h=>d20()+h.init>i).length);const q=(p+2)%4;const o=[];order.forEach((e,j)=>{if(j===p)o.push({u:rex,slot:'A'});if(j===q)o.push({u:rex,slot:'B'});o.push(e);});order=o;}
 for(;S.rounds<40;){S.rounds++;for(const{u,slot}of order){if(u.hero){heroTurn(u);if(u.hp>0)for(const d of D())if(d.k==='hb'&&edge(d,u)<=1.5)hurtH(u,roll(DINO.hb.bees));}else dinoTurn(u,slot);if(!D().length){S.win=1;break;}if(!H().length){S.win=0;break;}}if(S.win!==undefined)break;}
 S.left=hs.reduce((a,h)=>a+h.hp,0)/hs.reduce((a,h)=>a+h.max,0);hs.forEach(h=>{if(h.hp<=0)h.hp=1;});return S;}
