// Mesh coordinates and drawing coordinates are millimetres.
const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.hypot(...a);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const det=(a,b)=>a[0]*b[1]-a[1]*b[0], key=(a,b)=>[Math.min(a,b),Math.max(a,b)].join('-');
// Models above the first limit are simplified when opened; above the second they are refused.
const MODEL_LIMIT=6000,MODEL_MOST=250000;
function parseOBJ(s){
 const v=[],f=[];
 for(let line of s.split(/\r?\n/)){
 let [tag,...w]=line.split('#')[0].trim().split(/\s+/);
 if(tag==='v'){let p=w.slice(0,3).map(Number);if(p.length!==3||!p.every(Number.isFinite))throw Error('Invalid vertex');v.push(p)}
 if(tag==='f'){let ids=w.map(t=>Number(t.split('/')[0])).map(i=>i<0?v.length+i:i-1);
 if(ids.length<3||ids.some(i=>!Number.isInteger(i)||!v[i]))throw Error('Invalid face');
 for(let j=1;j+1<ids.length;j++)f.push([ids[0],ids[j],ids[j+1]])}
 if(f.length>MODEL_MOST||v.length>3*MODEL_MOST)throw Error('This model has more than '+MODEL_MOST.toLocaleString('en-US')+' triangles. Reduce it in a 3D editor first.');
 }
 if(!f.length)throw Error('No faces found');
 const indices=new Map(),points=[];
 const remap=v.map(p=>{
  const id=p.join(',');
  if(!indices.has(id)){indices.set(id,points.length);points.push(p)}
  return indices.get(id);
 });
 return {v:points,f:f.map(face=>face.map(i=>remap[i]))};
}
function meshData(mesh){
 const {v,f}=mesh,edges=new Map();
 const normals=f.map((tri,i)=>{
 let [a,b,c]=tri.map(k=>v[k]),n=cross(sub(b,a),sub(c,a)),size=len(n);
 if(!(size>1e-24))throw Error('Degenerate triangle in model');
 tri.forEach((a,j)=>{let b=tri[(j+1)%3],k=key(a,b);if(!edges.has(k))edges.set(k,{k,a,b,faces:[]});edges.get(k).faces.push(i)});
 return n.map(x=>x/size)});
 for(let e of edges.values()){if(e.faces.length>2)throw Error('Non-manifold edge. Repair the OBJ before import.');
 e.angle=e.faces.length===2?Math.acos(Math.max(-1,Math.min(1,dot(...e.faces.map(i=>normals[i])))))*180/Math.PI:180}
 return {...mesh,edges};
}
// Grow convex nets. Reflect each neighbouring triangle across its shared boundary.
// Reject concave outlines so the exterior offset remains simple and unambiguous.
function unfold(m,limit,cuts,forced=new Set()){
 const used=new Set(),panels=[],joined=new Set();
 function place(a,b,ia,ib,ic,sign){
 const axis=sub(b,a),d=len(axis),u=axis.map(x=>x/d),ab=sub(m.v[ib],m.v[ia]),ac=sub(m.v[ic],m.v[ia]);
 const x=dot(ac,ab)/d,y=sign*len(cross(ab,ac))/d;
 return [a[0]+u[0]*x-u[1]*y,a[1]+u[1]*x+u[0]*y]}
 const priority=new Set();
 for(const k of forced)for(const face of m.edges.get(k)?.faces||[])priority.add(face);
 for(const seed of new Set([...priority,...m.f.keys()])){
 if(used.has(seed))continue;
 let [a,b,c]=m.f[seed],d=len(sub(m.v[a],m.v[b])),p=new Map([[a,[0,0]],[b,[d,0]],[c,place([0,0],[d,0],a,b,c,1)]]);
 let ring=[a,b,c],faces=[seed];used.add(seed);
 for(const manual of [true,false])for(let j=0;j<ring.length;j++){
 let u=ring[j],v=ring[(j+1)%ring.length],e=m.edges.get(key(u,v)),next=e.faces.find(i=>!used.has(i));
 if(next===undefined||cuts.has(e.k)||manual!==forced.has(e.k))continue;
 if(!manual&&(priority.has(next)||e.angle>limit+1e-6))continue;
 let w=m.f[next].find(i=>i!==u&&i!==v);if(p.has(w))continue;
 p.set(w,place(p.get(u),p.get(v),u,v,w,-1));
 const trial=ring.slice();trial.splice(j+1,0,w);
 if(trial.some((id,i)=>{let q=p.get(id),r=p.get(trial[(i+1)%trial.length]),s=p.get(trial[(i+2)%trial.length]);return det(sub(r,q),sub(s,r))<-1e-6})){p.delete(w);continue}
 ring=trial;faces.push(next);used.add(next);joined.add(e.k);j=-1;
 }
 panels.push({ids:ring,points:ring.map(i=>p.get(i)),faces});
 }return {panels,joined};
}
function offset(poly,gap){return poly.map((p,i)=>{
 const unit=(a,b)=>{let d=sub(b,a),l=len(d);return [d[1]/l,-d[0]/l]};
 let a=unit(poly[(i+poly.length-1)%poly.length],p),b=unit(p,poly[(i+1)%poly.length]),s=gap/(1+dot(a,b));
 return [p[0]+s*(a[0]+b[0]),p[1]+s*(a[1]+b[1])];})}

