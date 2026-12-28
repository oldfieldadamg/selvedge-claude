// Sewing plan: one shared surface, divided by color changes, limb attachments
// and shaping seams. Each seam is created once and used by both neighbours.
// Lengths inside the planner are relative: the longest model axis is 100 units.
const PITCH=2.8;
function labColor([r,g,b]){
 const [x,y,z]=[r,g,b].map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});
 const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
 const X=f((.4124*x+.3576*y+.1805*z)/.95047),Y=f(.2126*x+.7152*y+.0722*z),Z=f((.0193*x+.1192*y+.9505*z)/1.08883);
 return [116*Y-16,500*(X-Y),200*(Y-Z)];
}
const colorGap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const hexColor=rgb=>'#'+rgb.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
function surfaceColor(surfaces,src,bary){
 const m=surfaces?.[src];
 if(!m)return null;
 if(!m.image||!m.coords)return m.color;
 let x=0,y=0;
 for(let k=0;k<3;k++){x+=bary[k]*m.coords[k][0];y+=bary[k]*m.coords[k][1]}
 const {image,sampler}=m,w=image.width,h=image.height;
 const at=4*(Math.min(w-1,Math.floor(wrapUV(x,sampler?.wrapS)*w))+w*Math.min(h-1,Math.floor(wrapUV(y,sampler?.wrapT)*h)));
 return [0,1,2].map(k=>image.data[at+k]*m.color[k]/255);
}
const middle=bc=>[0,1,2].map(k=>(bc[0][k]+bc[1][k]+bc[2][k])/3);

// ---- Symmetry -------------------------------------------------------------
function findMirror(model,preferred='auto'){
 const lo=[0,1,2].map(k=>Math.min(...model.v.map(p=>p[k]))),hi=[0,1,2].map(k=>Math.max(...model.v.map(p=>p[k])));
 const size=Math.max(...hi.map((x,k)=>x-lo[k])),cell=size*.01,center=lo.map((x,k)=>(x+hi[k])/2);
 const grid=new Map(),name=p=>p.map(x=>Math.floor(x/cell)).join();
 for(const p of model.v){const k=name(p);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)}
 const score=axis=>{
  let hit=0;
  for(const p of model.v){
   const q=p.map((x,k)=>k===axis?2*center[k]-x:x),c=q.map(x=>Math.floor(x/cell));
   let found=false;
   for(let i=-1;i<2&&!found;i++)for(let j=-1;j<2&&!found;j++)for(let k=-1;k<2&&!found;k++)
    found=(grid.get([c[0]+i,c[1]+j,c[2]+k].join())||[]).some(r=>len(sub(r,q))<cell*.5);
   if(found)hit++;
  }
  return hit/model.v.length;
 };
 const scores=[0,1,2].map(score);
 let axis=preferred==='auto'?scores.indexOf(Math.max(...scores)):Number(preferred);
 const match=scores[axis]??0;
 if(preferred==='none'||match<.9)axis=-1;
 return {axis,match,center,size,scores};
}

// ---- Color regions --------------------------------------------------------
function readColors(s,surfaces,palette){
 const colors=s.f.map((_,i)=>s.src[i]<0?null:surfaceColor(surfaces,s.src[i],middle(s.bc[i])));
 const bins=new Map();
 colors.forEach((c,i)=>{
  if(!c)return;
  const k=c.map(x=>x>>3).join(),e=bins.get(k)||{area:0,sum:[0,0,0]},a=triangleArea(s,i);
  e.area+=a;for(let j=0;j<3;j++)e.sum[j]+=a*c[j];
  bins.set(k,e);
 });
 for(const e of [...bins.values()].sort((a,b)=>b.area-a.area)){
  const rgb=e.sum.map(x=>x/e.area),lab=labColor(rgb);
  let hit=null,gap=13;
  for(const p of palette){const d=colorGap(p.lab,lab);if(d<gap){gap=d;hit=p}}
  if(hit)hit.area+=e.area;
  else palette.push({rgb,lab,area:e.area,id:palette.length});
 }
 return colors;
}
function nearestColor(palette,rgb){
 const lab=labColor(rgb);let best=0,gap=Infinity;
 for(const p of palette){const d=colorGap(p.lab,lab);if(d<gap){gap=d;best=p.id}}
 return best;
}
// Separate fabric areas from drawn details, and dissolve ink outlines.
function colorRegions(s,colors,palette,total,overrides={}){
 const labels=colors.map(c=>c?nearestColor(palette,c):-1);
 const around=vertexFaces(s);
 const {patch,groups,near}=facePatches(s,labels);
 const rim=new Set();
 for(const [k,list] of edgeFaces(s))if(list.length===2&&patch[list[0]]!==patch[list[1]]){rim.add(Math.floor(k/EDGE));rim.add(k%EDGE)}
 if(!rim.size)return {fabric:labels,details:[],group:s.f.map(()=>-1)};
 const depth=geodesic(s,rim,around);
 const describe=faces=>{
  let area=0;const c=[0,0,0],n=[0,0,0];
  const data=faces.map(i=>{
   const [p,q,r]=s.f[i].map(k=>s.v[k]),x=cross(sub(q,p),sub(r,p)),a=len(x)/2,m=[0,1,2].map(k=>(p[k]+q[k]+r[k])/3);
   area+=a;for(let k=0;k<3;k++){c[k]+=a*m[k];n[k]+=x[k]/2}
   return {x,m};
  });
  for(let k=0;k<3;k++)c[k]/=area;
  let outward=0;for(const {x,m} of data)outward+=dot(sub(m,c),x)/2;
  // On half a symmetric part the sideways component cancels.
  const spread=Math.hypot(faces.some(i=>s.f[i].some(k=>s.v[k][0]===0))?0:n[0],n[1],n[2])/area;
  const reach=Math.max(...faces.flatMap(i=>s.f[i].map(k=>depth[k])));
  return {area,center:c,spread,outward,reach};
 };
 const info=groups.map(describe);
 const isPanel=info.map((g,i)=>{
  if(labels[groups[i][0]]<0)return false;
  if(g.reach<1.1)return false;
  if(g.area>.035*total)return true;
  return g.area>.004*total&&g.spread<.55&&g.outward>0;
 });
 if(!isPanel.some(Boolean))isPanel[info.reduce((a,g,i)=>g.area>info[a].area?i:a,0)]=true;
 // Join touching non-fabric patches: an eye is one detail, not four colors.
 const loose=facePatches(s,s.f.map(()=>0),i=>!isPanel[patch[i]]);
 const details=[],group=s.f.map(()=>-1);
 for(const faces of loose.groups){
  const neighbours=new Set();
  for(const i of faces)for(const j of near[i])if(isPanel[patch[j]])neighbours.add(patch[j]);
  const inks=new Map();
  for(const i of faces)if(labels[i]>=0)inks.set(labels[i],(inks.get(labels[i])||0)+triangleArea(s,i));
  const d=describe(faces),fabrics=new Set([...neighbours].map(p=>labels[groups[p][0]]));
  const solid=Math.max(...faces.map(i=>info[patch[i]].reach));
  const outline=fabrics.size>1&&solid<1.1;
  if(outline)continue;
  const id=details.length;
  for(const i of faces)group[i]=id;
  details.push({id,faces:faces.length,...d,solid,line:solid<1.1,cavity:d.outward<0&&d.spread<.8&&d.area>.004*total,
   colors:[...inks].sort((a,b)=>b[1]-a[1]).filter(([,a])=>a>.06*d.area).map(([k])=>k)});
 }
 // Cloth continues underneath details, taken from the nearest fabric patch.
 const seeds=new Map();
 s.f.forEach((t,i)=>{if(isPanel[patch[i]])for(const k of t)seeds.set(labels[i],(seeds.get(labels[i])||new Set()).add(k))});
 const fields=[...seeds].map(([label,set])=>({label,d:geodesic(s,set,around)}));
 const fabric=s.f.map((t,i)=>{
  if(isPanel[patch[i]])return labels[i];
  let best=fields[0].label,gap=Infinity;
  for(const {label,d} of fields){const x=d[t[0]]+d[t[1]]+d[t[2]];if(x<gap){gap=x;best=label}}
  return best;
 });
 return {fabric,details,group};
}
// Replace a jagged label border with a smooth curve crossing the triangles.
function smoothBorders(s,labels,carry,rounds=9){
 const kinds=[...new Set(labels)].map(l=>({l,a:labels.reduce((sum,x,i)=>x===l?sum+triangleArea(s,i):sum,0)})).sort((a,b)=>b.a-a.a).slice(1);
 for(const {l} of kinds){
  const share=new Float64Array(s.v.length),total=new Float64Array(s.v.length);
  s.f.forEach((t,i)=>{const a=triangleArea(s,i);for(const k of t){total[k]+=a;if(labels[i]===l)share[k]+=a}});
  const field=diffuse(s,share.map((x,i)=>x/(total[i]||1)),rounds);
  const before=labels.slice(),{origin,side}=cutSurface(s,k=>field[k]-.5);
  for(const list of carry)list.splice(0,list.length,...origin.map(i=>list[i]));
  const rest=before.map(x=>x!==l?x:-9);
  labels.splice(0,labels.length,...origin.map((o,i)=>side[i]>0?l:rest[o]));
  // Faces released by the smoother border join an adjacent label.
  const {near}=facePatches(s,labels);
  for(let pass=0;pass<30&&labels.includes(-9);pass++)labels.forEach((x,i)=>{if(x===-9){const j=near[i].find(q=>labels[q]!==-9&&labels[q]!==l);if(j!=null)labels[i]=labels[j]}});
  labels.forEach((x,i)=>{if(x===-9)labels[i]=l});
 }
 return labels;
}

