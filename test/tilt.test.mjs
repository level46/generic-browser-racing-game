// node test/tilt.test.mjs [track,..] [help,..] [rider|lazy|none]: a rider with a stick; reports sudden or repeated leaning that the rider did not ask for
import { readFileSync } from 'node:fs';const D=new URL('../',import.meta.url).href;
const {Track,wrapAngle}=await import(D+'src/track.js'),{MODELS}=await import(D+'src/cars.js'),{Race}=await import(D+'src/race.js');
const [,,ids='track12,track04',aidsL='2',only]=process.argv;let bad=0;
for(const how of only?[only]:['rider','lazy'])
for(const id of ids.split(',')){const t=new Track(JSON.parse(readFileSync(new URL(`data/${id}.json`,D))));for(const aids of aidsL.split(',').map(Number)){
 const r=new Race(t,MODELS.bike01,{mode:'trial',aids,arcade:true,rng:()=>.5}),c=r.player.car,Q=[];let seed=5;const rnd=()=>(seed=seed*16807%2147483647)/2147483647-.5;let x=0,noise=0,pb=c.bank,pr=0,f=0,flips=0,falls=0,ext=c.bank,dir=0;const ev=[],wob={};
 while(r.time<120&&c.lap<2){const look=8+c.u*.5,j=t.at(c.i+Math.round(look/t.ds)),dx=t.lx[j]-c.x,dz=t.lz[j]-c.z,al=wrapAngle(Math.atan2(dz,dx)-c.th),k=2*Math.sin(al)/Math.hypot(dx,dz);
  const v=r.guide.v[t.at(c.i+Math.round((4+c.u*.15)/t.ds))]*.93;Q.push([c.leanFor(k,c.u),c.u>v+2,c.u<v]);const[w,b,g]=Q.length>12?Q.shift():[0,false,true];
  if(f%12===0)noise=rnd()*.2;const want=how==='none'?0:how==='lazy'?Math.round(w*1.5)/1.5:w+noise;x+=Math.max(-.08,Math.min(.08,want-x));r.input.steer=x;r.input.throttle=g&&!b?1:0;r.input.brake=b&&aids<2?.8:0;const was=c.down>0;r.update(1/60);f++;if(c.down>0&&!was){falls++;ev.push([r.time.toFixed(1),'FALL',t.corner(c.i),'off',c.off.toFixed(1),'bank',c.bank.toFixed(2)].join(' '))}
  if(c.down>0){pb=ext=c.bank;continue}const rate=(c.bank-pb)*60,acc=Math.abs(rate-pr);if(acc>1.6)ev.push([r.time.toFixed(2),'jerk',acc.toFixed(1),'bank',c.bank.toFixed(2),'u',c.u.toFixed(0),'off',(c.off/t.hw).toFixed(2),'in',x.toFixed(2)].join(' '));
  if(dir>=0){if(c.bank>ext)ext=c.bank;else if(ext-c.bank>.12){flips++;dir=-1;ext=c.bank;const s=Math.floor(r.time/3)*3;wob[s]=(wob[s]??0)+1}}if(dir<0){if(c.bank<ext)ext=c.bank;else if(c.bank-ext>.12){flips++;dir=1;ext=c.bank;const s=Math.floor(r.time/3)*3;wob[s]=(wob[s]??0)+1}}
  pb=c.bank;pr=rate}
 const no=falls||ev.length>1||flips/r.time*60>50;if(no)bad++;console.log(`${no?'BAD':' ok'} ${id} aids ${aids} ${how}: time ${r.time.toFixed(0)} turnarounds of lean ${flips} (${(flips/r.time*60).toFixed(0)}/min) falls ${falls} jerks ${ev.length}`,'worst 3 s:',Object.entries(wob).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([a,b])=>`@${a}:${b}`).join(' '));if(ev.length)console.log(ev.slice(0,7).join('\n'))}}
if(bad){console.error(bad,'problem(s)');process.exit(1)}
