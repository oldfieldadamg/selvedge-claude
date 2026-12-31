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
 if(preferred==='auto'&&model.mirrorAxis>=0)axis=model.mirrorAxis;
 const match=preferred==='auto'&&model.mirrorAxis>=0?Math.max(.95,scores[axis]):scores[axis]??0;
 if(preferred==='none'||match<.9||preferred==='auto'&&model.mirrorAxis===-1&&model.turned)axis=-1;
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
function colorRegions(s,colors,palette,total){
 const labels=mergeShades(s,colors.map(c=>c?nearestColor(palette,c):-1),colors,palette,total);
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
  if(faces.some(i=>s.f[i].some(k=>s.v[k][0]===0)))n[0]=0;
  const spread=Math.hypot(...n)/area;
  const reach=Math.max(...faces.flatMap(i=>s.f[i].map(k=>depth[k])));
  return {area,center:c,spread,outward,reach,facing:n.map(x=>x/(spread*area||1))};
 };
 const info=groups.map(describe);
 const beside=groups.map(()=>new Set());
 s.f.forEach((_,i)=>{for(const j of near[i])if(patch[j]!==patch[i])beside[patch[i]].add(patch[j])});
 const tone=i=>palette[labels[groups[i][0]]]?.lab||[0,0,0];
 const isPanel=info.map((g,i)=>{
  if(labels[groups[i][0]]<0)return false;
  if(g.reach<1.1)return false;
  // A drawn shape lying on one piece of cloth, such as a big eye, is sewn onto
  // it. Setting it in would need a seam around a hole.
  const large=[...beside[i]].filter(j=>info[j].area>.5*g.area);
  if(large.length===1&&info[large[0]].area>2*g.area&&g.spread>.75&&g.area<.07*total&&colorGap(tone(i),tone(large[0]))>30)return false;
  if(g.area>.035*total)return true;
  return g.area>.004*total&&g.spread<.55&&g.outward>0;
 });
 if(!isPanel.some(Boolean))isPanel[info.reduce((a,g,i)=>g.area>info[a].area?i:a,0)]=true;
 // Join touching non-fabric patches: an eye is one detail, not four colors.
 const loose=facePatches(s,s.f.map(()=>0),i=>!isPanel[patch[i]]);
 // Depth of a whole detail, not of each ring of color inside it.
 const shore=new Set();for(const [k,list] of edgeFaces(s))if(list.length===2&&isPanel[patch[list[0]]]!==isPanel[patch[list[1]]]){shore.add(Math.floor(k/EDGE));shore.add(k%EDGE)}
 const deep=shore.size?geodesic(s,shore,around):null;
 const details=[],group=s.f.map(()=>-1);
 for(const faces of loose.groups){
  const neighbours=new Set();
  for(const i of faces)for(const j of near[i])if(isPanel[patch[j]])neighbours.add(patch[j]);
  const inks=new Map();
  for(const i of faces)if(labels[i]>=0)inks.set(labels[i],(inks.get(labels[i])||0)+triangleArea(s,i));
  const d=describe(faces),fabrics=new Set([...neighbours].map(p=>labels[groups[p][0]]));
  const solid=deep?faces.reduce((x,i)=>Math.max(x,...s.f[i].map(k=>deep[k])),0):d.reach;
  // Outlines and strips of blended color between two fabrics are not details.
  const outline=fabrics.size>1&&(solid<1.1||(solid<2.2&&d.area>6*solid*solid));
  if(outline)continue;
  const id=details.length;
  for(const i of faces)group[i]=id;
  // Closing a hollow must not cut the body in two, as a band around the waist would.
  const hollow=()=>{const own=new Set(faces),rest=facePatches(s,s.f.map(()=>0),i=>!own.has(i)).groups.map(g=>areaOf(s,g)).sort((a,b)=>b-a);return rest.slice(1).reduce((a,b)=>a+b,0)<.02*total};
  // Small strong colors count as well: eyes on a face patch cover little of it.
  // Slivers of a neighbouring cloth along the rim do not.
  const main=[...inks].sort((a,b)=>b[1]-a[1])[0]?.[0],inner=new Map();
  for(const p of new Set(faces.map(i=>patch[i])))if(![...beside[p]].some(q=>isPanel[q])){const k=labels[groups[p][0]];inner.set(k,(inner.get(k)||0)+info[p].area)}
  const strong=k=>inner.get(k)>.8&&colorGap(palette[k].lab,palette[main].lab)>40&&[...fabrics].every(c=>!palette[c]||colorGap(palette[k].lab,palette[c].lab)>25);
  details.push({id,faces:faces.length,...d,solid,line:solid<1.1,cavity:d.outward<0&&d.spread<.8&&d.area>.004*total&&hollow(),
   colors:[...inks].sort((a,b)=>b[1]-a[1]).filter(([k,a])=>a>.06*d.area||strong(k)).map(([k])=>k)});
 }
 // Cloth continues underneath details, taken from the nearest fabric patch.
 const seeds=new Map();
 s.f.forEach((t,i)=>{if(isPanel[patch[i]])for(const k of t)seeds.set(labels[i],(seeds.get(labels[i])||new Set()).add(k))});
 const fields=[...seeds].map(([label,set])=>({label,d:geodesic(s,set,around)}));
 // A detail between two fabrics lies on the one it borders most, so that the
 // seam between them goes around a face or an eye and not through it.
 const under=details.map(()=>new Map());
 for(const [k,list] of edgeFaces(s))for(const [i,j] of list.length===2?[list,[list[1],list[0]]]:[])if(group[i]>=0&&isPanel[patch[j]]){
  const m=under[group[i]];m.set(labels[j],(m.get(labels[j])||0)+len(sub(s.v[Math.floor(k/EDGE)],s.v[k%EDGE])));
 }
 const base=under.map(m=>[...m].sort((a,b)=>b[1]-a[1])[0]?.[0]);
 const fabric=s.f.map((t,i)=>{
  if(isPanel[patch[i]])return labels[i];
  if(group[i]>=0&&base[group[i]]!=null)return base[group[i]];
  let best=fields[0].label,gap=Infinity;
  for(const {label,d} of fields){const x=d[t[0]]+d[t[1]]+d[t[2]];if(x<gap){gap=x;best=label}}
  return best;
 });
 return {fabric,details,group};
}
// Replace a jagged label border with a smooth curve crossing the triangles. The
// smoothing reaches equally far whatever the triangle size, or a border drawn on
// fine triangles would keep every bump of the picture.
function borderRounds(s,labels,l,reach){
 const edge=[];for(const [k,list] of edgeFaces(s))if(list.length===2&&(labels[list[0]]===l)!==(labels[list[1]]===l))edge.push(len(sub(s.v[Math.floor(k/EDGE)],s.v[k%EDGE])));
 if(!edge.length)return 9;
 // A small patch is smoothed less, so that it keeps its size.
 const size=Math.min(...facePatches(s,labels,i=>labels[i]===l).groups.map(g=>Math.sqrt(areaOf(s,g)/Math.PI)).filter(r=>r>2)),mid=edge.sort((a,b)=>a-b)[edge.length>>1],far=Math.min(reach,.22*size);
 return Math.max(9,Math.min(60,Math.round(far*far/(.3*mid*mid))));
}
function smoothBorders(s,labels,carry,reach=0){
 const kinds=[...new Set(labels)].map(l=>({l,a:labels.reduce((sum,x,i)=>x===l?sum+triangleArea(s,i):sum,0)})).sort((a,b)=>b.a-a.a).slice(1);
 for(const {l} of kinds){
  const share=new Float64Array(s.v.length),total=new Float64Array(s.v.length);
  s.f.forEach((t,i)=>{const a=triangleArea(s,i);for(const k of t){total[k]+=a;if(labels[i]===l)share[k]+=a}});
  const field=diffuse(s,share.map((x,i)=>x/(total[i]||1)),reach?borderRounds(s,labels,l,reach):9);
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
  // Beside a notch the outline may slip a hair over the fold line.
  if(fold){let sum=0;for(const x of flat.u)sum+=x;const way=Math.sign(sum)||1;for(let k=0;k<flat.u.length;k++)if(flat.u[k]*way<0&&flat.u[k]*way>-.9)flat.u[k]=0}
  const knots=outlineKnots(flat.u,flat.v,flat.loop,5)?.12:0,width=narrowest(flat,k=>copies.get(piece.from[k])>1),pinch=.35*Math.max(0,1-width/8);
  // Marks spanning the center need the fold there, not a seam or another run.
  const off=spine.filter(p=>!run||nearestRun(p)!==run.ids).length;
  // A strip far longer than the toy does not fit on paper. Two halves do.
  let reach=0;if(fold)for(const x of flat.u)reach=Math.max(reach,2*Math.abs(x));
  options.push({flat,fold:fold||null,long:reach>150,width,off,knots,stretch:.5*flat.p95+flat.rms+4*flat.flips+knots,strain:.5*flat.p95+flat.rms+4*flat.flips+knots+pinch,length:run?.length||0});
 };
 if(thorough||!runs.length)test(null);
 for(const run of thorough?runs:runs.slice(0,1))test(run);
 if(!options.length)return null;
 for(const o of options)o.cost=o.strain-(o.fold?(context.small?.3:.05)+.0006*o.length:0)+(o.off?.3:0)+(o.long?.3:0);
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
// How much a cut should avoid the marks near it. Eyes, mouths and cheeks are
// compact; panelPart leaves out blotches that cover much of a part.
function markCost(marks,cuts){
 let cost=0;
 for(const points of marks.values()){
  let worst=0;
  for(const {n,level} of cuts){
   const at=points.map(p=>dot(p,n)-level),low=Math.min(...at),high=Math.max(...at);
   worst=Math.max(worst,low<-.8&&high>.8?.4:Math.min(Math.abs(low),Math.abs(high))<3?.05:0);
  }
  cost+=worst;
 }
 return cost;
}
function gatherMarks(s,faces,context){
 const marks=new Map();
 for(const i of faces)if(context.detail?.(i)){const id=s.ink[i];if(!marks.has(id))marks.set(id,[]);marks.get(id).push(average(s.f[i].map(k=>s.v[k])))}
 return marks;
}
// Compare straight cuts through a region on a lighter copy of it. Quick layouts
// rank the choices; the leaders are measured again before one is accepted.
function bestCut(s,faces,context,choices){
 const base=coarsenSurface(subSurface(s,faces),4),area=base.f.reduce((a,_,i)=>a+triangleArea(base,i),0),marks=gatherMarks(s,faces,context),spine=context.spine?.(faces)||[];
 const whole=assessPanel(base,base.f.map((_,i)=>i),{...context,spine:()=>spine},{rounds:22});
 const tries=[];
 for(const {n,level,bias=0} of choices){
  const trial={...base,v:base.v.slice()},{side}=cutSurface(trial,k=>dot(trial.v[k],n)-level);
  const parts=[1,-1].map(q=>side.map((x,i)=>x===q?i:-1).filter(i=>i>=0));
  if(parts.some(p=>!p.length))continue;
  const areas=parts.map(p=>p.reduce((a,i)=>a+triangleArea(trial,i),0));
  if(Math.min(...areas)<.14*area)continue;
  const inner=[1,-1].map(q=>({...context,spine:()=>spine.filter(p=>(dot(p,n)-level)*q>0)}));
  const extra=bias+markCost(marks,[{n,level}]);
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
// Standard cuts for the basic shapes this region resembles, measured on it.
function bestSet(s,faces,context){
 const base=coarsenSurface(subSurface(s,faces),4),all=base.f.map((_,i)=>i),marks=gatherMarks(s,faces,context),spine=context.spine?.(faces)||[],center=!!context.mirrored&&base.v.some(p=>p[0]===0);
 // Each piece keeps only the center marks that lie on it.
 const inner=(list,trial)=>{
  const own=spine.length?list.map(i=>average(trial.f[i].map(k=>trial.v[k]))):[];
  if(!spine.length)return {...context,spine:()=>[]};
  const others=new Set(list),rest=trial.f.map((_,i)=>i).filter(i=>!others.has(i)).map(i=>average(trial.f[i].map(k=>trial.v[k])));
  const gap=(p,points)=>points.reduce((g,q)=>Math.min(g,(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2),1e9),mine=spine.filter(p=>gap(p,own)<=gap(p,rest));
  return {...context,spine:()=>mine};
 };
 inner.center=center;
 const kind=center?'center':'single',frame=orientFrame(base,all,regionFrame(base,all,center)),shape=describeRegion(base,all,frame),whole=assessPanel(base,all,{...context,spine:()=>spine},{rounds:22});
 const tries=[];
 // Beyond the lessons' first choices a set must be clearly better: the quick
 // measurement on a coarse copy flatters cuts that rarely work out.
 for(const [rank,name] of suggestCuts(kind,shape).entries()){
  const planes=placeCuts(CUT_SETS[name],frame),cut=cutTrial(base,planes);if(!cut)continue;
  const r=scoreCuts(cut,inner,{rounds:16,thorough:false});if(r)tries.push({name,planes,cut,extra:markCost(marks,planes)+(rank<6?0:.04),...r});
 }
 const top=tries.sort((a,b)=>a.cost+a.extra-b.cost-b.extra).slice(0,2).map(t=>{const r=scoreCuts(t.cut,inner,{rounds:30});return r&&{...t,...r}}).filter(Boolean).sort((a,b)=>a.cost+a.extra-b.cost-b.extra)[0];
 return top&&{...top,whole:whole?whole.strain+(whole.broken?.5:0):1};
}
// The straight cut that brings a ring, tube or loop closest to flat pieces.
function openingCut(s,faces,center){
 const base=coarsenSurface(subSurface(s,faces),4),frame=regionFrame(base,base.f.map((_,i)=>i),center),total=frame.area;let best=null;
 const knots=(t,list)=>{const p=subSurface(t,list);if(isDisc(p))return 0;const used=new Set(p.f.flat()).size;return Math.max(1,Math.abs(1-(used-edgeFaces(p).size+p.f.length)))};
 const before=knots(base,base.f.map((_,i)=>i));
 for(const n of planePool({axis:frame.axes[1],center}))for(const share of [.2,.35,.5,.65,.8]){
  const at=base.v.map(p=>dot(p,n)),low=Math.min(...at),level=low+share*(Math.max(...at)-low),cut=cutTrial(base,[{n,level}],.01);
  if(!cut)continue;
  let left=0,small=0;for(const g of cut.parts){const k=knots(cut.trial,g),a=g.reduce((x,i)=>x+triangleArea(cut.trial,i),0)/total;left+=k*(1+a);if(a<.08)small+=.15}
  const cost=left+small+.08*cut.parts.length;
  if(!best||cost<best.cost)best={cost,left,n,level};
 }
 return best&&best.left<before*2+.01?best:null;
}
// Make a cut set on the real surface. Every connected piece gets its own label.
function applyCuts(s,labels,label,next,planes,context){
 let live=[label];const done=[];
 for(const p of planes){
  const add=[];
  for(const l of live){
   const faces=[];labels.forEach((x,i)=>{if(x===l)faces.push(i)});
   splitLabel(s,labels,l,next,faces,p,context);
   if(p.alone){done.push(l);add.push(next)}else add.push(l,next);
   next++;
  }
  live=add;
 }
 const made=new Set([...live,...done]),keep=[],{groups,near}=facePatches(s,labels,i=>made.has(labels[i])),size=g=>g.reduce((a,i)=>a+triangleArea(s,i),0),total=size(groups.flat()),used=new Set();
 // Specks join the piece they touch most. Other loose pieces get their own label.
 for(const g of groups.map(g=>({g,a:size(g)})).sort((p,q)=>q.a-p.a)){
  if(g.a<.012*total){
   const touch=new Map();for(const i of g.g)for(const j of near[i])if(labels[j]!==labels[i]&&used.has(labels[j]))touch.set(labels[j],(touch.get(labels[j])||0)+1);
   const to=[...touch].sort((p,q)=>q[1]-p[1])[0]?.[0];
   if(to!=null){for(const i of g.g)labels[i]=to;continue}
  }
  let l=labels[g.g[0]];if(used.has(l)){l=next++;for(const i of g.g)labels[i]=l}
  used.add(l);keep.push(l);
 }
 return {next,labels:keep};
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
 // Both layouts of a part begin alike, so results for the same faces are shared.
 const memo=context.memo||new Map(),recall=(kind,faces,make)=>{
  let h=faces.length;for(const i of faces)for(const k of s.f[i]){const p=s.v[k];h=(h*31+k+977*p[0]+7919*p[1]+104729*p[2])%4503599627370449}
  const key=kind+faces.length+'/'+h+'/'+(s.slits?.size||0);
  if(!memo.has(key))memo.set(key,make());
  return memo.get(key);
 };
 const measure=l=>{const faces=listing(l),r=recall('panel',faces,()=>assessPanel(s,faces,context,{rounds:24}));state.set(l,r);return r};
 for(const l of new Set(labels))measure(l);
 const lazy=context.lazy??1;let forced=0;
 for(let step=0;step<budget;step++){
  // A panel that lies flat stays whole, however narrow it is in places.
  const open=[...state].filter(([l,r])=>!settled.has(l)&&(!r||r.broken||r.strain>tolerance&&r.stretch>.5*tolerance)).sort((a,b)=>(b[1]?b[1].strain+(b[1].broken?1:0):9)-(a[1]?a[1].strain+(a[1].broken?1:0):9));
  if(!open.length)break;
  const [label,now]=open[0],faces=listing(label),area=faces.reduce((a,i)=>a+triangleArea(s,i),0);
  if(now&&area<context.smallest){settled.add(label);continue}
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
  const cut=used?null:recall('cut',faces,()=>bestCut(s,faces,context,choices)),set=used||!context.standard?null:bestSet(s,faces,context);
  const base=now?now.strain+(now.broken?.5:0):1,rough=cut?.whole?cut.whole.strain+(cut.whole.broken?.5:0):1;
  // One seam at a time looks at the worst piece. With standard cuts, a seam that
  // settles half of a difficult region counts too, since more cuts can follow.
  const left=list=>{const worst=Math.max(...list.map(r=>r.strain));if(!context.standard)return worst;const all=list.reduce((a,r)=>a+r.area,0);return .4*worst+.6*list.reduce((a,r)=>a+r.area*r.strain,0)/all};
  const gainCut=cut?rough-left(cut.results)-.02*lazy*cut.results.reduce((a,r)=>a+(center&&r.fold?1:2),0)-cut.extra:-1;
  // A standard cut set replaces several steps, so its full gain counts at once.
  const gainSet=set?set.whole-left(set.results)-.02*lazy*set.pieces-set.extra:-1;
  // A strongly domed panel gets a real seam before it gets darts.
  const heavy=now&&(context.standard?now.strain>2.5*tolerance&&Math.max(gainCut,gainSet)>.005:gainCut>.15&&now.strain>2*tolerance);
  const dart=now&&!now.broken&&!heavy&&used<3?recall('dart',faces,()=>bestDart(s,faces,context,now)):null;
  const gainDart=dart?base-dart.strain-.025*lazy:-1;
  if(Math.max(gainCut,gainDart,gainSet)<=.005){
   // A ring or loop must be opened, whatever it costs, or it has no pattern.
   const way=now||forced>9?null:openingCut(s,faces,center);
   if(!way){settled.add(label);continue}
   const made=applyCuts(s,labels,label,next,[way],context);next=made.next;forced++;step--;
   for(const l of made.labels)measure(l);
   continue;
  }
  if(gainSet>gainCut+.004&&gainSet>gainDart){
   const made=applyCuts(s,labels,label,next,set.planes,context);next=made.next;
   for(const l of made.labels)measure(l);
  }else if(gainDart>gainCut){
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
 const names=[...new Set(labels)],sheets=names.map((l,i)=>Object.assign(coarsenSurface(subSurface(s,pick(x=>x===l)),3.4),{name:i}));
 const sum=(t,list)=>list.reduce((q,i)=>q+triangleArea(t,i),0),total=s.f.reduce((q,_,i)=>q+triangleArea(s,i),0);
 const score=trial=>list=>{const r=list.length&&assessPanel(trial,list,{},{rounds:16});return r?r.strain:null};
 // Next to the main cloth, a patch that lies flat stays whole: the pale underside
 // of an arm, or a stripe.
 const main=sheets.map(t=>t.f.reduce((q,_,i)=>q+triangleArea(t,i),0)),most=Math.max(...main),whole=new Set(sheets.filter((t,i)=>main[i]<most&&(score(t)(t.f.map((_,k)=>k))??9)<.2).map(t=>t.name));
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
    if(off.length)rest.push(Object.assign(subSurface(t,off),{name:sheet.name}));
   }
   if(size<.09*total||sole.some(x=>x==null))continue;
  }
  for(let q=0;q<8;q++){
   const t=Math.PI*q/8,n=a.map((x,k)=>x*Math.cos(t)+b[k]*Math.sin(t)),level=dot(base,n)*.5+dot(tip,n)*.5,marks=sole.slice();
   for(const sheet of rest){
    if(whole.has(sheet.name))continue;
    const trial={...sheet,v:sheet.v.slice()},{side}=cutSurface(trial,k=>dot(trial.v[k],n)-level);
    for(const half of [1,-1])marks.push(score(trial)(side.map((x,i)=>x===half?i:-1).filter(i=>i>=0)));
   }
   const bad=marks.some(x=>x==null),cost=Math.max(...marks)+.4*marks.reduce((p,x)=>p+x,0)/marks.length+(end?.04:0)+(bad?9:0);
   if(!best||cost<best.cost)best={cost,n,level,bad,end,top};
  }
 }
 // The limb's own mirror plane makes both halves one paper piece. It wins unless
 // another cut lies clearly flatter.
 const even=total>350&&evenPlane(s,axis);
 if(even){
  const marks=sheets.filter(t=>!whole.has(t.name)).flatMap(sheet=>{const trial={...sheet,v:sheet.v.slice()},{side}=cutSurface(trial,k=>dot(trial.v[k],even.n)-even.level);return [1,-1].map(half=>score(trial)(side.map((x,i)=>x===half?i:-1).filter(i=>i>=0)))});
  const cost=Math.max(...marks)+.4*marks.reduce((p,x)=>p+x,0)/marks.length;
  if(!marks.some(x=>x==null)&&(!best||best.bad||cost<Math.max(best.cost+.08,.25)))best={...even,cost};
 }
 if(!best||best.bad)return false;
 const cut=(value,faces,add)=>{
  const old=labels.slice(),{origin,side}=cutSurface(s,value,faces);
  labels.splice(0,labels.length,...origin.map((o,i)=>old[o]+(side[i]*Math.sign(add)>0?Math.abs(add):0)));context.carry(origin);
 };
 if(best.end)cut(k=>dot(s.v[k],best.end)-best.top,undefined,2*shift);
 cut(k=>dot(s.v[k],best.n)-best.level,pick(x=>x<2*shift&&!whole.has(names.indexOf(x))),-shift);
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
const copySurface=s=>({...s,v:s.v.slice(),f:s.f.map(t=>t.slice()),...Object.fromEntries(['src','bc','tag','label','ink'].map(n=>[n,s[n].slice()]))});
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

// The simplest toy is two flat shapes sewn together: two sides, or a front and a
// back. A star, a fish or a gingerbread figure needs nothing more, and a sewer
// would never cut its arms off first. Returns the side each face belongs to.
const FRONT_HALF=10,BACK_HALF=11;
function simplestCut(s,mirrored,allowed=.17){
 const whole=s.f.map((_,i)=>i),ys=s.v.map(p=>p[1]),low=Math.min(...ys),high=Math.max(...ys),easy=r=>r&&!r.knots&&!r.broken&&!(r.flat.flips>.002)&&r.width>=3;
 // Both halves must lie flat; the harder one counts.
 const rate=(t,list,rounds)=>{let worst=0,pieces=0;for(const faces of list){if(!faces.length)return null;const r=assessPanel(t,faces,{mirrored,small:s.small},{rounds});if(!easy(r))return null;worst=Math.max(worst,r.flat.p95,2*r.flat.rms);pieces+=r.fold||!mirrored?1:2}return {worst,cost:worst+.012*pieces}};
 const divide=(t,level)=>{const {origin,side}=cutSurface(t,k=>t.v[k][1]-level),lists=[[],[]];side.forEach((x,i)=>lists[x<0?0:1].push(i));return {origin,side,lists}};
 const rough=()=>coarsenSurface(subSurface(s,whole),3),tries=[];
 if(mirrored){const t=rough(),r=rate(t,[t.f.map((_,i)=>i)],16);if(r)tries.push({...r,sides:true})}
 for(const part of [.35,.43,.5,.57,.65]){const level=low+part*(high-low),t=rough(),r=rate(t,divide(t,level).lists,16);if(r)tries.push({...r,level})}
 for(const one of tries.sort((a,b)=>a.cost-b.cost).slice(0,3)){
  if(one.worst>allowed+.08)break;
  if(one.sides){const r=rate(s,[whole],40);if(r&&r.worst<=allowed)return s.f.map(()=>FRONT_HALF);continue}
  const t=copySurface(s),{origin,side,lists}=divide(t,one.level),r=rate(t,lists,40);if(!r||r.worst>allowed+.01)continue;
  for(const name of ['label','ink'])t[name]=origin.map(i=>s[name][i]);
  Object.assign(s,t);return side.map(x=>x<0?FRONT_HALF:BACK_HALF);
 }
 return null;
}
// Small color areas for which `test` holds take the color they share most edge with.
function tidyScraps(s,test,most){
 const {groups,near,patch}=facePatches(s,s.label);if(groups.length<2)return;
 for(const g of groups){
  if(areaOf(s,g)>most||g.some(i=>s.ink[i]>=0)||!test(g))continue;
  const next=new Map();for(const i of g)for(const j of near[i])if(patch[j]!==patch[g[0]])next.set(s.label[j],(next.get(s.label[j])||0)+1);
  const to=[...next].sort((a,b)=>b[1]-a[1])[0];if(to)for(const i of g)s.label[i]=to[0];
 }
}
// Skin that shows between a sleeveless dress and the arm seam is a fiddly strip.
// The dress then runs up to the seam, as on a sewn doll.
function sleeveEdge(s,cap,socket,whole){
 if(!cap.size)return;
 const away=geodesic(s,cap,vertexFaces(s)),far=i=>Math.max(...s.f[i].map(k=>away[k])),beside=new Map(),wide=new Map();
 s.f.forEach((t,i)=>{
  if(s.tag[i]===socket)return;const a=triangleArea(s,i),x=far(i),l=s.label[i];
  if(x<3)beside.set(l,(beside.get(l)||0)+a);if(x<16)wide.set(l,(wide.get(l)||0)+a);
 });
 const [skin]=[...beside].sort((a,b)=>b[1]-a[1])[0]||[],cloth=[...wide].sort((a,b)=>b[1]-a[1])[0]?.[0],all=[...wide.values()].reduce((a,b)=>a+b,0);
 if(skin===undefined||cloth===skin||wide.get(cloth)<.5*all)return;
 // Only what lies closer to the cloth than to the rest of the skin's own area.
 const strip=s.f.flatMap((_,i)=>s.tag[i]!==socket&&s.label[i]===skin&&s.ink[i]<0&&far(i)<9?[i]:[]);
 if(strip.reduce((a,i)=>a+triangleArea(s,i),0)<.08*whole)for(const i of strip)s.label[i]=cloth;
}
function splitParts(source,mirrored,details,level=LEVELS.medium,round=2.2,allowed=2.5){
 let s=closeCavities(source,details,mirrored),tag=1;s.soft=source.soft;const asks=source.asks;
 roundSurface(s,simplerRadius(s,round,mirrored,allowed),mirrored);
 const parts=[],simple=asks?.some(w=>w.do==='split')?null:simplestCut(s,mirrored,level.halves);
 if(simple){s.zone=simple;s.simple=true;return {body:s,parts,neck:null}}
 // A second look finds what a larger limb was hiding.
 for(let pass=0;pass<2;pass++){
  const found=findBulges(s,mirrored,s.notes,asks);if(!found.length)break;
  const out=detachLimbs(s,found,mirrored,tag);tag+=found.length;s=out.rest;parts.push(...out.parts);
 }
 // Where a sleeve ends a little beside the arm seam, the seam becomes the border:
 // nobody wants to sew the scrap in between.
 const whole=areaOf(s,s.f.map((_,i)=>i));
 for(const p of parts){
  const size=areaOf(p,p.f.map((_,i)=>i)),rim=new Set(boundaryLoops(p).flat());
  tidyScraps(p,g=>g.some(i=>p.f[i].some(k=>rim.has(k))),.22*size);
  const cap=new Set();s.f.forEach((t,i)=>{if(s.tag[i]===p.socket)for(const k of t)cap.add(k)});
  tidyScraps(s,g=>g.some(i=>s.f[i].some(k=>cap.has(k))),Math.min(.05*whole,.5*size));
  sleeveEdge(s,cap,p.socket,whole);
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
function panelPart(s,mirrored,tolerance,isDetail,isMark=()=>true,lazy=1){
 // Blotches of a photo texture are shading. Only compact marks steer the seams.
 const blot=new Map();let whole=0;
 s.f.forEach((_,i)=>{const a=triangleArea(s,i);whole+=a;if(s.ink[i]>=0)blot.set(s.ink[i],(blot.get(s.ink[i])||0)+a)});
 const compact=test=>id=>blot.get(id)<.1*whole&&test(id);
 isDetail=compact(isDetail);isMark=compact(isMark);
 const zone=s.zone||s.f.map(()=>0);
 s.zone=zone;
 smoothBorders(s,s.label,[zone,s.ink],2.7);
 const names=new Map(),labels=s.f.map((_,i)=>{
  const k=s.label[i]+'/'+zone[i];
  if(!names.has(k))names.set(k,names.size);
  return names.get(k);
 });
 // Slivers left between a color line and a neck line join their neighbour.
 const {groups,near,patch,edges}=facePatches(s,labels),total=s.f.reduce((a,_,i)=>a+triangleArea(s,i),0),rim=new Float64Array(groups.length);
 for(const [k,l] of edges)if(l.length===2&&patch[l[0]]!==patch[l[1]]){const d=len(sub(s.v[Math.floor(k/EDGE)],s.v[k%EDGE]));rim[patch[l[0]]]+=d;rim[patch[l[1]]]+=d}
 for(const g of groups){
  const area=g.reduce((a,i)=>a+triangleArea(s,i),0);
  if(area>.03*total)continue;
  const same=new Map();
  for(const i of g)for(const j of near[i])if(patch[j]!==patch[g[0]])same.set(labels[j],(same.get(labels[j])||0)+(s.label[j]===s.label[g[0]]?100:1));
  const to=[...same].sort((a,b)=>b[1]-a[1])[0];
  // A strip a few millimetres wide, such as a belt, cannot be set in with seams.
  const strip=2*area/(rim[patch[g[0]]]||Infinity)<2.8;
  if(to&&(area<.008*total||to[1]>=100||strip))for(const i of g){labels[i]=to[0];s.label[i]=s.label[near[i].find(j=>labels[j]===to[0])??i]}
 }
 const limbs=lazy<.5?1.15:1.6,context={mirrored,small:s.small,lazy,up:[0,0,1],smallest:s.limb?Math.max(700,.03*total):.03*total,
  detail:i=>s.ink[i]>=0&&isDetail(s.ink[i]),mark:i=>s.ink[i]>=0&&isMark(s.ink[i]),
  spine:faces=>faces.filter(i=>s.ink[i]>=0&&isMark(s.ink[i])&&s.f[i].filter(k=>s.v[k][0]===0).length>1).map(i=>average(s.f[i].filter(k=>s.v[k][0]===0).map(k=>s.v[k]))),
  carry:origin=>{for(const name of ['label','ink','zone'])s[name]=origin.map(i=>s[name][i])}};
 if(s.limb&&!mirrored)roundSurface(s,gentleRadius(s,2),false);
 // A body is planned with standard cuts and one seam at a time, and the better
 // layout is kept. Limbs start as two halves; standard cuts are for those that
 // do not lie well that way.
 const start={...s,v:s.v.slice(),f:s.f.map(t=>t.slice())},plans=[],memo=new Map();
 // One cut leads to the next, so a small difference early on can cost many seams.
 // When neither layout is good, both are tried again with a dislike of extra pieces.
 const ways=s.simple?[[true,1]]:s.limb&&!mirrored?[[false,1],[true,1],[false,2.5]]:[[true,1],[false,1],[true,2.5],[false,2.5]];
 for(const [standard,thrift] of ways){
  const best=Math.min(...plans.map(p=>p.score));if(best<(s.limb&&!mirrored?.2:thrift>1?.14:.08))break;
  const t={...start,v:start.v.slice(),f:start.f.map(q=>q.slice()),src:start.src.slice(),bc:start.bc.slice(),tag:start.tag.slice()},own={...context,standard,memo,lazy:lazy*thrift};
  const mark=(test,i)=>t.ink[i]>=0&&test(t.ink[i]);
  own.detail=i=>mark(isDetail,i);own.mark=i=>mark(isMark,i);
  own.spine=faces=>faces.filter(i=>mark(isMark,i)&&t.f[i].filter(k=>t.v[k][0]===0).length>1).map(i=>average(t.f[i].filter(k=>t.v[k][0]===0).map(k=>t.v[k])));
  own.carry=origin=>{for(const name of ['label','ink','zone'])t[name]=origin.map(i=>t[name][i])};
  let list=labels.slice();
  // Two flat halves stay as they are, apart from the color seams across them.
  if(s.simple){shapePanels(t,list,own,2*tolerance,2);plans.push({surface:t,labels:list,context:own,score:0});break}
  if(s.limb&&!mirrored){
   // Fingers and toes are suggested by shape, not sewn one by one.
   const edge=[...new Set(boundaryLoops(t).flat())].map(k=>t.v[k]);
   const halved=!standard&&halveLimb(t,list,own,t.v[t.from.indexOf(t.limb.tip)]||t.limb.point,average(edge));
   if(!halved)own.smallest=.03*total;
   shapePanels(t,list,own,limbs*tolerance,halved?2:5);
  }else shapePanels(t,list,own,tolerance,standard?9:7);
  joinPanels(t,list,own,s.limb&&!mirrored?limbs*tolerance:tolerance);
  sweepCrumbs(t,list,own,2*tolerance);
  plans.push({surface:t,labels:list,context:own,score:scoreLayout(t,list,{...own,lazy})});
 }
 const best=plans.sort((a,b)=>a.score-b.score)[0];
 const wishes=s.wishes;Object.assign(s,best.surface);s.panel=best.labels;
 if(wishes){s.wishes=wishes;obeySeams(s,best.context)}
 return best.context;
}
// A seam is worth sewing only if it makes its pieces lie flatter. Neighbours in
// the same cloth are joined again when the joined piece lies nearly as well.
function joinPanels(s,labels,context,tolerance){
 const total=s.f.reduce((a,_,i)=>a+triangleArea(s,i),0),known=new Map(),panels=new Map(),refused=new Set();
 const list=l=>{const out=[];labels.forEach((x,i)=>{if(x===l)out.push(i)});return out};
 const rate=faces=>{
  const base=subSurface(s,faces),trial=base.slits?.size||faces.length<600?base:coarsenSurface(base,4),r=assessPanel(trial,trial.f.map((_,i)=>i),{mirrored:context.mirrored},{rounds:16,thorough:false});
  return r&&{strain:r.strain,count:r.fold||!context.mirrored?1:2,area:r.area};
 };
 const panel=l=>{
  if(!panels.has(l)){
   const faces=list(l),cloth=new Map();for(const i of faces){const k=s.label[i]+'/'+s.zone[i];cloth.set(k,(cloth.get(k)||0)+triangleArea(s,i))}
   panels.set(l,{faces,cloth:[...cloth].sort((a,b)=>b[1]-a[1])[0][0],rate:rate(faces)});
  }
  return panels.get(l);
 };
 for(;;){
  const {near}=facePatches(s,labels),shared=new Map();let best=null;
  labels.forEach((l,i)=>{for(const j of near[i])if(labels[j]>l){const k=l+'/'+labels[j];shared.set(k,(shared.get(k)||0)+1)}});
  for(const [k,n] of shared){
   const [p,q]=k.split('/').map(Number),a=panel(p),b=panel(q);
   if(n<3||refused.has(k)||a.cloth!==b.cloth||!a.rate||!b.rate)continue;
   if(!known.has(k))known.set(k,rate([...a.faces,...b.faces]));
   // A scrap is more trouble to sew than a little extra stretch beside it.
   const scrap=Math.min(a.rate.area,b.rate.area)<.04*total,spare=scrap?.1:.03,top=Math.max(tolerance,a.rate.strain,b.rate.strain);
   const r=known.get(k);if(!r||r.strain>spare+top)continue;
   const rise=(r.strain*r.area-a.rate.strain*a.rate.area-b.rate.strain*b.rate.area)/total,win=context.lazy*(scrap?.02:.01)*(a.rate.count+b.rate.count-r.count)-rise;
   if(win>0&&(!best||win>best.win))best={k,p,q,win,limit:Math.max(tolerance,r.strain,scrap?top+.07:0)+.03};
  }
  if(!best)break;
  const faces=[...panel(best.p).faces,...panel(best.q).faces].sort((a,b)=>a-b),full=assessPanel(s,faces,context,{rounds:24});
  if(!full||full.broken||full.strain>best.limit){refused.add(best.k);continue}
  for(const i of faces)labels[i]=best.p;
  panels.delete(best.p);panels.delete(best.q);
  for(const k of [...known.keys(),...refused])if(k.split('/').some(x=>+x===best.p||+x===best.q)){known.delete(k);refused.delete(k)}
 }
}
// Crumbs too small to hold in the hand go to the piece they share most edge with.
// On a limb, so do scraps of about 2 by 2 cm, unless they are its only cloth of
// that color, like a paw pad.
function sweepCrumbs(s,labels,context,limit){
 const total=areaOf(s,s.f.map((_,i)=>i)),scrap=s.limb?Math.min(.1*total,45):0,cloth=l=>areaOf(s,s.f.map((_,i)=>i).filter(i=>s.label[i]===l)),kept=new Set();
 for(let pass=0;pass<40;pass++){
  const {groups,near,patch}=facePatches(s,labels),crumbs=groups.map((g,n)=>({g,n,a:areaOf(s,g)})).filter(c=>c.a<.006*total||c.a<scrap&&!kept.has(c.g[0])&&cloth(s.label[c.g[0]])>4*c.a).sort((a,b)=>a.a-b.a);let done=0;
  for(const {g,n,a} of crumbs){
   const next=new Map();for(const i of g)for(const j of near[i])if(patch[j]!==n)next.set(patch[j],(next.get(patch[j])||0)+(s.label[j]===s.label[i]?3:1));
   for(const [to] of [...next].sort((a,b)=>b[1]-a[1])){
    const home=groups[to][0],faces=[...groups[to],...g].sort((a,b)=>a-b);
    if(!isDisc(openSlits(subSurface(s,faces))))continue;
    if(a>=.006*total){const r=assessPanel(s,faces,context,{rounds:24});if(!r||r.broken||r.strain>limit)continue}
    for(const i of g){labels[i]=labels[home];s.label[i]=s.label[home]}
    done++;break;
   }
   if(done)break;kept.add(g[0]);
  }
  if(!done)return;
 }
}
// How well a finished layout suits a sewer: strain, badly strained area, pieces
// to cut, and any area with no pattern at all.
function scoreLayout(s,labels,context){
 let total=0,square=0,bad=0,pieces=0,extra=0;
 for(const l of new Set(labels)){
  const faces=[];labels.forEach((x,i)=>{if(x===l)faces.push(i)});
  const r=assessPanel(s,faces,context,{rounds:40}),size=faces.reduce((a,i)=>a+triangleArea(s,i),0);total+=size;
  if(!r){extra+=2;continue}
  pieces+=r.fold||!context.mirrored?1:2;extra+=(r.broken?.1:0)+(r.knots?.05:0)+(r.width<3?.012:0)+r.flat.flips;
  r.flat.strain.forEach((x,i)=>{const a=triangleArea(r.piece,i),e=Math.min(1,Math.abs(x));square+=a*e*e;if(e>.3)bad+=a});
 }
 return Math.sqrt(square/total)+bad/total+context.lazy*(.014*pieces+.012*(s.slits?.size?dartCount(s):0))+extra;
}
function dartCount(s){
 // Slit edges joined end to end are one dart.
 const near=new Map(),seen=new Set();let n=0;
 for(const k of s.slits)for(const [a,b] of [[Math.floor(k/EDGE),k%EDGE],[k%EDGE,Math.floor(k/EDGE)]]){if(!near.has(a))near.set(a,[]);near.get(a).push(b)}
 for(const a of near.keys()){if(seen.has(a))continue;n++;const list=[a];seen.add(a);while(list.length)for(const b of near.get(list.pop()))if(!seen.has(b)){seen.add(b);list.push(b)}}
 return n;
}