// ---- Attachments ----------------------------------------------------------
// Area below each level of a field, and the length of the level line.
function sweep(s,field,step,areas,marked){
 let low=Infinity,high=-Infinity;
 for(const x of field){if(x<low)low=x;if(x>high&&x<Infinity)high=x}
 const n=Math.ceil((high-low)/step)+1,area=new Float64Array(n+1),rim=new Float64Array(n+1),mark=new Float64Array(n+1),touch=new Uint8Array(n+1);
 s.f.forEach((t,i)=>{
  const q=[field[t[0]]-low,field[t[1]]-low,field[t[2]]-low],lo=Math.min(...q),hi=Math.max(...q);
  const from=Math.ceil(lo/step),to=Math.min(n,Math.ceil(hi/step));
  if(to<=n)area[to]+=areas[i];
  for(let r=from;r<to;r++){
   const x=r*step,cut=[];
   for(let j=0;j<3;j++){const p=q[j],w=q[(j+1)%3];if((p<x)!==(w<x))cut.push(mix(s.v[t[j]],s.v[t[(j+1)%3]],(x-p)/(w-p)))}
   if(cut.length===2){const l=len(sub(cut[0],cut[1]));rim[r]+=l;if(marked?.(i))mark[r]+=l;if(cut[0][0]<1e-7||cut[1][0]<1e-7)touch[r]=1}
  }
 });
 const rows=[];
 for(let r=1,sum=area[0];r<n;r++){sum+=area[r];rows.push({x:low+r*step,area:sum,rim:rim[r],mark:mark[r]/(rim[r]||1),touch:!!touch[r]})}
 return rows;
}
// Limb tips are persistent maxima of distance from the body's middle. Growing
// outward from a tip, area divided by perimeter squared peaks at the attachment.
function findLimbs(s,mirrored){
 const around=vertexFaces(s),near=neighborLists(s),areas=s.f.map((_,i)=>triangleArea(s,i)),total=areas.reduce((a,b)=>a+b,0);
 const slow=diffuse(s,creases(s).map(x=>Math.max(0,Math.min(.6,x))),3,near).map(x=>1+14*x);
 let low=geodesic(s,[0],around);
 const sum=Float64Array.from(low);
 for(let i=0;i<9;i++){
  let far=0;low.forEach((x,k)=>{if(x>low[far]&&x<Infinity)far=k});
  const d=geodesic(s,[far],around);
  d.forEach((x,k)=>{sum[k]+=x;low[k]=Math.min(low[k],x)});
 }
 const core=sum.indexOf(Math.min(...sum)),field=geodesic(s,[core],around);
 const root=new Map(),find=k=>{while(root.get(k)!==k)k=root.get(k);return k},tips=[];
 const order=[...field.keys()].filter(k=>field[k]<Infinity).sort((a,b)=>field[b]-field[a]);
 for(const k of order){
  const peaks=[...new Set(near[k].filter(j=>root.has(j)).map(find))].sort((a,b)=>field[b]-field[a]);
  if(!peaks.length){root.set(k,k);continue}
  root.set(k,peaks[0]);
  for(const p of peaks.slice(1)){if(field[p]-field[k]>1.6)tips.push(p);root.set(p,peaks[0])}
 }
 tips.push(order[0]);
 const limbs=[];
 for(const tip of tips){
  const middle=mirrored&&s.v[tip][0]<.8,k=middle?2:1,d=geodesic(s,[tip],around,slow);
  const rows=sweep(s,d,.8,areas).filter(r=>r.area<.8*total).map(r=>({...r,q:r.area/(k*r.rim*r.rim)}));
  // The front must widen afterwards: that is what makes this an attachment.
  let best=null;
  rows.forEach((r,i)=>{
   if(r.area>.42*total||(mirrored&&middle!==r.touch))return;
   const later=rows.slice(i+1,i+1+Math.ceil(Math.max(10,.4*r.x)/.8));
   if(later.length<6)return;
   // Two legs meet at the center line, where half of the joined rim is hidden.
   const own=later.filter(q=>q.touch===r.touch),alone=own.length?1-Math.min(...own.map(q=>q.q))/r.q:0;
   const joined=1-Math.min(...later.map(q=>q.q/(!middle&&q.touch?2:1)))/r.q,drop=middle||alone>.06?joined:alone;
   if(drop>(middle?.15:.22)&&r.q>(middle?.35:.2)&&(!best||r.q>best.q))best={...r,drop};
  });
  if(best){
   // Slide a long taper to its base: the last level that is still limb-like.
   const at=rows.findIndex(r=>r.x===best.x);let last=at;
   for(let i=at;i<rows.length&&rows[i].q>.9*best.q&&rows[i].area<.42*total;i++)last=i;
   best={...best,...rows[last]};
  }
  // Very large lobes are body masses and stay on the trunk as a sewn neck.
  if(best&&best.area>.006*total&&best.area<.25*total)limbs.push({...best,share:best.area/total,tip,middle,field:d,point:s.v[tip]});
 }
 return limbs;
}
// A neck is a narrowing between two wider masses along the body's long axis.
function findNeck(s,mirrored,marked){
 const around=vertexFaces(s),areas=s.f.map((_,i)=>triangleArea(s,i)),total=areas.reduce((a,b)=>a+b,0);
 const usable=[...s.v.keys()].filter(k=>!mirrored||s.v[k][0]===0);
 const farthest=d=>usable.reduce((a,b)=>d[b]>d[a]?b:a);
 let a=usable[0],b=a;
 for(let i=0;i<4;i++){b=farthest(geodesic(s,[a],around));[a,b]=[b,a]}
 const da=geodesic(s,[a],around),db=geodesic(s,[b],around),field=da.map((x,k)=>x-db[k]);
 const rows=sweep(s,field,1,areas,marked);let best=null;
 rows.forEach((r,i)=>{
  if(r.area<.16*total||r.area>.84*total)return;
  const before=Math.max(...rows.slice(0,i+1).map(q=>q.rim)),after=Math.max(...rows.slice(i).map(q=>q.rim)),bulge=Math.min(before,after)/r.rim;
  // Moving a little up or down the neck is better than cutting through a mark.
  const near=Math.max(...rows.slice(Math.max(0,i-2),i+3).map(q=>q.mark)),score=bulge-.6*near;
  if(bulge>1.01&&(!best||score>best.score))best={...r,bulge,score,field:field.map(x=>x-r.x)};
 });
 return best&&{...best,ends:[s.v[a],s.v[b]],share:best.area/total};
}

