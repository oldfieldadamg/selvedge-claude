// Printed toy patterns draw one leg and say "cut eight". Two lessons from them:
// limbs that look alike share one shape, and a limb whose two halves nearly
// mirror each other is made exactly even, so one paper piece serves both halves.
// Differences this small vanish in stuffed cloth anyway.
const ALIKE=.8,APART=2.1; // mean and 95% distance, in hundredths of the toy

// Points spread evenly over some faces.
function spreadPoints(s,faces,count){
 const total=areaOf(s,faces),out=[];let run=0,next=total/count/2;
 for(const i of faces){run+=triangleArea(s,i);if(run>=next){out.push({p:average(s.f[i].map(k=>s.v[k])),i});while(next<=run)next+=total/count}}
 return out;
}
// How far points lie from a surface: the mean and the 95% distance.
function farFrom(find,points){
 const d=points.map(p=>Math.sqrt(find(p,14).d)).sort((a,b)=>a-b);
 return {mean:d.reduce((a,b)=>a+b,0)/d.length,most:d[Math.floor(.95*d.length)]};
}
const moveBy=(m,t)=>p=>[dot(m[0],p)+t[0],dot(m[1],p)+t[1],dot(m[2],p)+t[2]];
// The turn and shift that bring points p onto their partners q (Horn's method).
function bestTurn(p,q){
 const a=average(p),b=average(q),m=[[0,0,0],[0,0,0],[0,0,0]];
 p.forEach((x,i)=>{for(let r=0;r<3;r++)for(let c=0;c<3;c++)m[r][c]+=(x[r]-a[r])*(q[i][c]-b[c])});
 const [[xx,xy,xz],[yx,yy,yz],[zx,zy,zz]]=m,n=[[xx+yy+zz,yz-zy,zx-xz,xy-yx],[yz-zy,xx-yy-zz,xy+yx,zx+xz],[zx-xz,xy+yx,yy-xx-zz,yz+zy],[xy-yx,zx+xz,yz+zy,zz-xx-yy]];
 const lift=Math.sqrt(m.flat().reduce((s,x)=>s+x*x,0))*1.8+1e-9;let w=[1,.01,.01,.01];
 for(let r=0;r<90;r++){const o=n.map((row,i)=>row.reduce((s,x,j)=>s+x*w[j],lift*w[i])),l=Math.hypot(...o);w=o.map(x=>x/l)}
 const [s,x,y,z]=w,turn=[[1-2*(y*y+z*z),2*(x*y-s*z),2*(x*z+s*y)],[2*(x*y+s*z),1-2*(x*x+z*z),2*(y*z-s*x)],[2*(x*z-s*y),2*(y*z+s*x),1-2*(x*x+y*y)]];
 return {m:turn,t:b.map((v,k)=>v-dot(turn[k],a))};
}
// Slide a rough match into place against the nearest cloth.
function settle(points,find,faces,v,start,rounds){
 let at=start;
 for(let r=0;r<rounds;r++){
  const from=[],to=[];
  for(const p of points){const h=find(moveBy(at.m,at.t)(p),14);if(h.face<0)continue;const [a,b,c]=faces[h.face].map(k=>v[k]);from.push(p);to.push(a.map((x,k)=>x+h.u*(b[k]-x)+h.w*(c[k]-x)))}
  if(from.length<.7*points.length)return null;
  at=bestTurn(from,to);
 }
 return at;
}
// Where a part is held, and which way it points.
function reachOf(s){
 const rim=[...new Set(boundaryEdges(s).flat())].map(k=>s.v[k]),points=spreadPoints(s,s.f.map((_,i)=>i),150).map(x=>x.p),middle=average(points);
 if(!rim.length)return {points,base:middle,ways:(a=>[a,a.map(x=>-x)])(principalAxis(points).axis)};
 const base=average(rim);return {points,base,ways:[unit3(sub(middle,base))]};
}
// Carry shape a onto shape b: a turn, a shift and perhaps a reflection.
function matchShapes(a,b,ease=1){
 const size=s=>areaOf(s,s.f.map((_,i)=>i)),ratio=size(a)/size(b);if(Math.abs(Math.log(ratio))>.15*ease)return null;
 const A=reachOf(a),B=reachOf(b),find=surfaceFinder(b.v,b.f,3),few=A.points.filter((_,i)=>i%4===0),tries=[],basis=w=>{const x=unit3(cross(w,Math.abs(w[2])<.8?[0,0,1]:[1,0,0]));return [w,x,cross(w,x)]};
 for(const flip of [false,true]){
  const mine=p=>flip?[-p[0],p[1],p[2]]:p,points=few.map(mine),base=mine(A.base),[w,x,y]=basis(mine(A.ways[0]));
  for(const way of B.ways){
   const [W,X,Y]=basis(way);
   for(let q=0;q<24;q++){
    const c=Math.cos(q*Math.PI/12),s=Math.sin(q*Math.PI/12),X2=X.map((v,k)=>c*v+s*Y[k]),Y2=Y.map((v,k)=>c*v-s*X[k]),m=[0,1,2].map(r=>[0,1,2].map(k=>W[r]*w[k]+X2[r]*x[k]+Y2[r]*y[k])),t=B.base.map((v,r)=>v-dot(m[r],base));
    tries.push({flip,m,t,far:farFrom(find,points.map(moveBy(m,t))).mean});
   }
  }
 }
 let best=null;
 for(const o of tries.sort((p,q)=>p.far-q.far).slice(0,4)){
  const points=A.points.map(p=>o.flip?[-p[0],p[1],p[2]]:p),at=settle(points,find,b.f,b.v,o,14);if(!at)continue;
  const m=at.m.map(r=>o.flip?[-r[0],r[1],r[2]]:r),move=moveBy(m,at.t),there=farFrom(find,A.points.map(move));
  if(!best||there.mean<best.there.mean)best={flip:o.flip,move,there,m,t:at.t};
 }
 if(!best||best.there.mean>ALIKE*ease||best.there.most>APART*ease)return null;
 // And back: nothing on b may stick out where a has nothing.
 const back=surfaceFinder(a.v.map(best.move),a.f,3),here=farFrom(back,B.points);
 return here.mean>ALIKE*ease||here.most>APART*ease?null:{...best,back};
}
// The same cloth in the same places, and no drawing that only one of them has.
function sameCloth(a,b,faces,find,move){
 const list=spreadPoints(a,faces,160),drawn=s=>x=>x>=0&&s.ink[x]>=0?1:0;let same=0,ink=0;
 for(const {p,i} of list){const j=find(move(p),14).face;if(j<0)continue;if(a.label[i]===b.label[j])same++;if(drawn(a)(i)!==drawn(b)(j))ink++}
 return same>.93*list.length&&ink<.03*list.length;
}
const FACE_NOTES=['src','bc','tag','label','ink','zone','panel'];
// Panelling rounds a limb and moves its colors a little, so limbs are compared
// as they were before it.
const asFound=s=>({v:s.v.slice(),f:s.f.map(t=>t.slice()),label:s.label.slice(),ink:s.ink.slice(),limb:s.limb});
// Which paired limbs look alike: each follows the first one of its kind. People
// may ask for two that differ a little to be made the same, or for one of its own.
function findTwins(parts,wishes=[],mirrored=true){
 const at=p=>nearPart(parts,onHalf(p,mirrored)),alone=new Set(),pairs=[];
 for(const w of wishes){if(w.do==='own'){alone.add(at(w.at));w.done=true}if(w.do==='same')pairs.push({w,i:at(w.a),j:at(w.b)})}
 parts.forEach((part,i)=>{
  if(!i||!part.pair||part.flat)return;
  if(part.role==='shell')mainCloth(part.surface);
  part.found=asFound(part.surface);const find=surfaceFinder(part.surface.v,part.surface.f,3);
  for(let j=1;j<i;j++){
   const lead=parts[j],asked=pairs.find(q=>q.i===i&&q.j===j||q.i===j&&q.j===i);if(!lead.found||lead.twin!=null||lead.role!==part.role||!asked&&(alone.has(i)||alone.has(j)))continue;
   const fit=matchShapes(lead.found,part.found,asked?2.6:1);if(!fit||!asked&&!sameCloth(lead.found,part.found,lead.found.f.map((_,k)=>k),find,fit.move))continue;
   part.twin=j;part.follow=fit.move;part.fit=fit;return;
  }
 });
 const root=i=>parts[i].twin??i;for(const {w,i,j} of pairs)w.done=i!==j&&root(i)===root(j);
}
// The same cut surface in another place.
function moveSurface(s,move,flip){
 const turn=t=>flip?[t[0],t[2],t[1]]:t;
 return {...s,v:s.v.map(move),f:s.f.map(turn),bc:s.bc.map(turn),limb:s.limb&&{...s.limb,point:move(s.limb.point)}};
}
// One paper leg for every leg that looks like it, taken from the one that cuts
// into the fewest pieces.
function shapeTwins(parts,i,shape){
 const lead=parts[i],count=p=>new Set(p.surface.panel).size,group=parts.filter(p=>p.twin===i);let best=lead;
 shape(lead);
 for(const p of group.slice(0,2)){if(count(best)<=2)break;shape(p);if(count(p)<count(best))best=p}
 if(best!==lead){
  const {m,t,flip}=best.fit,back=q=>{const d=sub(q,t);return [0,1,2].map(k=>m[0][k]*d[0]+m[1][k]*d[1]+m[2][k]*d[2])};
  lead.surface=moveSurface(best.surface,back,flip);lead.context=best.context;lead.halves=best.halves;lead.flip=best.flip;lead.goal=lead.found;
 }
 for(const p of group){p.goal=p.found;p.surface=moveSurface(lead.surface,p.follow,p.fit.flip);p.context=lead.context;p.halves=undefined}
}
// The plane that nearly mirrors a limb onto itself, if it has one.
function evenPlane(s,axis){
 const points=spreadPoints(s,s.f.map((_,i)=>i),160).map(x=>x.p),few=points.filter((_,i)=>i%2),find=surfaceFinder(s.v,s.f,3),middle=average(points);
 const a=unit3(cross(axis,Math.abs(axis[0])<.8?[1,0,0]:[0,1,0])),b=cross(axis,a),way=([turn,tilt])=>unit3(axis.map((x,k)=>Math.sin(tilt)*x+Math.cos(tilt)*(Math.cos(turn)*a[k]+Math.sin(turn)*b[k])));
 const over=(n,level)=>p=>{const d=2*(dot(p,n)-level);return p.map((x,k)=>x-d*n[k])},rate=(q,list)=>{const n=way(q);return farFrom(find,list.map(over(n,dot(middle,n)+q[2])))};
 const starts=Array.from({length:12},(_,i)=>[Math.PI*i/12,0,0]).map(q=>({q,far:rate(q,few).mean})).sort((x,y)=>x.far-y.far).slice(0,2);let best=null;
 for(const one of starts){
  let {q,far}=one;
  for(let step=[.12,.12,.8],r=0;r<5;r++,step=step.map(x=>x/2))for(let k=0;k<3;k++)for(const d of [1,-1]){const next=q.slice();next[k]+=d*step[k];const f=rate(next,few).mean;if(f<far){q=next;far=f}}
  if(!best||far<best.far)best={q,far};
 }
 const end=rate(best.q,points);if(end.mean>1.6*ALIKE||end.most>1.6*APART)return null;
 const n=way(best.q);return {n,level:dot(middle,n)+best.q[2]};
}
// Halves that nearly mirror each other become exact mirror images.
function evenHalves(part){
 const s=part.surface;if(part.mirrored||part.flat||!s.panel)return false;
 const size=new Map();s.panel.forEach((l,i)=>size.set(l,(size.get(l)||0)+triangleArea(s,i)));if(size.size<2||size.size%2)return false;
 // The seam between the two largest pieces that touch lies in the plane.
 const edges=edgeFaces(s),shared=new Map();
 for(const [k,l] of edges)if(l.length===2&&s.panel[l[0]]!==s.panel[l[1]]&&s.label[l[0]]===s.label[l[1]]){const id=[s.panel[l[0]],s.panel[l[1]]].sort((x,y)=>x-y).join('/');if(!shared.has(id))shared.set(id,new Set());shared.get(id).add(Math.floor(k/EDGE)).add(k%EDGE)}
 const top=[...shared].filter(x=>x[1].size>7).sort((a,b)=>Math.min(...b[0].split('/').map(l=>size.get(+l)))-Math.min(...a[0].split('/').map(l=>size.get(+l))))[0];if(!top)return false;
 const seam=[...top[1]].map(k=>s.v[k]),center=average(seam),spread=[[0,0,0],[0,0,0],[0,0,0]];
 for(const p of seam)for(let r=0;r<3;r++)for(let c=0;c<3;c++)spread[r][c]+=(p[r]-center[r])*(p[c]-center[c]);
 // Least spread is across the plane: power steps on what is left of the trace.
 const trace=spread[0][0]+spread[1][1]+spread[2][2];let n=[.31,.52,.79];for(let r=0;r<200;r++)n=unit3(n.map((x,k)=>trace*x-dot(spread[k],n)));
 const level=dot(center,n),off=k=>dot(s.v[k],n)-level;if([...top[1]].some(k=>Math.abs(off(k))>1.1))return false;
 const lean=new Map();s.f.forEach((t,i)=>{const l=s.panel[i];lean.set(l,(lean.get(l)||0)+triangleArea(s,i)*(off(t[0])+off(t[1])+off(t[2]))/3)});
 if([...lean.values()].filter(x=>x>0).length*2!==lean.size)return false;
 const near=[],far=[];for(let i=0;i<s.f.length;i++){const up=lean.get(s.panel[i])>0;if(s.f[i].some(k=>up?off(k)<-1.1:off(k)>1.1))return false;(up?near:far).push(i)}
 const ratio=areaOf(s,near)/areaOf(s,far);if(ratio<.86||ratio>1.16)return false;
 const over=p=>{const d=2*(dot(p,n)-level);return p.map((x,k)=>x-d*n[k])},image=s.v.map(over),other=surfaceFinder(image,far.map(i=>s.f[i]),3),mine=surfaceFinder(image,near.map(i=>s.f[i]),3);
 const one=farFrom(other,spreadPoints(s,near,150).map(x=>x.p)),two=farFrom(mine,spreadPoints(s,far,150).map(x=>x.p));
 // Each half gives way by half of the difference, so more may differ here.
 if(Math.max(one.mean,two.mean)>1.6*ALIKE||Math.max(one.most,two.most)>1.6*APART)return false;
 if(!sameCloth(s,{label:far.map(i=>s.label[i]),ink:far.map(i=>s.ink[i])},near,other,p=>p))return false;
 // Rebuild from the near half: halfway to its image, then reflected.
 const own=new Set(near.flatMap(i=>s.f[i])),flat=new Set();for(const i of far)for(const k of s.f[i])if(own.has(k))flat.add(k);
 const v=[],at=new Map(),to=new Map();
 for(const k of own){
  let p=s.v[k];
  if(flat.has(k)){const d=off(k);p=p.map((x,j)=>x-d*n[j])}
  else{const h=other(p,6);if(h.face>=0){const [a,b,c]=s.f[far[h.face]].map(q=>image[q]);p=p.map((x,j)=>(x+a[j]+h.u*(b[j]-a[j])+h.w*(c[j]-a[j]))/2);if(dot(p,n)<level+.02)p=p.map((x,j)=>x+(level+.02-dot(p,n))*n[j])}}
  at.set(k,v.length);v.push(p);
 }
 for(const k of own)if(flat.has(k))to.set(k,at.get(k));else{to.set(k,v.length);v.push(over(v[at.get(k)]))}
 const f=near.map(i=>s.f[i].map(k=>at.get(k))).concat(near.map(i=>[0,2,1].map(q=>to.get(s.f[i][q])))),next={...s,v,f},most=Math.max(...s.panel)+1;
 for(const name of FACE_NOTES)if(s[name])next[name]=[...near,...near].map((i,q)=>name==='bc'&&q>=near.length?[0,2,1].map(k=>s.bc[i][k]):name==='panel'&&q>=near.length?s.panel[i]+most:s[name][i]);
 if(s.slits?.size){next.slits=new Set();for(const k of s.slits){const a=Math.floor(k/EDGE),b=k%EDGE;if(own.has(a)&&own.has(b))for(const m of [at,to])next.slits.add(edgeId(m.get(a),m.get(b)))}}
 delete next.from;part.goal=s;part.surface=next;part.halves=most;part.flip=new Map([...at].map(([k,i])=>[i,to.get(k)]));part.context={mirrored:false,small:part.context?.small};
 return true;
}
// A cuff or a sole lies on both halves of a limb. Its two seams mirror each
// other, so they share one number and one step, sewn twice.
function joinHalves(plan,part,own){
 const keys=new Map();for(const p of own)for(const r of p.runs)if(r.seam){if(!keys.has(r.seam))keys.set(r.seam,new Set());for(const k of r.keys)keys.get(r.seam).add(k)}
 const sides=s=>s.sides.map(x=>own.find(p=>p.id===x.piece).panel>=part.halves),near=[...keys.keys()].filter(s=>sides(s).every(x=>!x)),far=[...keys.keys()].filter(s=>sides(s).every(Boolean)),alias=new Map();
 for(const s of near){
  const image=[...keys.get(s)].map(k=>edgeId(part.flip.get(Math.floor(k/EDGE)),part.flip.get(k%EDGE))),twin=far.find(t=>keys.get(t).size===image.length&&image.every(k=>keys.get(t).has(k)));
  if(!twin)return;alias.set(twin,s);
 }
 if(alias.size!==far.length||!far.length)return;
 for(const p of own)for(const r of p.runs)if(alias.has(r.seam))r.seam=alias.get(r.seam);
 for(const s of near)s.twice=true;
 part.alias=new Map([...alias].map(([t,s])=>[t.name,s]));plan.seams=plan.seams.filter(s=>!alias.has(s));
}
// Say which pieces are cut from another piece's paper: `like` is its number.
function shareTemplates(plan){
 // Marks that only one of two pieces carries need a paper piece of their own.
 // A flipped half also needs the same seams, as it carries the same numbers.
 const told=p=>[p.sockets.length,(p.spots||[]).length,p.marks.length].join('/'),joins=p=>p.runs.filter(r=>r.seam).map(r=>r.seam.name).sort().join();
 plan.parts.forEach((part,i)=>{
  const own=plan.pieces.filter(p=>p.part===i);
  if(part.twin!=null){
   const lead=plan.pieces.filter(p=>p.part===part.twin),match=own.map(p=>lead.find(q=>q.panel===p.panel));
   const seams=own.flatMap(p=>p.runs.filter(r=>r.seam)).map(r=>[r,(name=>plan.seams.find(x=>x.name===name)||plan.parts[part.twin].alias?.get(name))(part.twin+':'+r.seam.name.split(':')[1])]);
   part.shared=match.every((q,k)=>q&&told(q)===told(own[k]))&&seams.every(x=>x[1]);if(!part.shared)return;
   own.forEach((p,k)=>{p.like=match[k].like??match[k].id});
   // One set of steps and seam numbers serves all of them.
   plan.seams=plan.seams.filter(x=>x.part!==i);for(const [r,seam] of seams)r.seam=seam;
  }else if(part.halves){
   if(own.every(p=>p.panel<part.halves||(q=>q&&told(q)===told(p))(own.find(q=>q.panel===p.panel-part.halves))))joinHalves(plan,part,own);
   for(const p of own)if(p.panel>=part.halves){const q=own.find(q=>q.panel===p.panel-part.halves);if(q&&told(q)===told(p)&&joins(q)===joins(p))p.like=q.id}
  }
  // Both halves from one paper piece: such a limb is its own mirror image.
  part.even=!!part.halves&&own.every(p=>p.panel<part.halves||p.like!=null);
 });
}
// Legs cut from one paper leg are simply legs, wherever they go.
function nameTwins(plan){
 plan.parts.forEach((lead,j)=>{
  const all=[lead,...plan.parts.filter(p=>p.shared&&p.twin===j)];if(all.length<2)return;
  const bare=[...new Set(all.map(p=>p.name.replace(/ \d+$/,'')))],last=[...new Set(bare.map(n=>n.split(' ').at(-1).toLowerCase()))];
  const name=/^Add-on/.test(lead.name)?lead.name:bare.length===1?bare[0]:last.length===1?last[0][0].toUpperCase()+last[0].slice(1):bare.join(' and ').replace(/ and (.)/g,(_,c)=>' and '+c.toLowerCase());
  for(const p of all){p.name=name;p.make=2*all.length}
 });
}
const countWord=n=>['none','one','two','three','four','five','six','seven','eight','nine','ten'][n]||String(n);
// The number of the paper that piece i is cut from.
const paperOf=(plan,i)=>plan.pieces[i]?.like??i;
// Pieces that need paper of their own, and how often each is cut in all.
const paperPieces=plan=>plan.pieces.filter(p=>p.like==null);
const cutTimes=(plan,p)=>plan.pieces.reduce((n,q)=>n+(q===p||q.like===p.id?q.copies:0),0);
