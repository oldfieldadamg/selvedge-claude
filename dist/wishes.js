// What people ask for by tapping the plush. A wish names places on the model,
// not pieces, so it still holds when the plan is made again at another level:
//   {do:'join',a,b}   no seam between these two spots of one part
//   {do:'dart',at}    no dart here
//   {do:'merge',at}   this limb belongs to what carries it
//   {do:'split',at}   what sticks out here becomes a part of its own
//   {do:'same',a,b}   these two limbs share their paper pieces
//   {do:'own',at}     this limb gets paper pieces of its own
// Every wish that cannot be met says why in plan.wishes, in the same order.
const WHY={
 join:'As one piece, this wouldn’t lie flat on the cloth, so the seam has to stay.',
 far:'These two pieces no longer touch here.',
 dart:'Without the dart, this piece wouldn’t lie flat.',
 merge:'This part is separate in the 3D model, so it has to be sewn on.',
 split:'There’s no narrow place here where a seam could go around.',
 same:'These two are shaped too differently to share a paper piece.',
 own:'This part has no twin, so it has its own paper already.'
};
const nearVertex=(s,p)=>{let best=0,gap=Infinity;for(let i=0;i<s.v.length;i++){const q=s.v[i],d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(d<gap){gap=d;best=i}}return {k:best,gap:Math.sqrt(gap)}};
const nearFace=(s,p)=>{let best=0,gap=Infinity;for(let i=0;i<s.f.length;i++){const [a,b,c]=s.f[i],x=(s.v[a][0]+s.v[b][0]+s.v[c][0])/3-p[0],y=(s.v[a][1]+s.v[b][1]+s.v[c][1])/3-p[1],z=(s.v[a][2]+s.v[b][2]+s.v[c][2])/3-p[2],d=x*x+y*y+z*z;if(d<gap){gap=d;best=i}}return best};
// Planning works on the right half, so taps on the left count for both.
const onHalf=(p,mirrored)=>mirrored?[Math.abs(p[0]),p[1],p[2]]:p;
const nearPart=(parts,p)=>parts.map((q,i)=>({i,gap:nearVertex(q.surface,p).gap})).sort((a,b)=>a.gap-b.gap)[0].i;

// Seam wishes go to the part they lie on, and to all that share its paper.
function placeWishes(plan,parts,wishes,mirrored){
 // A cut that only frees what was separate before leaves the tapped spot on the body.
 plan.wishes=wishes.map(w=>{const ok=!!w.done&&(w.do!=='split'||parts[nearPart(parts,onHalf(w.at,mirrored))].role==='limb');return {ok,why:ok?'':WHY[w.do]}});
 wishes.forEach((w,i)=>{
  if(w.do!=='join'&&w.do!=='dart')return;
  const spots=(w.do==='join'?[w.a,w.b]:[w.at]).map(p=>onHalf(p,mirrored)),part=parts[nearPart(parts,spots[0])];
  const lead=part.twin!=null?parts[part.twin]:part,back=part.twin!=null?undoMove(part.fit):p=>p,home=spots.map(back);
  for(const q of parts)if(q===lead||q.twin!=null&&parts[q.twin]===lead)(q.surface.wishes||=[]).push({do:w.do,spots:q===lead?home:home.map(q.follow),tell:ok=>{plan.wishes[i]={ok,why:ok?'':WHY[w.do]}}});
 });
}
const undoMove=({m,t})=>q=>{const d=sub(q,t);return [0,1,2].map(k=>m[0][k]*d[0]+m[1][k]*d[1]+m[2][k]*d[2])};
// Runs when a part has its panels. A joined piece may stretch more than the
// planner would have allowed, but it must still lie flat without folding over.
function obeySeams(s,context){
 const flat=faces=>{const r=assessPanel(s,faces,context,{rounds:40});return !!r&&!r.broken&&!r.knots&&!(r.flat.flips>.004)&&r.strain<.75},own=l=>{const out=[];s.panel.forEach((x,i)=>{if(x===l)out.push(i)});return out};
 for(const w of s.wishes||[]){
  if(w.do==='dart'){
   // The dart nearest to the tap, with everything joined to it.
   const ends=k=>[Math.floor(k/EDGE),k%EDGE],far=k=>{const [a,b]=ends(k).map(i=>s.v[i]);return len(sub(average([a,b]),w.spots[0]))},all=[...(s.slits||[])];
   if(!all.length){w.tell(true);continue}
   const line=new Set([all.reduce((a,k)=>far(k)<far(a)?k:a)]);
   for(let grew=true;grew;){grew=false;const on=new Set([...line].flatMap(ends));for(const k of all)if(!line.has(k)&&ends(k).some(x=>on.has(x))){line.add(k);grew=true}}
   if(Math.min(...[...line].map(far))>12){w.tell(true);continue}
   const kept=s.slits;s.slits=new Set(all.filter(k=>!line.has(k)));
   const ok=flat(own(s.panel[nearFace(s,w.spots[0])]));if(!ok)s.slits=kept;w.tell(ok);continue;
  }
  const [a,b]=w.spots.map(p=>nearFace(s,p)),p=s.panel[a],q=s.panel[b];
  if(p===q){w.tell(true);continue}
  const mine=own(p),other=own(q),both=[...mine,...other].sort((x,y)=>x-y),ok=flat(both);w.tell(ok);if(!ok)continue;
  // One piece is one cloth: the larger side decides.
  const big=areaOf(s,mine)>=areaOf(s,other)?a:b,label=s.label[big],zone=s.zone?.[big];
  for(const i of both){s.panel[i]=p;if(s.ink[i]<0)s.label[i]=label;if(s.zone)s.zone[i]=zone}
 }
}
