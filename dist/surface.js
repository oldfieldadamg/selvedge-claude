// Working-surface operations. A surface keeps the original triangles' identity:
// every working triangle stores its source face and the barycentric position of
// its corners, so texture lookups stay exact after any number of cuts.
const EDGE=2**26;
const edgeId=(a,b)=>a<b?a*EDGE+b:b*EDGE+a;
const mix=(a,b,t)=>a.length===2?[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]:[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])];
const CORNERS=[[1,0,0],[0,1,0],[0,0,1]];

function makeSurface(v,f,src){
 return {v:v.slice(),f:f.map(t=>t.slice()),src:src?src.slice():f.map((_,i)=>i),bc:f.map(()=>CORNERS),tag:f.map(()=>0)};
}
function triangleArea(s,i){
 const t=s.f[i],a=s.v[t[0]],b=s.v[t[1]],c=s.v[t[2]],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],p=c[0]-a[0],q=c[1]-a[1],r=c[2]-a[2],i0=y*r-z*q,i1=z*p-x*r,i2=x*q-y*p;
 return Math.sqrt(i0*i0+i1*i1+i2*i2)/2;
}
function edgeFaces(s,faces=s.f.keys()){
 const map=new Map();
 for(const i of faces){
  const t=s.f[i];
  for(let j=0;j<3;j++){
   const k=edgeId(t[j],t[(j+1)%3]),list=map.get(k);
   if(list)list.push(i);else map.set(k,[i]);
  }
 }
 return map;
}
// Copy selected triangles into a compact surface of their own.
function subSurface(s,faces){
 const ids=new Map(),out={v:[],f:[],src:[],bc:[],tag:[],from:[],faces:faces.slice()};
 for(const i of faces){
  out.f.push(s.f[i].map(k=>{
   if(!ids.has(k)){ids.set(k,out.v.length);out.v.push(s.v[k]);out.from.push(k)}
   return ids.get(k);
  }));
  out.src.push(s.src[i]);out.bc.push(s.bc[i]);out.tag.push(s.tag[i]);
 }
 if(s.slits?.size){
  out.slits=new Set();
  for(const k of s.slits){const a=ids.get(Math.floor(k/EDGE)),b=ids.get(k%EDGE);if(a!=null&&b!=null)out.slits.add(edgeId(a,b))}
 }
 return out;
}
// Open dart lines: every fan of faces not joined across the line gets its own vertex.
function openSlits(s){
 if(!s.slits?.size)return s;
 const touched=new Set([...s.slits].flatMap(k=>[Math.floor(k/EDGE),k%EDGE])),around=vertexFaces(s);
 for(const v of touched){
  const faces=around[v],parent=new Map(faces.map(i=>[i,i])),find=i=>{while(parent.get(i)!==i)i=parent.get(i);return i};
  const seen=new Map();
  for(const i of faces)for(const w of s.f[i]){
   if(w===v)continue;
   const k=edgeId(s.from0?.[v]??v,s.from0?.[w]??w);
   if(s.slits.has(k))continue;
   if(seen.has(w))parent.set(find(i),find(seen.get(w)));else seen.set(w,i);
  }
  const fans=[...new Set(faces.map(find))];
  for(const root of fans.slice(1)){
   const id=s.v.length;
   s.v.push(s.v[v]);s.from.push(s.from[v]);
   (s.from0||=s.v.map((_,i)=>i))[id]=s.from0[v];
   for(const i of faces)if(find(i)===root)s.f[i]=s.f[i].map(w=>w===v?id:w);
   for(const i of faces)if(find(i)===root)for(const w of s.f[i])if(w!==id&&around[w]&&!around[id])around[id]=[];
  }
 }
 return s;
}
// Split marked edges once and retriangulate every face touching them, so
// neighbouring regions keep identical vertices along a shared line.
function splitEdges(s,marks){
 if(!marks.size)return s.f.map((_,i)=>i);
 const at=new Map();
 for(const [k,t] of marks){
  const a=Math.floor(k/EDGE),b=k%EDGE;
  at.set(k,{id:s.v.length,t,a});
  s.v.push(mix(s.v[a],s.v[b],t));
  // Named vertex fields follow the surface through every cut.
  for(const field of s.fields||[])field.push(field[a]+t*(field[b]-field[a]));
  // A dart line stays a dart line when it gains a vertex.
  if(s.slits?.delete(k)){s.slits.add(edgeId(a,s.v.length-1));s.slits.add(edgeId(b,s.v.length-1))}
 }
 const f=[],src=[],bc=[],tag=[],origin=[];
 s.f.forEach((tri,i)=>{
  const ring=[];
  for(let j=0;j<3;j++){
   const a=tri[j],b=tri[(j+1)%3],cut=at.get(edgeId(a,b));
   ring.push({id:a,bc:s.bc[i][j],corner:true});
   if(cut)ring.push({id:cut.id,bc:mix(s.bc[i][j],s.bc[i][(j+1)%3],cut.a===a?cut.t:1-cut.t),corner:false});
  }
  const emit=(...p)=>{f.push(p.map(q=>q.id));bc.push(p.map(q=>q.bc));src.push(s.src[i]);tag.push(s.tag[i]);origin.push(i)};
  if(ring.length===3)emit(...ring);
  else if(ring.length===4){
   const m=ring.findIndex(q=>!q.corner),at=k=>ring[(m+k)%4];
   emit(at(0),at(1),at(2));emit(at(0),at(2),at(3));
  }else if(ring.length===5){
   // One corner lies between both cuts. Triangulate the opposite quad on its shorter diagonal.
   const c=ring.findIndex((q,k)=>q.corner&&!ring[(k+1)%5].corner&&!ring[(k+4)%5].corner),at=k=>ring[(c+k)%5];
   emit(at(4),at(0),at(1));
   const gap=(p,q)=>len(sub(s.v[p.id],s.v[q.id]));
   if(gap(at(1),at(3))<gap(at(2),at(4))){emit(at(1),at(2),at(3));emit(at(1),at(3),at(4))}
   else{emit(at(1),at(2),at(4));emit(at(2),at(3),at(4))}
  }else{
   const first=ring[0].corner?0:1,at=k=>ring[(first+k)%6];
   emit(at(0),at(1),at(5));emit(at(1),at(2),at(3));emit(at(3),at(4),at(5));emit(at(1),at(3),at(5));
  }
 });
 Object.assign(s,{f,src,bc,tag});
 return origin;
}
function refineSurface(s,limit){
 let origin=s.f.map((_,i)=>i);
 for(let pass=0;pass<9;pass++){
  const marks=new Map();
  for(const t of s.f)for(let j=0;j<3;j++){
   const a=t[j],b=t[(j+1)%3];
   if(len(sub(s.v[a],s.v[b]))>limit)marks.set(edgeId(a,b),.5);
  }
  if(!marks.size)break;
  origin=splitEdges(s,marks).map(i=>origin[i]);
 }
 return origin;
}
// Cut the faces listed along value(vertex)=0. Nearly coincident vertices are
// snapped onto the line rather than leaving slivers. Returns which old face each
// new face came from, and the side (+1/-1) of every face that took part.
function cutSurface(s,value,faces){
 const active=faces?new Uint8Array(s.f.length):null;
 if(faces)for(const i of faces)active[i]=1;
 const used=new Set();
 s.f.forEach((t,i)=>{if(!active||active[i])for(const k of t)used.add(k)});
 const val=new Map();
 for(const k of used)val.set(k,value(k));
 const raw=new Map(val);
 s.f.forEach((t,i)=>{
  if(active&&!active[i])return;
  for(let j=0;j<3;j++){
   const a=t[j],b=t[(j+1)%3],x=raw.get(a),y=raw.get(b);
   if(x*y>=0)continue;
   const r=x/(x-y);
   if(r<.09)val.set(a,0);else if(r>.91)val.set(b,0);
  }
 });
 const marks=new Map();
 s.f.forEach((t,i)=>{
  if(active&&!active[i])return;
  for(let j=0;j<3;j++){
   const a=t[j],b=t[(j+1)%3],lo=Math.min(a,b),hi=Math.max(a,b),x=val.get(lo),y=val.get(hi);
   if(x*y<0)marks.set(edgeId(lo,hi),x/(x-y));
  }
 });
 const origin=splitEdges(s,marks);
 const side=s.f.map((t,i)=>{
  if(active&&!active[origin[i]])return 0;
  let best=0;
  for(const k of t){const x=val.get(k)??0;if(Math.abs(x)>Math.abs(best))best=x}
  if(!best)best=t.reduce((sum,k)=>sum+(raw.get(k)??0),0);
  return best>=0?1:-1;
 });
 return {origin,side};
}
function vertexFaces(s){
 const list=s.v.map(()=>[]);
 s.f.forEach((t,i)=>{for(const k of t)list[k].push(i)});
 return list;
}
function neighborLists(s){
 const list=s.v.map(()=>new Set());
 for(const [a,b,c] of s.f){list[a].add(b).add(c);list[b].add(a).add(c);list[c].add(a).add(b)}
 return list.map(x=>[...x]);
}
// Fast-marching distance over the surface from a set of vertices.
function geodesic(s,seeds,around=vertexFaces(s)){
 const d=new Float64Array(s.v.length).fill(Infinity),done=new Uint8Array(s.v.length),heap=[];
 const push=(k,x)=>{
  let i=heap.length;heap.push(null);
  while(i){const up=(i-1)>>1;if(heap[up][1]<=x)break;heap[i]=heap[up];i=up}
  heap[i]=[k,x];
 };
 const pop=()=>{
  const top=heap[0],last=heap.pop();
  if(!heap.length)return top;
  let i=0;
  while(2*i+1<heap.length){
   let c=2*i+1;if(c+1<heap.length&&heap[c+1][1]<heap[c][1])c++;
   if(heap[c][1]>=last[1])break;
   heap[i]=heap[c];i=c;
  }
  heap[i]=last;return top;
 };
 for(const k of seeds){d[k]=0;push(k,0)}
 while(heap.length){
  const [u,x]=pop();
  if(done[u]||x>d[u])continue;
  done[u]=1;
  for(const i of around[u])for(const w of s.f[i]){
   if(done[w])continue;
   const o=s.f[i].find(k=>k!==u&&k!==w);
   let best=x+len(sub(s.v[w],s.v[u]));
   if(done[o]){
    // Unfold the triangle and extend the planar front reaching u and o.
    const a=sub(s.v[u],s.v[o]),b=sub(s.v[w],s.v[o]),h=len(a),bx=dot(a,b)/h,by=Math.sqrt(Math.max(0,dot(b,b)-bx*bx));
    const du=d[u],dv=d[o],px=(dv*dv-du*du+h*h)/(2*h),py2=dv*dv-px*px;
    if(py2>=0){
     const py=-Math.sqrt(py2),t=py/(py-by),hit=px+(bx-px)*t;
     if(hit>=0&&hit<=h)best=Math.min(best,Math.hypot(bx-px,by-py));
    }
   }
   if(best<d[w]-1e-12){d[w]=best;push(w,best)}
  }
 }
 return d;
}
// Average a vertex field over neighbours, weighting short edges more.
function diffuse(s,field,rounds,near=neighborLists(s),fixed){
 let x=Float64Array.from(field);
 const w=near.map((list,i)=>list.map(k=>1/(len(sub(s.v[k],s.v[i]))+1e-6)));
 for(let r=0;r<rounds;r++){
  const y=new Float64Array(x.length);
  for(let i=0;i<x.length;i++){
   if(fixed?.(i)||!near[i].length){y[i]=x[i];continue}
   let sum=0,total=0;
   for(let j=0;j<near[i].length;j++){sum+=w[i][j]*x[near[i][j]];total+=w[i][j]}
   y[i]=.4*x[i]+.6*sum/total;
  }
  x=y;
 }
 return x;
}
// Signed bend per vertex. Positive values mark creases between parts.
function creases(s){
 const normal=s.f.map(t=>{const [a,b,c]=t.map(k=>s.v[k]),n=cross(sub(b,a),sub(c,a));return {n:n.map(x=>x/(len(n)||1)),area:len(n)/2}});
 const bend=new Float64Array(s.v.length),area=new Float64Array(s.v.length);
 s.f.forEach((t,i)=>{for(const k of t)area[k]+=normal[i].area/3});
 for(const [k,list] of edgeFaces(s)){
  if(list.length!==2)continue;
  const a=Math.floor(k/EDGE),b=k%EDGE,[i,j]=list,edge=sub(s.v[b],s.v[a]);
  const far=s.f[j].find(q=>q!==a&&q!==b),up=dot(sub(s.v[far],s.v[a]),normal[i].n);
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(normal[i].n,normal[j].n))))*Math.sign(up)*len(edge)/4;
  bend[a]+=angle;bend[b]+=angle;
 }
 return bend.map((x,k)=>x/(area[k]||1));
}
function facePatches(s,labels,keep=()=>true){
 const edges=edgeFaces(s),near=s.f.map(()=>[]);
 for(const list of edges.values())for(const a of list)for(const b of list)if(a!==b)near[a].push(b);
 const patch=new Int32Array(s.f.length).fill(-1),groups=[];
 s.f.forEach((_,seed)=>{
  if(patch[seed]>=0||!keep(seed))return;
  const list=[seed],id=groups.length;patch[seed]=id;
  for(let q=0;q<list.length;q++)for(const j of near[list[q]])if(patch[j]<0&&keep(j)&&labels[j]===labels[seed]){patch[j]=id;list.push(j)}
  groups.push(list);
 });
 return {patch,groups,near,edges};
}
// Ordered boundary loops, following face winding.
function boundaryLoops(s,faces=s.f.keys()){
 const next=new Map(),list=[...faces],edges=edgeFaces(s,list);
 for(const i of list){
  const t=s.f[i];
  for(let j=0;j<3;j++){
   const a=t[j],b=t[(j+1)%3];
   if(edges.get(edgeId(a,b)).length===1){if(!next.has(a))next.set(a,[]);next.get(a).push(b)}
  }
 }
 const loops=[];
 for(const start of next.keys()){
  while(next.get(start)?.length){
   const loop=[start];let at=next.get(start).pop();
   while(at!==start&&loop.length<1e5){loop.push(at);const out=next.get(at);if(!out?.length)break;at=out.pop()}
   loops.push(loop);
  }
 }
 return loops;
}
function isDisc(s){
 const used=new Set(s.f.flat()),edges=edgeFaces(s);
 let open=0;
 for(const list of edges.values()){if(list.length>2)return false;if(list.length===1)open++}
 if(!open||used.size-edges.size+s.f.length!==1)return false;
 const loops=boundaryLoops(s);
 return loops.length===1&&loops[0].length===open&&new Set(loops[0]).size===open;
}
// Boundary runs that do not follow the mirror plane, in face order.
function openChains(s,mirrored){
 const flat=(a,b)=>mirrored&&s.v[a][0]===0&&s.v[b][0]===0,chains=[];
 for(const loop of boundaryLoops(s)){
  const n=loop.length,on=loop.map((k,i)=>flat(k,loop[(i+1)%n]));
  if(!on.some(Boolean)){chains.push({ids:loop,closed:true});continue}
  for(let i=0;i<n;i++){
   if(on[i]||!on[(i+n-1)%n])continue;
   const ids=[loop[i]];
   for(let j=i;!on[j%n];j++)ids.push(loop[(j+1)%n]);
   chains.push({ids,closed:false});
  }
 }
 return chains;
}
// Close an opening with a soft membrane. Chains that start and end on the
// mirror plane are closed along it, which keeps the full shape symmetric.
function capChain(s,{ids,closed},limit,tag){
 const rim=new Set(ids),count=closed?ids.length:ids.length-1,at=[0],first=s.f.length;
 for(let i=0;i<count;i++)at.push(at[i]+len(sub(s.v[ids[(i+1)%ids.length]],s.v[ids[i]])));
 const around=at[count],hub=[0,0,0];
 for(let i=0;i<count;i++){
  const a=s.v[ids[i]],b=s.v[ids[(i+1)%ids.length]];
  for(let j=0;j<3;j++)hub[j]+=(a[j]+b[j])/2*(at[i+1]-at[i])/around;
 }
 if(!closed)hub[0]=0;
 const rimAt=f=>{
  const x=f*around;let i=0;while(i<count-1&&at[i+1]<x)i++;
  return mix(s.v[ids[i]],s.v[ids[(i+1)%ids.length]],(x-at[i])/(at[i+1]-at[i]||1));
 };
 const add=p=>{s.v.push(p);for(const f of s.fields||[])f.push(0);return s.v.length-1};
 const face=(...t)=>{s.f.push(t);s.src.push(-1);s.bc.push(CORNERS);s.tag.push(tag)};
 const reach=ids.reduce((sum,k)=>sum+len(sub(s.v[k],hub)),0)/ids.length;
 // Rings grade from the opening's own spacing up to the working resolution.
 let ring=ids.map((id,i)=>({id,f:at[i]/around})),space=around/count,t=0;
 for(;;){
  t+=.85*space/reach;space=Math.min(limit,space*1.6);
  const n=Math.round(around*(1-t)/space);
  if(t>=1||n<(closed?6:3))break;
  const next=[];
  for(let i=0;i<n+(closed?0:1);i++){const f=i/n;next.push({id:add(mix(rimAt(f),hub,t)),f})}
  const outer=closed?[...ring,{...ring[0],f:1}]:ring,inner=closed?[...next,{...next[0],f:1}]:next;
  for(let i=0,j=0;i+1<outer.length||j+1<inner.length;){
   if(j+1>=inner.length||(i+1<outer.length&&outer[i+1].f+outer[i].f<=inner[j+1].f+inner[j].f)){face(outer[i+1].id,outer[i].id,inner[j].id);i++}
   else{face(inner[j].id,inner[j+1].id,outer[i].id);j++}
  }
  ring=next;
 }
 const c=add(hub);
 for(let i=0;i<ring.length-(closed?0:1);i++)face(ring[(i+1)%ring.length].id,ring[i].id,c);
 relaxCap(s,first,rim,80);
 fairCap(s,first,rim);
}
// Continue the surrounding curvature across a cap by minimizing its bending.
// Only the vertices of the new patch (faces from `first` on) may move.
function fairCap(s,first,rim){
 const near=neighborLists(s),free=new Set();
 for(const t of s.f.slice(first))for(const k of t)if(!rim.has(k))free.add(k);
 const rows=new Set(free);
 for(const k of rim)rows.add(k);
 const index=new Map([...free].map((k,i)=>[k,i])),n=free.size;
 const eq=[...rows].map(k=>{
  // Ghost neighbours across the mirror plane cancel the sideways component.
  const w=near[k].map(j=>1/(len(sub(s.v[j],s.v[k]))+.2)),total=w.reduce((a,b)=>a+b,0);
  return {k,near:near[k],w:w.map(x=>x/total),rim:rim.has(k)};
 });
 for(let axis=0;axis<3;axis++){
  const x=new Float64Array(n);for(const [k,i] of index)x[i]=s.v[k][axis];
  const held=k=>axis===0&&s.v[k][0]===0;
  const residual=(y,constant)=>eq.map(e=>{
   if(axis===0&&s.v[e.k][0]===0)return 0;
   let r=index.has(e.k)?y[index.get(e.k)]:constant?s.v[e.k][axis]:0;
   e.near.forEach((j,q)=>{r-=e.w[q]*(index.has(j)?y[index.get(j)]:constant?s.v[j][axis]:0)});
   return r;
  });
  const back=r=>{
   const g=new Float64Array(n);
   eq.forEach((e,q)=>{
    if(index.has(e.k))g[index.get(e.k)]+=r[q];
    e.near.forEach((j,c)=>{if(index.has(j))g[index.get(j)]-=e.w[c]*r[q]});
   });
   for(const [k,i] of index)if(held(k))g[i]=0;
   return g;
  };
  let r=back(residual(x,true)).map(v=>-v),p=r.slice(),rr=dotArray(r,r);
  const first=rr;
  for(let it=0;it<120&&rr>1e-10*first&&rr>1e-16;it++){
   const Ap=back(residual(p,false)),a=rr/dotArray(p,Ap);
   if(!Number.isFinite(a))break;
   for(let i=0;i<n;i++){x[i]+=a*p[i];r[i]-=a*Ap[i]}
   const next=dotArray(r,r),beta=next/rr;rr=next;
   for(let i=0;i<n;i++)p[i]=r[i]+beta*p[i];
  }
  for(const [k,i] of index){const q=s.v[k].slice();q[axis]=held(k)?0:x[i];s.v[k]=q}
 }
}
function dotArray(a,b){let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s}
function relaxCap(s,first,rim,rounds){
 const near=new Map();
 s.f.forEach((t,i)=>{if(i>=first)for(const a of t)if(!rim.has(a)){if(!near.has(a))near.set(a,new Set());for(const b of t)if(a!==b)near.get(a).add(b)}});
 for(let r=0;r<rounds;r++)for(const [k,list] of near){
  const p=[0,0,0],middle=s.v[k][0]===0;
  for(const q of list)for(let j=0;j<3;j++)p[j]+=s.v[q][j]/list.size;
  if(middle)p[0]=0;
  s.v[k]=p;
 }
}