// ---- Panels ---------------------------------------------------------------
function centerRuns(sub3,loop){
 // Consecutive boundary edges lying on the mirror plane.
 const on=loop.map((k,i)=>sub3.v[k][0]===0&&sub3.v[loop[(i+1)%loop.length]][0]===0),runs=[];
 if(on.every(Boolean))return runs;
 const start=on.findIndex((x,i)=>x&&!on[(i+on.length-1)%on.length]);
 if(start<0)return runs;
 let run=null;
 for(let q=0;q<on.length;q++){
  const i=(start+q)%on.length;
  if(on[i]){
   if(!run){run={ids:[loop[i]],length:0};runs.push(run)}
   const b=loop[(i+1)%loop.length];run.ids.push(b);run.length+=len(sub(sub3.v[b],sub3.v[loop[i]]));
  }else run=null;
 }
 return runs;
}
// Lay a piece flat, either on the fold of the center line or as one of a pair.
function assessPanel(s,faces,context,{rounds=30,start=null,thorough=true}={}){
 const piece=openSlits(subSurface(s,faces));
 if(!isDisc(piece))return null;
 const from=start&&{u:piece.from.map(k=>start.u[k]),v:piece.from.map(k=>start.v[k])};
 const area=faces.reduce((a,i)=>a+triangleArea(s,i),0),options=[];
 const every=context.mirrored?centerRuns(piece,boundaryLoops(piece)[0]):[],runs=every.filter(r=>r.length>2.5).sort((a,b)=>b.length-a.length);
 const spine=context.mirrored&&context.spine?context.spine(faces):[],nearestRun=p=>{
  let best=null,gap=Infinity;
  for(const r of every)for(const k of r.ids){const q=piece.v[k],d=(q[1]-p[1])**2+(q[2]-p[2])**2;if(d<gap){gap=d;best=r.ids}}
  return best;
 };
 const copies=new Map();for(const k of piece.from)copies.set(k,(copies.get(k)||0)+1);
 const test=run=>{
  const fold=run&&new Set(run.ids),flat=flattenPanel(piece,{rounds,fold,start:from});
  if(!flat)return;
  const width=narrowest(flat,k=>copies.get(piece.from[k])>1),pinch=.35*Math.max(0,1-width/8);
  // Marks spanning the center need the fold there, not a seam or another run.
  const off=spine.filter(p=>!run||nearestRun(p)!==run.ids).length;
  options.push({flat,fold:fold||null,width,off,strain:.5*flat.p95+flat.rms+4*flat.flips+pinch,length:run?.length||0});
 };
 if(thorough||!runs.length)test(null);
 for(const run of thorough?runs:runs.slice(0,1))test(run);
 if(!options.length)return null;
 for(const o of options)o.cost=o.strain-(o.fold?.05+.0006*o.length:0)+(o.off?.3:0);
 options.sort((a,b)=>a.cost-b.cost);
 return {...options[0],piece,area,broken:options[0].off>0};
}
function planePool(data){
 const normals=[];
 if(data.center){for(let i=0;i<8;i++){const t=Math.PI*i/8;normals.push([0,Math.cos(t),Math.sin(t)])}normals.push([1,0,0])}
 else{
  const {axis}=data,a=unit3(cross(axis,Math.abs(axis[0])<.8?[1,0,0]:[0,1,0])),b=cross(axis,a);
  for(let i=0;i<6;i++){const t=Math.PI*i/6;normals.push(a.map((x,k)=>x*Math.cos(t)+b[k]*Math.sin(t)))}
  normals.push(axis);
 }
 return normals;
}
function principalAxis(points){
 const c=average(points),m=[0,1,2].map(i=>[0,1,2].map(j=>points.reduce((s,p)=>s+(p[i]-c[i])*(p[j]-c[j]),0)));
 let v=[.31,.52,.79];
 for(let n=0;n<40;n++)v=unit3(m.map(r=>dot(r,v)));
 return {axis:v,center:c};
}
// Compare straight cuts through a region on a lighter copy of it. Quick layouts
// rank the choices; the leaders are measured again before one is accepted.
function bestCut(s,faces,context,choices){
 const base=coarsenSurface(subSurface(s,faces),4),area=base.f.reduce((a,_,i)=>a+triangleArea(base,i),0),marks=new Map(),spine=[];
 for(const i of faces){
  const p=average(s.f[i].map(k=>s.v[k]));
  if(context.detail?.(i)){const id=s.ink[i];if(!marks.has(id))marks.set(id,[]);marks.get(id).push(p)}
  if(context.spine)spine.push(...context.spine([i]));
 }
 const whole=assessPanel(base,base.f.map((_,i)=>i),{...context,spine:()=>spine},{rounds:22});
 const tries=[];
 for(const {n,level,bias=0} of choices){
  const trial={...base,v:base.v.slice()},{side}=cutSurface(trial,k=>dot(trial.v[k],n)-level);
  const parts=[1,-1].map(q=>side.map((x,i)=>x===q?i:-1).filter(i=>i>=0));
  if(parts.some(p=>!p.length))continue;
  const areas=parts.map(p=>p.reduce((a,i)=>a+triangleArea(trial,i),0));
  if(Math.min(...areas)<.14*area)continue;
  const inner=[1,-1].map(q=>({...context,spine:()=>spine.filter(p=>(dot(p,n)-level)*q>0)}));
  // Keep shaping seams away from eyes, mouths and cheeks.
  let extra=bias;
  for(const list of marks.values()){
   const at=list.map(p=>dot(p,n)-level),low=Math.min(...at),high=Math.max(...at);
   extra+=low<-.8&&high>.8?.4:Math.min(Math.abs(low),Math.abs(high))<3?.05:0;
  }
  tries.push({n,level,trial,parts,inner,extra});
 }
 const measure=(t,options)=>{
  const results=t.parts.map((p,q)=>assessPanel(t.trial,p,t.inner[q],options));
  if(results.some(r=>!r))return null;
  return {...t,whole,results,cost:Math.max(...results.map(r=>r.cost))+.35*(results[0].cost+results[1].cost)+t.extra};
 };
 const ranked=tries.map(t=>measure(t,{rounds:16,thorough:false})).filter(Boolean).sort((a,b)=>a.cost-b.cost);
 return ranked.slice(0,5).map(t=>measure(t,{rounds:30})).filter(Boolean).sort((a,b)=>a.cost-b.cost)[0];
}
function splitLabel(s,labels,label,next,faces,cut,context){
 const set=new Set(faces),old=labels.slice(),{origin,side}=cutSurface(s,k=>dot(s.v[k],cut.n)-cut.level,faces);
 labels.splice(0,labels.length,...origin.map((o,i)=>set.has(o)&&side[i]<0?next:old[o]));
 context.carry(origin);
}
// Outline edges of an opened panel that are dart legs.
function dartLegs(piece,loop){
 const slits=piece.slits,slitted=(a,b)=>!!slits?.size&&slits.has(edgeId(piece.from0?.[a]??a,piece.from0?.[b]??b));
 return {slitted,legs:loop.map((a,i)=>[a,loop[(i+1)%loop.length]]).filter(([a,b])=>slitted(a,b))};
}
function segmentDistance(a,b,c,d){
 const turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 if(turn(a,b,c)*turn(a,b,d)<0&&turn(c,d,a)*turn(c,d,b)<0)return 0;
 const to=(p,q,r)=>{const x=r[0]-q[0],y=r[1]-q[1],t=Math.max(0,Math.min(1,((p[0]-q[0])*x+(p[1]-q[1])*y)/(x*x+y*y||1)));return Math.hypot(p[0]-q[0]-t*x,p[1]-q[1]-t*y)};
 return Math.min(to(a,c,d),to(b,c,d),to(c,a,b),to(d,a,b));
}
// A dart removes the excess at a panel's edge, pointing at its dome.
function dartLines(s,faces,context,now){
 const {u,v,loop,straight,strain}=now.flat,{piece}=now,area=i=>triangleArea(piece,i);
 // Aim at the middle of all the excess, and at its sharpest dome.
 const aims=[1,4].map(power=>{
  let x=0,y=0,w=0;
  piece.f.forEach((t,i)=>{if(strain[i]>=-.02)return;const a=(-strain[i])**power*area(i);w+=a;for(const k of t){x+=a*u[k]/3;y+=a*v[k]/3}});
  return w&&[x/w,y/w];
 }).filter(Boolean);
 if(!aims.length)return [];
 if(aims.length>1&&Math.hypot(aims[0][0]-aims[1][0],aims[0][1]-aims[1][1])<3)aims.pop();
 // Legs of darts already made are not an edge to start from, and a new dart
 // that meets one would cut the panel apart.
 const {slitted,legs}=dartLegs(piece,loop);
 const rim=now.fold?loop.slice(straight):loop,at=[0];
 for(let i=1;i<rim.length;i++)at.push(at[i-1]+(slitted(rim[i-1],rim[i])?0:Math.hypot(u[rim[i]]-u[rim[i-1]],v[rim[i]]-v[rim[i-1]])));
 const folds=now.fold?loop.slice(0,straight).map((a,i)=>[a,loop[i+1]]):[];
 const blocked=line=>{
  const p=[line.x,line.y],q=[line.x+(line.length+2)*line.ex,line.y+(line.length+2)*line.ey];
  const meets=(list,gap)=>list.some(([a,b])=>segmentDistance(p,q,[u[a],v[a]],[u[b],v[b]])<gap);
  return meets(legs,3)||meets(folds,1);
 };
 const total=at[at.length-1],lines=[];
 const marks=[];if(context.mark)piece.f.forEach((t,i)=>{if(context.mark(faces[i]))marks.push([(u[t[0]]+u[t[1]]+u[t[2]])/3,(v[t[0]]+v[t[1]]+v[t[2]])/3])});
 for(const [cx,cy] of aims)for(let q=1;q<16;q++)for(const swing of [0,-.4,.4]){
  const i=at.findIndex(x=>x>=total*q/16),k=rim[i];
  // Beside a fold, leave a center strip wide enough to handle.
  const margin=now.fold?7:4;
  if(at[i]<margin||total-at[i]<margin)continue;
  const dx=cx-u[k],dy=cy-v[k],reach=Math.hypot(dx,dy),c=Math.cos(swing),d=Math.sin(swing),ex=(dx*c-dy*d)/reach,ey=(dx*d+dy*c)/reach;
  // Where a mark or the fold is in the way, a shorter dart may still fit.
  for(const part of [.75,.55,.4]){
   const length=Math.min(part*reach,24),line={x:u[k],y:v[k],ex,ey,length};
   if(length<5)break;
   if(marks.some(([x,y])=>{const a=(x-u[k])*ex+(y-v[k])*ey,b=Math.abs((x-u[k])*ey-(y-v[k])*ex);return a>-1&&a<length+1&&b<1.4})||blocked(line))continue;
   lines.push(line);break;
  }
 }
 // An even sample is enough to find the best region.
 const step=Math.max(1,lines.length/36);
 return lines.filter((_,i)=>Math.floor(i/step)!==Math.floor((i-1)/step));
}
function cutDart(s,faces,now,line,index){
 // Vertex positions in the current layout guide the line over the surface.
 const uu=new Array(s.v.length).fill(0),vv=uu.slice(),seen=new Set();
 now.piece.from.forEach((id,i)=>{const k=index?index.get(id):id;if(!seen.has(k)){seen.add(k);uu[k]=now.flat.u[i];vv[k]=now.flat.v[i]}});
 const {x,y,ex,ey,length}=line,along=k=>(uu[k]-x)*ex+(vv[k]-y)*ey,off=k=>(uu[k]-x)*ey-(vv[k]-y)*ex;
 // Vertices on an open dart have two flat positions, so their faces stay out.
 const count=new Map();for(const id of now.piece.from){const k=index?index.get(id):id;count.set(k,(count.get(k)||0)+1)}
 const lane=faces.filter(i=>{if(s.f[i].some(k=>count.get(k)>1))return false;const t=s.f[i].map(along),d=s.f[i].map(off);return Math.max(...t)>-.8&&Math.min(...t)<length&&Math.min(...d)<=0&&Math.max(...d)>=0});
 if(!lane.length)return null;
 const old=s.fields;s.fields=[...(old||[]),uu,vv];
 const before=new Set(s.slits||[]),{origin,side}=cutSurface(s,off,lane);
 s.fields=old;
 const region=new Set(faces),added=[];
 for(const [k,list] of edgeFaces(s)){
  if(list.length!==2||side[list[0]]*side[list[1]]!==-1||!list.every(i=>region.has(origin[i])))continue;
  const a=Math.floor(k/EDGE),b=k%EDGE,t=(along(a)+along(b))/2;
  if(t<length)added.push(k);
 }
 if(!added.length)return null;
 s.slits=new Set([...(s.slits||before),...added]);
 return {origin,count:added.length};
}
function dartOpens(result){
 // Both legs must swing apart. Overlapping legs mean the area needs more cloth, not less.
 const {piece,flat}=result,{u,v,loop}=flat,copies=new Map();
 piece.from.forEach((k,i)=>{if(!copies.has(k))copies.set(k,[]);copies.get(k).push(i)});
 const twin=k=>copies.get(piece.from[k]).length>1;
 for(let i=0;i<loop.length;i++){
  const a=loop[(i+loop.length-1)%loop.length],k=loop[i],b=loop[(i+1)%loop.length];
  if(twin(k)||!twin(a)||!twin(b)||piece.from[a]!==piece.from[b])continue;
  let p=i,q=i,steps=0;
  while(steps++<loop.length){
   const x=loop[(p+loop.length-1)%loop.length],y=loop[(q+1)%loop.length];
   if(piece.from[x]!==piece.from[y]||x===y)break;
   p=(p+loop.length-1)%loop.length;q=(q+1)%loop.length;
  }
  const A=loop[p],B=loop[q],turn=(u[k]-u[A])*(v[B]-v[k])-(v[k]-v[A])*(u[B]-u[k]);
  if(turn>0)return false;
 }
 return true;
}
function bestDart(s,faces,context,now){
 const base=subSurface(s,faces),index=new Map(base.from.map((k,i)=>[k,i]));
 const run=(sheet,flat,line,index,inner,options)=>{
  const trial={...sheet,v:sheet.v.slice(),slits:new Set(sheet.slits||[])},cut=cutDart(trial,trial.f.map((_,i)=>i),flat,line,index);
  if(!cut)return null;
  const r=assessPanel(trial,trial.f.map((_,i)=>i),inner(cut),options);
  return r&&r.piece.slits?.size&&dartOpens(r)?{strain:r.strain,cost:r.cost}:null;
 };
 // Rank on a lighter copy, then confirm the leaders on the real surface.
 const light=coarsenSurface(base,3.4),center=context.spine?.(faces)||[],plain=()=>({...context,spine:()=>center});
 const rough=assessPanel(light,light.f.map((_,i)=>i),plain(),{rounds:22}),lines=dartLines(s,faces,context,now);
 if(!rough)return null;
 const pick=(points,p)=>{let best=0,gap=Infinity;points.forEach((q,i)=>{const d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(d<gap){gap=d;best=i}});return best};
 const flatPoint=(flat,x,y)=>{let best=0,gap=Infinity;for(let i=0;i<flat.u.length;i++){const d=(flat.u[i]-x)**2+(flat.v[i]-y)**2;if(d<gap){gap=d;best=i}}return best};
 const rim=new Set(rough.flat.loop),rimPoints=rough.piece.v.map((p,i)=>rim.has(i)?p:[1e9,0,0]);
 const ranked=lines.map(line=>{
  const root=now.piece.v[flatPoint(now.flat,line.x,line.y)],tip=now.piece.v[flatPoint(now.flat,line.x+line.length*line.ex,line.y+line.length*line.ey)];
  const a=pick(rimPoints,root),b=pick(rough.piece.v,tip),{u,v}=rough.flat,dx=u[b]-u[a],dy=v[b]-v[a],l=Math.hypot(dx,dy);
  if(l<3)return null;
  const r=run(light,rough,{x:u[a],y:v[a],ex:dx/l,ey:dy/l,length:l},null,plain,{rounds:16,thorough:false});
  return r&&{line,...r};
 }).filter(Boolean).sort((a,b)=>a.strain-b.strain);
 const exact=plain;
 return ranked.slice(0,4).map(({line})=>{const r=run(base,now,line,index,exact,{rounds:20,thorough:false});return r&&{line,...r}}).filter(Boolean).sort((a,b)=>a.strain-b.strain)[0]||null;
}
// Improve the worst panel first, by a dart or by a new seam, while the strain
// saved is worth the extra sewing.
function shapePanels(s,labels,context,tolerance,budget=7){
 let next=Math.max(...labels)+1;
 const listing=l=>{const out=[];labels.forEach((x,i)=>{if(x===l)out.push(i)});return out};
 for(const l of [...new Set(labels)]){
  const groups=facePatches(s,labels,i=>labels[i]===l).groups;
  for(const g of groups.slice(1)){for(const i of g)labels[i]=next;next++}
 }
 const state=new Map(),settled=new Set(),darts=new Map();
 const measure=l=>{const faces=listing(l),r=assessPanel(s,faces,context,{rounds:24});state.set(l,r);return r};
 for(const l of new Set(labels))measure(l);
 for(let step=0;step<budget;step++){
  const open=[...state].filter(([l,r])=>!settled.has(l)&&(!r||r.broken||r.strain>tolerance)).sort((a,b)=>(b[1]?b[1].strain+(b[1].broken?1:0):9)-(a[1]?a[1].strain+(a[1].broken?1:0):9));
  if(!open.length)break;
  const [label,now]=open[0],faces=listing(label),area=faces.reduce((a,i)=>a+triangleArea(s,i),0);
  if(area<context.smallest){settled.add(label);continue}
  const points=[...new Set(faces.flatMap(i=>s.f[i]))].map(k=>s.v[k]),mass=[0,0,0];
  for(const i of faces){const a=triangleArea(s,i);for(const k of s.f[i])for(let j=0;j<3;j++)mass[j]+=a*s.v[k][j]/3/area}
  const center=context.mirrored&&points.some(p=>p[0]===0),choices=[];
  for(const n of planePool({axis:principalAxis(points).axis,center})){
   const along=points.map(p=>dot(p,n)),low=Math.min(...along),width=Math.max(...along)-low;
   if(center&&n[0]===1)for(const f of [.35,.5,.65])choices.push({n,level:low+f*width,bias:.02});
   // Front/back divisions read better on a plush than tilted ones.
   else for(const shift of center?[-.18,0,.18]:[-.1,.1])choices.push({n,level:dot(mass,n)+shift*width,bias:center?.14*(1-Math.abs(n[1])):0});
  }
  const used=darts.get(label)||0;
  const cut=used?null:bestCut(s,faces,context,choices);
  const base=now?now.strain+(now.broken?.5:0):1,rough=cut?.whole?cut.whole.strain+(cut.whole.broken?.5:0):1;
  const gainCut=cut?rough-Math.max(...cut.results.map(r=>r.strain))-.02*cut.results.reduce((a,r)=>a+(center&&r.fold?1:2),0)-cut.extra:-1;
  // A strongly domed panel gets a real seam before it gets darts.
  const heavy=gainCut>.15&&now&&now.strain>2*tolerance;
  const dart=now&&!now.broken&&!heavy&&used<3?bestDart(s,faces,context,now):null;
  const gainDart=dart?base-dart.strain-.025:-1;
  if(Math.max(gainCut,gainDart)<=.005){settled.add(label);continue}
  if(gainDart>gainCut){
   const made=cutDart(s,faces,now,dart.line),old=labels.slice();
   labels.splice(0,labels.length,...made.origin.map(o=>old[o]));context.carry(made.origin);
   darts.set(label,used+1);measure(label);
  }else{
   splitLabel(s,labels,label,next,faces,cut,context);
   measure(label);measure(next++);
  }
 }
 return labels;
}
// Limbs open into two halves. One plane through the limb's axis serves every
// fabric on it, so the side seams continue across color changes. A limb with a
// broad flat end, such as a foot, may get a separate sole.
function halveLimb(s,labels,context,tip,base){
 const axis=unit3(sub(tip,base)),a=unit3(cross(axis,Math.abs(axis[0])<.8?[1,0,0]:[0,1,0])),b=cross(axis,a);
 const shift=Math.max(...labels)+1,pick=test=>labels.map((x,i)=>test(x)?i:-1).filter(i=>i>=0);
 const sheets=[...new Set(labels)].map(l=>coarsenSurface(subSurface(s,pick(x=>x===l)),3.4));
 const sum=(t,list)=>list.reduce((q,i)=>q+triangleArea(t,i),0),total=s.f.reduce((q,_,i)=>q+triangleArea(s,i),0);
 const score=trial=>list=>{const r=list.length&&assessPanel(trial,list,{},{rounds:16});return r?r.strain:null};
 let best=null;
 for(const end of [null,...(total<350?[]:[axis,...(context.up?[context.up.map(x=>-x)]:[])])]){
  if(end&&dot(end,axis)<.25)continue;
  const top=end?Math.max(...s.v.map(p=>dot(p,end)))-1.7:0;
  // Take the sole off first; it must be a substantial, connected patch.
  let sole=[],rest=sheets;
  if(end){
   let size=0;rest=[];
   for(const sheet of sheets){
    const t={...sheet,v:sheet.v.slice()},{side}=cutSurface(t,k=>dot(t.v[k],end)-top),on=[],off=[];
    side.forEach((x,i)=>(x>0?on:off).push(i));
    if(on.length){sole.push(score(t)(on));size+=sum(t,on)}
    if(off.length)rest.push(subSurface(t,off));
   }
   if(size<.09*total||sole.some(x=>x==null))continue;
  }
  for(let q=0;q<8;q++){
   const t=Math.PI*q/8,n=a.map((x,k)=>x*Math.cos(t)+b[k]*Math.sin(t)),level=dot(base,n)*.5+dot(tip,n)*.5,marks=sole.slice();
   for(const sheet of rest){
    const trial={...sheet,v:sheet.v.slice()},{side}=cutSurface(trial,k=>dot(trial.v[k],n)-level);
    for(const half of [1,-1])marks.push(score(trial)(side.map((x,i)=>x===half?i:-1).filter(i=>i>=0)));
   }
   const bad=marks.some(x=>x==null),cost=Math.max(...marks)+.4*marks.reduce((p,x)=>p+x,0)/marks.length+(end?.04:0)+(bad?9:0);
   if(!best||cost<best.cost)best={cost,n,level,bad,end,top};
  }
 }
 if(!best||best.bad)return false;
 const cut=(value,faces,add)=>{
  const old=labels.slice(),{origin,side}=cutSurface(s,value,faces);
  labels.splice(0,labels.length,...origin.map((o,i)=>old[o]+(side[i]*Math.sign(add)>0?Math.abs(add):0)));context.carry(origin);
 };
 if(best.end)cut(k=>dot(s.v[k],best.end)-best.top,undefined,2*shift);
 cut(k=>dot(s.v[k],best.n)-best.level,pick(x=>x<2*shift),-shift);
 return true;
}

