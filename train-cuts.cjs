// Learn which standard cuts suit which basic shapes, and write dist/cut-lessons.js.
//   node train-cuts.cjs measure <first> <last> <file>   measure generated shapes
//   node train-cuts.cjs write <file...>                 keep the lessons
//   node train-cuts.cjs test <file...>                  score them on shapes held back
// Every shape is generated here from a formula. No sewing pattern, model or
// drawing by anyone else is used. Every fifth shape is held back for testing.
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({console,structuredClone});
vm.runInContext(['geometry','shell','viewport','organic','surface','simplify','flatten','shapes','plan'].map(n=>fs.readFileSync(__dirname+'/dist/'+n+'.js','utf8')).join('\n;\n')+String.raw`
// Generated training shapes: a profile swept along a straight or bent spine.
function basicShape(o){
 const {size=40,wide=1,deep=1,square=2,full=0,tip=0,taper=0,waist=0,bend=0,open=0,center=false,spin=[0,0,0]}=o;
 // full: 0 is an ellipse profile, 1 a straight-sided tube. tip: radius left at the far end.
 const L=size,rw=wide*size/2,rd=deep*size/2,step=3.2,n=Math.max(6,Math.round(L*1.25/step)),m=2*Math.max(4,Math.round(Math.PI*(rw+rd)/2/step)),half=center?m/2:m;
 const radius=t=>{const y=2*t-1,e=Math.sqrt(Math.max(0,1-Math.abs(y)**(2+10*full*full)));let r=o.cone?1-(1-tip)*t:e;if(o.cone)r=Math.min(r,Math.sqrt(Math.min(1,(1-t)*14+tip)));return r*(1-taper*t)*(1-waist*Math.exp(-(((t-.5)/.16)**2)))};
 const from=open?.5*(1-Math.min(1,.55+.45*full)):0,to=open===2?1-from:1,v=[],f=[],rings=[];
 const place=(x,y,z)=>{ // bend about the across axis
  if(bend){const R=L/bend,a=y/L*bend;return [x,(R-z)*Math.sin(a),R-(R-z)*Math.cos(a)]}return [x,y,z]};
 for(let i=0;i<=n;i++){
  const c=(1-Math.cos(Math.PI*i/n))/2,t=from+(to-from)*(open===2?i/n:open?1-Math.cos(Math.PI/2*i/n):c),r=radius(t),y=L*(t-.5),end=(i===0&&!open)||(i===n&&open!==2);
  if(end||r<.012){if(i&&i<n)continue;rings.push([v.push(place(0,y,0))-1]);continue}
  const ring=[];for(let j=0;j<(center?half+1:m);j++){const a=2*Math.PI*j/m,q=(x,k)=>Math.sign(x)*Math.abs(x)**(2/square),x=center&&(j===0||j===half)?0:rw*r*q(Math.sin(a)),z=rd*r*q(Math.cos(a));ring.push(v.push(place(x,y,z))-1)}
  rings.push(ring);
 }
 for(let i=1;i<rings.length;i++){
  const a=rings[i-1],b=rings[i],k=center?half:m;
  for(let j=0;j<k;j++){const j1=center?j+1:(j+1)%m;if(a.length===1&&b.length===1)continue;if(a.length===1)f.push([a[0],b[j1],b[j]]);else if(b.length===1)f.push([a[j],a[j1],b[0]]);else f.push(...((i+j)%2?[[a[j],a[j1],b[j1]],[a[j],b[j1],b[j]]]:[[a[j],a[j1],b[j]],[a[j1],b[j1],b[j]]]))}
 }
 if(center){const t=spin[0],C=Math.cos(t),S=Math.sin(t);for(const p of v){const [x,y,z]=p;p[0]=x;p[1]=C*y-S*z;p[2]=S*y+C*z}}
 else for(let k=0;k<3;k++){const C=Math.cos(spin[k]),S=Math.sin(spin[k]),a=(k+1)%3,b=(k+2)%3;for(const p of v){const x=p[a],y=p[b];p[a]=C*x-S*y;p[b]=S*x+C*y}}
 const s=makeSurface(v,f);refineSurface(s,5);return s;
}
// Try every cut set on one shape. Returns its description and the ranking.
function lesson(s,kind,rounds=18){
 const center=kind==='center',faces=s.f.map((_,i)=>i),frame=orientFrame(s,faces,regionFrame(s,faces,center)),shape=describeRegion(s,faces,frame),context=()=>({mirrored:center});context.center=center;
 const whole=assessPanel(s,faces,{mirrored:center},{rounds:24}),scores=[];
 for(const name of CUT_NAMES){
  const set=CUT_SETS[name];if(set.kind!==kind)continue;
  const cut=cutTrial(s,placeCuts(set,frame));if(!cut)continue;
  const r=scoreCuts(cut,context,{rounds});if(r)scores.push([name,r.cost,r.worst,r.pieces]);
 }
 return {shape,whole:whole?.strain??null,scores:scores.sort((a,b)=>a[1]-b[1])};
}

// A small repeatable random source.
function dice(seed){let a=(seed*2654435761+12345)>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const FAMILIES=['ball','egg','tube','cone','bent tube','box','pear','fin','hourglass','dome'];
function randomShape(seed,center){
 const r=dice(seed),at=(a,b)=>a+(b-a)*r(),family=FAMILIES[seed%FAMILIES.length],size=at(20,44),o={family,size,center,spin:[at(-3,3),at(-3,3),at(-3,3)]};
 const open=r()<.5?1:0;
 if(family==='ball')Object.assign(o,{wide:at(.85,1.1),deep:at(.85,1.1),full:at(0,.3)});
 if(family==='egg')Object.assign(o,{wide:at(.45,.9),deep:at(.45,.9),full:at(0,.4),open});
 if(family==='tube')Object.assign(o,{wide:at(.2,.5),deep:at(.2,.5),full:at(.5,1),open:Math.floor(r()*3)});
 if(family==='cone')Object.assign(o,{cone:true,wide:at(.3,1.1),deep:at(.25,1),tip:at(.03,.5),open:1});
 if(family==='bent tube')Object.assign(o,{wide:at(.18,.38),deep:at(.18,.38),full:at(.4,1),bend:at(.6,2.6),open:Math.floor(r()*3)});
 if(family==='box')Object.assign(o,{square:at(4,9),wide:at(.4,1.1),deep:at(.4,1.1),full:at(.8,1),open});
 if(family==='pear')Object.assign(o,{wide:at(.5,1),deep:at(.5,1),taper:at(.3,.7),full:at(0,.4),open});
 if(family==='fin')Object.assign(o,{wide:at(.35,1),deep:at(.08,.25),taper:at(0,.6),full:at(0,.6),open});
 if(family==='hourglass')Object.assign(o,{wide:at(.4,.8),deep:at(.4,.8),waist:at(.25,.6),full:at(.2,.9),open});
 if(family==='dome')Object.assign(o,{wide:at(.9,1.8),deep:at(.9,1.8),open:1,full:at(0,.3)});
 return o;
}
globalThis.measureShape=seed=>['single','center'].map(kind=>{const o=randomShape(seed,kind==='center'),l=lesson(basicShape(o),kind,16);return JSON.stringify({seed,kind,family:o.family,...l,scores:l.scores.map(([k,c])=>[CUT_NAMES.filter(n=>CUT_SETS[n].kind===kind).indexOf(k),+c.toFixed(3)])})});
globalThis.suggest=(kind,shape,lessons,count)=>{const all=CUT_NAMES.filter(k=>CUT_SETS[k].kind===kind);return suggestCuts(kind,shape,count,lessons).map(k=>all.indexOf(k))};
globalThis.names=kind=>CUT_NAMES.filter(k=>CUT_SETS[k].kind===kind).map(k=>k.split(': ')[1]);`,ctx);
const [,,job,...rest]=process.argv,read=files=>files.flatMap(f=>fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)).filter(l=>l.scores.length>2),held=l=>l.seed%50>=40;
const lessonsOf=list=>{const out={};for(const kind of ['single','center'])out[kind]=list.filter(l=>l.kind===kind).map(l=>[l.shape.map(x=>+x.toFixed(2)),l.scores.map(([k,c])=>[k,Math.round(100*(c-l.scores[0][1]))]).filter(x=>x[1]<8).slice(0,7)]);return out};
if(job==='measure'){
 const [first,last,file]=rest,start=Date.now(),limit=+(process.env.SECONDS||52)*1000;let n=0;
 for(let seed=+first;seed<+last&&Date.now()-start<limit;seed++){fs.appendFileSync(file,ctx.measureShape(seed).join('\n')+'\n');n++}
 console.log(first+': '+n+' shapes');
}else if(job==='write'){
 const list=read(rest),lessons=lessonsOf(list);
 fs.writeFileSync(__dirname+'/dist/cut-lessons.js','// Made by train-cuts.cjs from generated basic shapes. Each lesson is a shape\n// description and the cut sets that suited it, with how much worse than the best.\nconst CUT_LESSONS='+JSON.stringify(lessons)+';\n');
 console.log('kept',lessons.single.length,'and',lessons.center.length,'lessons');
}else if(job==='test'){
 const list=read(rest),lessons=lessonsOf(list.filter(l=>!held(l)));
 for(const kind of ['single','center'])for(const count of [1,3,6]){
  const tests=list.filter(l=>l.kind===kind&&held(l)),all=ctx.names(kind),loss=[],fixed=[];let hit=0;
  // The rival is one fixed list of the sets that were best on average.
  const mean=all.map((_,k)=>[k,lessons[kind].reduce((a,[,b])=>a+(b.find(x=>x[0]===k)?.[1]??10),0)]).sort((a,b)=>a[1]-b[1]).slice(0,count).map(x=>x[0]);
  for(const l of tests){const cost=new Map(l.scores),best=l.scores[0][1],pick=k=>Math.min(...k.map(x=>cost.get(x)??l.scores.at(-1)[1]))-best,got=ctx.suggest(kind,l.shape,lessons,count);loss.push(pick(got));fixed.push(pick(mean));if(got.includes(l.scores[0][0]))hit++}
  const avg=a=>(100*a.reduce((x,y)=>x+y,0)/a.length).toFixed(1);
  console.log(kind,'top',count,'· held-back shapes',tests.length,'· best cut included',Math.round(100*hit/tests.length)+'%','· extra cost',avg(loss),'· same list for every shape',avg(fixed));
 }
}