function oriented(panel,angle,gap){
 const t=angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
 const points=panel.points.map(([x,y])=>[x*c-y*s,x*s+y*c]);
 const outer=offset(points,gap),xs=outer.map(p=>p[0]),ys=outer.map(p=>p[1]);
 return {angle,points,outer,w:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
}
// Compare several shelf orders. Explicit grain choices always win.
function packPanels(panels,gap,width,mode,locks){
 const choices=panels.map((p,i)=>{
  const pinned=locks.get(p.faces.join(','));
  const angles=pinned!=null?[pinned]:mode==='auto'?[0,90]:[Number(mode)];
  const options=angles.map(a=>oriented(p,a,gap));
  const fitting=options.filter(o=>o.w+14<=width);
  return {i,options:fitting.length?fitting:options};
 });
 let best;
 for(const strategy of ['original','wide','tall','adaptive']){
  const order=choices.map(({i,options})=>{
   const preferred=options.reduce((a,b)=>strategy==='tall'?(a.w<=b.w?a:b):strategy==='original'?a:(a.height<=b.height?a:b));
   return {i,preferred,options};
  });
  if(strategy!=='original')order.sort((a,b)=>b.preferred.height-a.preferred.height);
  let x=7,y=7,row=0;
  const items=[];
  for(const {i,preferred,options} of order){
   let piece=preferred;
   if(strategy==='adaptive'){
    const cost=o=>x+o.w+7<=width?Math.max(row,o.height):row+7+o.height;
    piece=options.reduce((a,b)=>cost(a)<=cost(b)?a:b);
   }
   if(x+piece.w+7>width){x=7;y+=row+7;row=0}
   items.push({i,...piece,x,y});
   row=Math.max(row,piece.height);x+=piece.w+7;
  }
  const used=y+row+7;
  if(!best||used<best.used)best={items,used};
 }
 for(const item of best.items)panels[item.i].angle=item.angle;
 return best;
}

// Compare reflected boundary vertices, independent of internal triangulation.
function reflection(m,panels,axis){
 const scale=Math.max(...m.v.map(len))*1e-5||1;
 const signature=p=>p.map(x=>Math.round(x/scale)).join('/');
 const lookup=new Map(m.v.map((p,i)=>[signature(p),i]));
 const map=m.v.map(p=>lookup.get(signature(p.map((x,k)=>k===axis?-x:x))));
 const sorted=ids=>ids.slice().sort((a,b)=>a-b).join(',');
 const byBoundary=new Map(panels.map((p,i)=>[sorted(p.ids),i]));
 const pairs=panels.map((p,i)=>{
  const reflected=p.ids.map(id=>map[id]);
  if(reflected.includes(undefined))return;
  const j=byBoundary.get(sorted(reflected));
  if(j===undefined||i===j)return;
  const target=panels[j];
  const points=reflected.map(id=>target.points[target.ids.indexOf(id)]);
  const a=sub(p.points[1],p.points[0]),b=sub(points[1],points[0]);
  const sense=Math.sign(det(a,sub(p.points[2],p.points[0]))*det(b,sub(points[2],points[0])))||1;
  const rotation=Math.atan2(b[1],b[0])-sense*Math.atan2(a[1],a[0]);
  return {j,mirror(angle){
   const degrees=90-rotation*180/Math.PI-sense*(90-angle);
   return (Math.round(degrees*100)/100%360+360)%360;
  }};
 });
 return {pairs,map,axis,score:pairs.filter(Boolean).length};
}
function bestReflection(m,panels,axis){
 if(axis!=='auto')return reflection(m,panels,Number(axis));
 return [0,1,2].map(k=>reflection(m,panels,k)).sort((a,b)=>b.score-a.score)[0];
}
function assemblyGroups(m,layout,info){
 const separate=info.parts.length>1;
 const groups=(separate?info.parts:layout.panels).map(part=>{
  const ids=new Set(part.faces.flatMap(i=>m.f[i]));
  const center=[0,0,0];
  for(const id of ids)for(let j=0;j<3;j++)center[j]+=m.v[id][j]/ids.size;
  const area=part.faces.reduce((sum,i)=>{
   const [a,b,c]=m.f[i].map(id=>m.v[id]);
   return sum+len(cross(sub(b,a),sub(c,a)))/2;
  },0);
  return {center,area,faces:part.faces,pieces:[]};
 }).sort((a,b)=>a.area-b.area);
 const ofFace=[];
 groups.forEach((g,i)=>g.faces.forEach(face=>ofFace[face]=i));
 layout.panels.forEach((p,i)=>groups[ofFace[p.faces[0]]].pieces.push(i));
 return {groups,ofFace,separate};
}
function explodeMesh(mesh,assembly,amount,size){
 if(!amount)return mesh;
 const {groups,ofFace}=assembly;
 const v=[],byVertex=new Map();
 const f=mesh.f.map((face,i)=>{
  const group=ofFace[mesh.parents?.[i]??i],center=groups[group].center;
  const length=len(center);
  return face.map(id=>{
   const k=group+'-'+id;
   if(!byVertex.has(k)){
    byVertex.set(k,v.length);
    v.push(mesh.v[id].map((x,j)=>x+amount*(center[j]+.27*size*center[j]/(length||1))));
   }
   return byVertex.get(k);
  });
 });
 return {...mesh,v,f,original:mesh};
}