// ---- Parts ----------------------------------------------------------------
// Divide a surface into named shells. `labels` and `ink` follow every cut.
function carrySurface(s,faces){
 const out=subSurface(s,faces);
 out.label=faces.map(i=>s.label[i]);out.ink=faces.map(i=>s.ink[i]);
 return out;
}
function paintCap(s,tag){
 // New membrane faces take the nearest cloth color across the opening.
 const known=[],fresh=[];
 s.f.forEach((t,i)=>{if(s.label[i]==null)fresh.push(i)});
 const rim=new Set(fresh.flatMap(i=>s.f[i]));
 s.f.forEach((t,i)=>{if(s.label[i]!=null&&t.some(k=>rim.has(k)))known.push([average(t.map(k=>s.v[k])),s.label[i]])});
 for(const i of fresh){
  const p=average(s.f[i].map(k=>s.v[k]));let best=0,gap=Infinity;
  for(const [q,l] of known){const d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(d<gap){gap=d;best=l}}
  s.label[i]=best;s.ink[i]=-1;
 }
}
function closeOpenings(s,mirrored,ids,tag){
 // `ids` marks boundary vertices created by the latest cut.
 for(const chain of openChains(s,mirrored)){
  if(chain.ids.length<3||!chain.ids.some(k=>ids.has(k)))continue;
  capChain(s,chain,PITCH,tag);
 }
 while(s.label.length<s.f.length){s.label.push(undefined);s.ink.push(-1)}
 paintCap(s,tag);
}
function detachLimbs(s,limbs,mirrored,nextTag){
 s.fields=limbs.map(l=>Array.from(diffuse(s,l.field.map(x=>Math.min(x,l.x*2)),3)).map(x=>x-l.x));
 const owner=()=>s.f.map(()=>-1);let own=owner();
 limbs.forEach((limb,q)=>{
  const field=s.fields[q],{origin,side}=cutSurface(s,k=>field[k]);
  s.label=origin.map(i=>s.label[i]);s.ink=origin.map(i=>s.ink[i]);
  own=origin.map((i,j)=>own[i]>=0?own[i]:side[j]<0?q:-1);
 });
 const pieces=[];
 limbs.forEach((limb,q)=>{
  // Keep the connected part holding the tip. Specks return to the body.
  const groups=facePatches(s,own,i=>own[i]===q).groups;
  const main=groups.find(g=>g.some(i=>s.f[i].includes(limb.tip)))||groups.sort((a,b)=>b.length-a.length)[0];
  if(!main)return;
  const keep=new Set(main);
  own.forEach((x,i)=>{if(x===q&&!keep.has(i))own[i]=-1});
  pieces.push({limb,faces:main});
 });
 s.fields=null;
 const cutAt=new Set();
 for(const p of pieces){const ids=new Set(p.faces.flatMap(i=>s.f[i]));p.ids=ids}
 const body=[];own.forEach((x,i)=>{if(x<0)body.push(i)});
 const inBody=new Set(body.flatMap(i=>s.f[i]));
 const parts=pieces.map(p=>{const part=carrySurface(s,p.faces);part.limb=p.limb;return part});
 const rest=carrySurface(s,body);
 pieces.forEach((p,q)=>{
  const ids=new Set();rest.from.forEach((k,i)=>{if(p.ids.has(k)&&inBody.has(k))ids.add(i)});
  const tag=nextTag+q;
  closeOpenings(rest,mirrored,ids,tag);
  parts[q].socket=tag;
 });
 return {rest,parts};
}
// Cavities such as an open mouth become a flat facing over the opening.
function closeCavities(s,details,mirrored){
 for(const d of details){
  if(!d.cavity)continue;
  const share=new Float64Array(s.v.length),count=new Float64Array(s.v.length);
  s.f.forEach((t,i)=>{for(const k of t){count[k]++;if(s.ink[i]===d.id)share[k]++}});
  const field=diffuse(s,share.map((x,i)=>x/(count[i]||1)),2),{origin,side}=cutSurface(s,k=>field[k]-.5);
  s.label=origin.map(i=>s.label[i]);s.ink=origin.map(i=>s.ink[i]);
  const out=[];side.forEach((x,i)=>{if(x<0)out.push(i)});
  const main=facePatches(s,s.f.map(()=>0),i=>side[i]<0).groups.sort((a,b)=>b.length-a.length)[0];
  if(!main||main.length<.6*out.length)continue;
  const keep=new Set(main),gone=new Set();
  s.f.forEach((t,i)=>{if(!keep.has(i))for(const k of t)gone.add(k)});
  const next=carrySurface(s,main),ids=new Set();
  next.from.forEach((k,i)=>{if(gone.has(k))ids.add(i)});
  closeOpenings(next,mirrored,ids,1000+d.id);
  next.ink.forEach((x,i)=>{if(next.tag[i]===1000+d.id)next.ink[i]=d.id});
  s=next;
 }
 return s;
}

