// PROTOTYPE, throwaway code (JK-14). Plays many Encounters and prints one line for each.
import {DINO,P,party,fight} from './sim.mjs';
const env=process.env,N=+env.N||700;
if(env.FREE)P.free=+env.FREE;if(env.HELP)P.help=+env.HELP;
if(env.BOSS){const [hp,ac,hit,n,s,p,rn,rp]=env.BOSS.split(',').map(Number);Object.assign(DINO.rex,{hp,ac,hit,dice:[n,s,p],rocks:[rn,6,rp]});}
const players={weak:{qte:.4,smart:.2,leave:.7,bait:.05},average:{qte:.7,smart:.6,leave:.9,bait:.35},good:{qte:.9,smart:.9,leave:1,bait:.8}};
function row(name,play){
 const t={};let left=0;
 for(let i=0;i<N;i++){const s=play();if(s.win)left+=s.left;for(const k in s)if(typeof s[k]==='number')t[k]=(t[k]||0)+s[k];}
 const avg=k=>((t[k]||0)/N).toFixed(1);
 console.log(name.padEnd(30),`won ${Math.round(100*(t.win||0)/N)}%`.padEnd(9),`health left ${Math.round(100*left/(t.win||1))}%  Downed ${avg('downs')}  rounds ${avg('rounds')}  Snacks ${avg('snacks')}  rocks on boss ${avg('rockRex')}, on Heroes ${avg('rockHero')}  stuns ${avg('stuns')}`);
}
for(const k in players){
 Object.assign(P,players[k]);
 row(`${k}: Wilds`,()=>fight(party(),['nn','nn'],{n:4}));
 row(`${k}: Lair, first`,()=>fight(party(),['nn','nn','cap'],{n:4}));
 row(`${k}: Lair, both, no rest`,()=>{const h=party(),b={n:4},a=fight(h,['nn','nn','cap'],b);if(!a.win)return a;const c=fight(h,['hb','nn','nn'],b);c.downs+=a.downs;c.snacks=(c.snacks||0)+(a.snacks||0);return c;});
 row(`${k}: boss, no Meal`,()=>fight(party(),['rex'],{n:4}));
 row(`${k}: boss, full Meal`,()=>fight(party(1),['rex'],{n:5},1));
 row(`${k}: boss, best Meal`,()=>fight(party(2),['rex'],{n:6},2));
}
