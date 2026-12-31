// What people choose: which way is up, how much sewing, which fabric, and the
// changes they make by tapping. Run one with node choices-check.cjs levels, or all.
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{toy}=require('./toys.cjs');
const code=['geometry','viewport','surface','simplify','flatten','cut-lessons','shapes','plan','reduce','pieces','details','sewing','sewn','remold','bulges','wishes','cloth','twins','sheet','pdf','guide','pages','planner','change'].map(n=>fs.readFileSync(__dirname+'/dist/'+n+'.js','utf8')).join('\n;\n');
const app=new Function('document',code+'\n;return {average,len,sub,det,cross,dot,findUp,standUp,wayUp,nextSoft,bestPlan,levelNamed,LEVELS,CLOTHS,clothNamed,planModel,tryPlan,cutCount,sewCount,paperPieces,buildGuide,seamAt,faceSpot,guidePages:typeof guidePages==="undefined"?null:guidePages}')({getElementById:()=>null});
const {cutCount,sewCount,average}=app,work=p=>cutCount(p)+sewCount(p),papers=p=>app.paperPieces(p).length;
const spread=p=>{const s=p.mesh.strain.map(Math.abs).sort((a,b)=>a-b);return s[Math.floor(.95*s.length)]};
// How far the sewn toy lies from the opened model on average, in % of its size.
function apart(p){
 const box=l=>{const side=[0,1,2].map(k=>[Math.min(...l.map(v=>v[k])),Math.max(...l.map(v=>v[k]))]);return {mid:side.map(([a,b])=>(a+b)/2),big:Math.max(...side.map(([a,b])=>b-a))}},a=box(p.mesh.v),b=box(p.turned.v);
 const some=p.turned.v.filter((_,i)=>i%Math.ceil(p.turned.v.length/500)===0).map(v=>v.map((x,k)=>(x-b.mid[k])*a.big/b.big+a.mid[k]));
 return some.reduce((sum,v)=>sum+Math.sqrt(p.mesh.sewn.reduce((d,w)=>Math.min(d,(w[0]-v[0])**2+(w[1]-v[1])**2+(w[2]-v[2])**2),Infinity)),0)/some.length;
}
const cases={
 up(){
  // Turning a model keeps it a model, never its mirror image.
  const seen=new Set();
  for(let way=0;way<12;way++){
   const [a,b,c]=app.standUp([[1,0,0],[0,1,0],[0,0,1]],way);
   assert.equal(app.dot(app.cross(a,b),c),1,'way '+way+' mirrors the model');seen.add([a,b,c].join('/'));
   const up=[0,0,0];up[way%3]=way%6>2?-1:1;assert.deepEqual(app.standUp([up],way)[0].map(x=>x+0),[0,0,1],'way '+way+' stands on the wrong side');
  }
  assert.equal(seen.size,12,'two ways are the same');
  // Most programs save OBJ files with y up; printers use STL files with z up.
  let right=0;const names=['teddy','ragdoll','elephant','bunny','dog','whale','octopus','longneck','gingerbread','star','heart','bird','fish'];
  for(const n of names){
   const {v}=toy(n,3),high=v.map(([x,y,z])=>[x,z,-y]);
   if(app.wayUp({v:high,format:'obj'})===1)right++;assert.equal(app.wayUp({v,format:'stl'}),2,n+' as STL');
   assert.equal(app.wayUp({v:high,format:'obj',up:4}),4,'a chosen way wins');
  }
  assert(right>=names.length-1,'only '+right+' of '+names.length+' stand up');return right+' of '+names.length+' toys stand up by themselves';
 },
 attempts(){
  const t=(soften,work,more={})=>({soften,work,easy:30,gap:0,...more}),next=(tried,...a)=>app.nextSoft('medium',tried,...a);
  assert.equal(next([]),2);assert.equal(next([t(2,12)]),null,'simple enough at once');assert.equal(next([t(2,40)]),5);
  assert.equal(next([t(2,20)]),5);assert.equal(next([t(2,40),t(5,32)]),null);assert.equal(next([t(2,40),t(5,38)]),3.5,'still fussy');assert.equal(next([t(2,40),t(5,38),t(3.5,37)]),null);
  assert.equal(next([t(2,40,{rigid:true})]),null,'nothing to smooth');assert.equal(next([t(2,1020,{gap:.02}),t(5,1010,{gap:.01}),t(3.5,1010,{gap:.01})]),9,'holes');
  assert.equal(next([{soften:2,failed:'x'}]),5);assert.equal(next([],5),5,'changes keep the softness');assert.equal(next([t(5,90)],5),null);
  assert.throws(()=>app.bestPlan([{failed:'No.'}]),/No\./);return 'in the right order';
 },
 async levels(){
  const said=[];
  for(const n of ['teddy','bird']){
   const [low,mid,high]=['easy','medium','detailed'].map(level=>app.planModel(toy(n,2),{level}));
   assert(work(low)<work(mid),n+': easy takes '+work(low)+', medium '+work(mid));assert(work(high)>=work(low));
   const far=[low,mid,high].map(apart);assert(far[2]<.9*far[0],n+': detailed should come closer to the model than easy, '+far);
   for(const p of [low,mid,high]){assert.equal(p.gap,0,n+' has a hole');for(const s of p.seams)if(s.sides[1])assert(Math.abs(s.sides[0].length-s.sides[1].length)<=Math.max(.5,.015*s.sides[0].length),'seam lengths')}
   assert.deepEqual([low,mid,high].map(p=>p.level),['easy','medium','detailed']);said.push(n+' '+[low,mid,high].map((p,k)=>cutCount(p)+' pieces, off by '+far[k].toFixed(1)+'%').join(' · '));
  }
  return said.join('\n               ');
 },
 async cloth(){
  const plans=Object.fromEntries(['fleece','cotton','jersey'].map(cloth=>[cloth,app.planModel(toy('bird',2),{cloth})]));
  assert(spread(plans.cotton)<spread(plans.jersey),'cotton has to lie flatter than jersey');assert(work(plans.cotton)>=work(plans.jersey),'cotton needs at least as much shaping');
  for(const [k,c] of Object.entries(app.CLOTHS))for(const part of ['word','about','needle','buy','cut','sew'])assert(c[part]?.length>3,k+' has no '+part);
  const guide=await app.buildGuide(plans.cotton,{size:200,gap:8,cloth:'cotton',colors:{},details:{},pairs:true},'Bird'),words=JSON.stringify(guide);
  for(const text of [app.CLOTHS.cotton.cut,app.CLOTHS.cotton.sew,app.CLOTHS.cotton.buy])assert(words.includes(text),'the guide leaves out: '+text);
  assert(!words.includes(app.CLOTHS.fleece.cut));assert.match(guide.shopping.fabrics[0].word,/cotton$/);
  return Object.entries(plans).map(([k,p])=>k+' '+cutCount(p)+' pieces, stretch '+Math.round(100*spread(p))+'%').join(' · ');
 },
 async seams(){return tap('dog',({state,seams,plan,base})=>{
  const said=[];
  // Every seam between two pieces goes, or the plan says why it stays.
  for(const s of seams('join').slice(0,2)){
   const a=app.faceSpot(base.mesh,s.i),b=app.faceSpot(base.mesh,s.j),p=plan([{do:'join',a,b}]),[r]=p.wishes;
   if(r.ok)assert(work(p)<work(base),'a seam less is less work');else assert(r.why.length>20);said.push(r.ok?'removed':'kept, with a reason');
   assert.equal(p.gap,0);assert(p.mesh.strain.filter(x=>Math.abs(x)>.8).length<.03*p.mesh.strain.length,'the cloth is torn');
  }
  assert(said.includes('removed'));return said.join(', ');
 })},
 async parts(){return tap('teddy',({plan,base,tip,limbs})=>{
  const [ear]=limbs,at=tip(ear),wish={do:'merge',at};
  const p=plan([wish]);assert(p.wishes[0].ok,p.wishes[0].why);assert.equal(p.parts.length,base.parts.length-1,'one part fewer');assert.deepEqual(wish,{do:'merge',at},'wishes are not written on');
  // The same place on the left side means the same ear.
  const left=plan([{do:'merge',at:[-at[0],at[1],at[2]]}]);assert.equal(left.parts.length,p.parts.length);
  const no=plan([{do:'split',at:[0,average(base.mesh.v)[1],0]}]);if(!no.wishes[0].ok)assert(no.wishes[0].why.length>20);
  return 'an ear joins the body, '+base.parts.length+' to '+p.parts.length+' parts';
 })},
 async paper(){return tap('teddy',({plan,base,tip,limbs})=>{
  let met=0;for(const [a,b] of [[1,2],[0,1]]){const p=plan([{do:'same',a:tip(limbs[a]),b:tip(limbs[b])}]),[r]=p.wishes;if(r.ok){met++;assert(papers(p)<papers(base),'less paper to print')}else assert(r.why.length>20)}
  assert(met>0,'arm and leg can share');return 'arms and legs share paper, ears and arms do not';
 })}
};
// A planned toy with the means to tap it.
async function tap(name,test){
 const memo={},model=toy(name,2),plan=(wishes,only)=>{const tried=[],options={level:'medium',cloth:'fleece',...(wishes.length?{wishes}:{})};for(let s;(s=app.nextSoft('medium',tried,only??null))!=null;)tried.push(app.tryPlan(model,options,s,()=>{},memo));return app.bestPlan(tried)};
 const base=plan([]),{mesh}=base,state={plan:base};app.seamAt(state,'');
 const seams=kind=>{const seen=new Set(),out=[];for(const k of state.edges.keys()){const s=app.seamAt(state,k);if(s?.kind!==kind)continue;const id=[mesh.piece[s.i],mesh.piece[s.j]].sort().join();if(!seen.has(id)){seen.add(id);out.push(s)}}return out};
 const limbs=base.parts.map((p,i)=>i).filter(i=>base.parts[i].role==='limb'),mid=average(mesh.v),tip=part=>{const first=mesh.f.findIndex((_,i)=>mesh.centers[mesh.part[i]].part===part),own=mesh.f.filter((_,i)=>mesh.part[i]===mesh.part[first]).flat(),far=k=>app.len(app.sub(mesh.v[k],mid));return mesh.v[own.reduce((a,k)=>far(k)>far(a)?k:a)]};
 return test({state,seams,base,limbs,tip,plan:w=>plan(w,base.soften)});
}
const [only]=process.argv.slice(2);
if(only)Promise.resolve().then(()=>cases[only]()).then(text=>console.log('PASS '+only.padEnd(9)+text)).catch(e=>{console.error(only,e);process.exit(1)});
else{
 const todo=Object.keys(cases),next=()=>{const name=todo.shift();if(!name)return;spawn(process.execPath,[__filename,name],{stdio:'inherit'}).on('exit',code=>{if(code)process.exitCode=1;next()})};
 for(let i=0;i<Math.max(1,Math.min(4,require('node:os').cpus().length-1));i++)next();
}