// ---- Whole model ----------------------------------------------------------
function halveSurface(s){
 const {side}=cutSurface(s,k=>s.v[k][0]),keep=[];
 side.forEach((x,i)=>{if(x>0)keep.push(i)});
 const half=subSurface(s,keep);
 // Vertices snapped to the cut land exactly on the mirror plane.
 const span=Math.max(...half.v.map(p=>p[0]));
 for(const loop of boundaryLoops(half))for(const k of loop)if(Math.abs(half.v[k][0])<Math.max(.02*span,.02))half.v[k]=[0,half.v[k][1],half.v[k][2]];
 return half;
}
function insideShell(p,shell){
 // Parity of crossings along a direction unlikely to graze an edge.
 const d=unit3([.4817,.7331,.4801]);let hits=0;
 for(const t of shell.f){
  const [a,b,c]=t.map(k=>shell.v[k]),u=sub(b,a),w=sub(c,a),h=cross(d,w),e=dot(u,h);
  if(Math.abs(e)<1e-12)continue;
  const q=sub(p,a),x=dot(q,h)/e;if(x<0||x>1)continue;
  const r=cross(q,u),y=dot(d,r)/e;if(y<0||x+y>1)continue;
  if(dot(w,r)/e>1e-9)hits++;
 }
 return hits%2===1;
}
// Sort disconnected meshes: main body, other shells, buried copies, small trims.
function sortComponents(model,mirror){
 const scale=100/mirror.size,axis=mirror.axis<0?0:mirror.axis,up=model.up??2;
 // Reorder axes so x is left-right and z is up, keeping handedness by mirroring y.
 const order=[axis,...[0,1,2].filter(k=>k!==axis&&k!==up),...(up===axis?[]:[up])].slice(0,3);
 while(order.length<3)order.push([0,1,2].find(k=>!order.includes(k)));
 const parity=(order[1]-order[0])*(order[2]-order[0])*(order[2]-order[1])>0?1:-1;
 const place=p=>order.map((k,j)=>(p[k]-mirror.center[k])*scale*(j===1?parity:1));
 const whole=makeSurface(model.v.map(place),model.f);
 const list=facePatches(whole,whole.f.map(()=>0)).groups.map(faces=>{
  const s=subSurface(whole,faces);
  const area=s.f.reduce((a,_,i)=>a+triangleArea(s,i),0),open=boundaryLoops(s).reduce((a,l)=>a+l.length,0);
  return {s,area,open,faces,center:average(s.v)};
 }).sort((a,b)=>b.area-a.area);
 // Turn shells whose faces point inward.
 for(const c of list){
  const volume=c.s.f.reduce((v,t)=>v+dot(c.s.v[t[0]],cross(c.s.v[t[1]],c.s.v[t[2]]))/6,0);
  if(!c.open&&volume<0)c.flip=true;
 }
 const total=list.reduce((a,c)=>a+c.area,0);
 for(const c of list){
  c.role=c===list[0]?'body':c.area>.02*total?'shell':'trim';
  if(c===list[0])continue;
  const hosts=list.filter(h=>h!==c&&!h.open&&h.area>c.area);
  const sample=c.s.v.filter((_,i)=>i%Math.ceil(c.s.v.length/7)===0);
  if(hosts.some(h=>sample.filter(p=>insideShell(p,h.s)).length>.8*sample.length))c.role='buried';
 }
 return {list,total,place,order,parity,scale};
}
function flipSurface(s){s.f=s.f.map(([a,b,c])=>[a,c,b]);s.bc=s.bc.map(([a,b,c])=>[a,c,b]);return s}