// A lighter copy for comparing options: short edges collapse, while the outline,
// the center line and dart lines keep their shape.
function coarsenSurface(s,size){
 const f=s.f.map(t=>t.slice()),live=new Uint8Array(f.length).fill(1),around=vertexFaces(s).map(l=>new Set(l));
 const held=new Set([...(s.slits||[])].flatMap(k=>[Math.floor(k/EDGE),k%EDGE])),limit=1.9*size;
 const normal=t=>{const [a,b,c]=t.map(k=>s.v[k]);return cross(sub(b,a),sub(c,a))};
 const ring=k=>{const near=new Map();for(const i of around[k])for(const w of f[i])if(w!==k)near.set(w,(near.get(w)||0)+1);return near};
 for(let pass=0,moved=1;pass<8&&moved;pass++){
  moved=0;
  for(let a=0;a<s.v.length;a++){
   if(!around[a].size||held.has(a))continue;
   const near=ring(a),rim=[...near].filter(([,c])=>c===1).map(([k])=>k);
   if(rim.length&&rim.length!==2)continue;
   if(rim.length){
    const [p,q]=rim.map(k=>unit3(sub(s.v[k],s.v[a])));
    if(dot(p,q)>-.94||(s.v[a][0]===0&&rim.some(k=>s.v[k][0]!==0)))continue;
   }else if(s.v[a][0]===0)continue;
   const options=(rim.length?rim:[...near.keys()]).map(k=>[k,len(sub(s.v[k],s.v[a]))]).filter(([,d])=>d<size).sort((x,y)=>x[1]-y[1]);
   for(const [b] of options){
    const shared=near.get(b),other=ring(b);let common=0;
    for(const k of near.keys())if(other.has(k))common++;
    if(common!==shared)continue;
    const change=[...around[a]].filter(i=>!f[i].includes(b));
    if(change.some(i=>{
     const old=normal(f[i]),t=f[i].map(k=>k===a?b:k),n=normal(t),l=Math.max(...t.map((k,j)=>len(sub(s.v[k],s.v[t[(j+1)%3]]))));
     return dot(old,n)<.6*len(old)*len(n)||l>limit||len(n)<.12*l*l;
    }))continue;
    for(const i of around[a]){
     if(f[i].includes(b)){live[i]=0;for(const k of f[i])if(k!==a)around[k].delete(i)}
     else{f[i]=f[i].map(k=>k===a?b:k);around[b].add(i)}
    }
    around[a]=new Set();moved++;break;
   }
  }
 }
 const ids=new Map(),out={v:[],f:[],src:[],bc:[],tag:[]};
 f.forEach((t,i)=>{
  if(!live[i])return;
  out.f.push(t.map(k=>{if(!ids.has(k)){ids.set(k,out.v.length);out.v.push(s.v[k])}return ids.get(k)}));
  out.src.push(-1);out.bc.push(CORNERS);out.tag.push(0);
 });
 if(s.slits?.size)out.slits=new Set([...s.slits].map(k=>edgeId(ids.get(Math.floor(k/EDGE)),ids.get(k%EDGE))));
 return out;
}