function splitParts(source,mirrored,details,round=2.2){
 let s=closeCavities(source,details,mirrored),tag=1;
 roundSurface(s,round,mirrored);
 const parts=[];
 for(let pass=0;pass<5;pass++){
  const found=findLimbs(s,mirrored),paired=found.filter(l=>!l.middle),use=paired.length?paired:found.slice(0,1);
  if(!use.length)break;
  // Two tips can describe the same limb. Keep the clearer attachment.
  const clear=[];
  for(const l of use.sort((a,b)=>b.q-a.q))if(!clear.some(o=>o.field[l.tip]<o.x||l.field[o.tip]<l.x))clear.push(l);
  const out=detachLimbs(s,clear,mirrored,tag);
  tag+=clear.length;s=out.rest;parts.push(...out.parts);
 }
 const solid=new Set(details.filter(d=>!d.line&&!d.faint).map(d=>d.id)),neck=findNeck(s,mirrored,i=>solid.has(s.ink[i]));
 s.zone=s.f.map(()=>0);
 if(neck){
  const field=diffuse(s,neck.field,3),{origin,side}=cutSurface(s,k=>field[k]);
  s.label=origin.map(i=>s.label[i]);s.ink=origin.map(i=>s.ink[i]);
  const height=q=>{let z=0,n=0;s.f.forEach((t,i)=>{if(side[i]===q)for(const k of t){z+=s.v[k][2];n++}});return z/n};
  const head=height(1)>height(-1)?1:-1;
  s.zone=side.map(x=>x===head?1:0);
 }
 return {body:s,parts,neck};
}

// Divide one part into flat panels. Labels start as fabric and body zone.
function panelPart(s,mirrored,tolerance,isDetail,isMark=()=>true){
 const zone=s.zone||s.f.map(()=>0);
 s.zone=zone;
 smoothBorders(s,s.label,[zone,s.ink]);
 const names=new Map(),labels=s.f.map((_,i)=>{
  const k=s.label[i]+'/'+zone[i];
  if(!names.has(k))names.set(k,names.size);
  return names.get(k);
 });
 // Slivers left between a color line and a neck line join their neighbour.
 const {groups,near,patch}=facePatches(s,labels),total=s.f.reduce((a,_,i)=>a+triangleArea(s,i),0);
 for(const g of groups){
  const area=g.reduce((a,i)=>a+triangleArea(s,i),0);
  if(area>.03*total)continue;
  const same=new Map();
  for(const i of g)for(const j of near[i])if(patch[j]!==patch[g[0]])same.set(labels[j],(same.get(labels[j])||0)+(s.label[j]===s.label[g[0]]?100:1));
  const to=[...same].sort((a,b)=>b[1]-a[1])[0];
  if(to&&(area<.008*total||to[1]>=100))for(const i of g){labels[i]=to[0];s.label[i]=s.label[near[i].find(j=>labels[j]===to[0])??i]}
 }
 const context={mirrored,up:[0,0,1],smallest:s.limb?Math.max(700,.03*total):.03*total,
  detail:i=>s.ink[i]>=0&&isDetail(s.ink[i]),mark:i=>s.ink[i]>=0&&isMark(s.ink[i]),
  spine:faces=>faces.filter(i=>s.ink[i]>=0&&isMark(s.ink[i])&&s.f[i].filter(k=>s.v[k][0]===0).length>1).map(i=>average(s.f[i].filter(k=>s.v[k][0]===0).map(k=>s.v[k]))),
  carry:origin=>{for(const name of ['label','ink','zone'])s[name]=origin.map(i=>s[name][i])}};
 if(s.limb&&!mirrored){
  // Fingers and toes are suggested by shape, not sewn one by one.
  roundSurface(s,2,false);
  const edge=[...new Set(boundaryLoops(s).flat())].map(k=>s.v[k]);
  halveLimb(s,labels,context,s.v[s.from.indexOf(s.limb.tip)]||s.limb.point,average(edge));
  shapePanels(s,labels,context,1.6*tolerance,2);
 }else shapePanels(s,labels,context,tolerance);
 s.panel=labels;
 return context;
}
