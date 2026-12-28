// All segmentation inputs are positions and triangle connectivity in model space.
function unit3(d){
 const magnitude=len(d)||1;
 return d.map(x=>x/magnitude);
}
function average(points){
 const sum=[0,0,0];
 for(const p of points)for(let j=0;j<3;j++)sum[j]+=p[j];
 return sum.map(x=>x/points.length);
}

// Sample local thickness with inward rays. Ignore unrelated shells, including detached markings.
function measureThickness(faces,centers,normals,info){
 const planes=faces.map(([a,b,c])=>{
  const u=sub(b,a),v=sub(c,a),n=cross(u,v);
  const inv=1/dot(n,n);
  return {a,n,x:cross(v,n).map(t=>t*inv),y:cross(n,u).map(t=>t*inv)};
 });
 const samples=new Map();
 const pitch=Math.max(...centers.map(len))/15;
 return centers.map((p,i)=>{
  const cell=p.map(x=>Math.round(x/pitch)).join(',')+'_'+normals[i].map(x=>Math.round(x)).join(',');
  if(samples.has(cell))return samples.get(cell);
  const d=normals[i];
  let nearest=Infinity;
  for(const j of info.ofFace[i].faces){
   if(j===i)continue;
   const {a,n,x,y}=planes[j];
   const denom=n[0]*d[0]+n[1]*d[1]+n[2]*d[2];
   if(Math.abs(denom)<1e-12)continue;
   const t=((p[0]-a[0])*n[0]+(p[1]-a[1])*n[1]+(p[2]-a[2])*n[2])/denom;
   if(t<=1e-6||t>=nearest)continue;
   const dx=p[0]-a[0]-t*d[0],dy=p[1]-a[1]-t*d[1],dz=p[2]-a[2]-t*d[2];
   const r=x[0]*dx+x[1]*dy+x[2]*dz;
   if(r<0||r>1)continue;
   const s=y[0]*dx+y[1]*dy+y[2]*dz;
   if(s>=0&&r+s<=1)nearest=t;
  }
  samples.set(cell,nearest);return nearest;
 });
}
function regionGraph(m,info){
 const faces=m.f.map(tri=>tri.map(id=>m.v[id]));
 const centers=faces.map(average);
 const raw=faces.map(([a,b,c])=>cross(sub(b,a),sub(c,a)));
 const areas=raw.map(n=>len(n)/2);
 const normals=raw.map((n,i)=>unit3(n).map(x=>x*info.signs[i]));
 const thickness=measureThickness(faces,centers,normals,info);
 const adjacency=faces.map(()=>new Map());
 for(const edge of m.edges.values()){
  const [a,b]=edge.faces;
  if(b==null)continue;
  const bend=dot(sub(normals[a],normals[b]),unit3(sub(centers[a],centers[b])));
  const ratio=thickness[a]/thickness[b];
  const change=Number.isFinite(ratio)?Math.min(1,Math.abs(Math.log(ratio))):0;
  const width=len(sub(m.v[edge.a],m.v[edge.b]));
  const score=width*Math.exp(-10*Math.max(0,-bend)-1.5*change-.6*Math.abs(bend));
  adjacency[a].set(b,score);adjacency[b].set(a,score);
 }
 return {centers,areas,adjacency};
}

// Build a hierarchy once. Narrow, concave or rapidly thinning connections merge last.
function mergeTree(graph){
 const {areas,adjacency}=graph;
 const mass=areas.slice(),links=adjacency.map(n=>new Map(n));
 const history=[],heap=[],version=areas.map(()=>0);

 function push(i,j){
  const contact=links[i].get(j);
  const score=Math.max(contact,Math.sqrt(Math.min(mass[i],mass[j]))*.10)*(mass[i]**-1.32+mass[j]**-1.32);
  const entry={i,j,score,vi:version[i],vj:version[j]};
  let index=heap.length;
  while(index){
   const up=(index-1)>>1;
   if(heap[up].score>=score)break;
   heap[index]=heap[up];index=up;
  }
  heap[index]=entry;
 }
 function pop(){
  const top=heap[0],last=heap.pop();
  if(!heap.length)return top;
  let i=0;
  while(2*i+1<heap.length){
   let child=2*i+1;
   if(child+1<heap.length&&heap[child+1].score>heap[child].score)child++;
   if(heap[child].score<=last.score)break;
   heap[i]=heap[child];i=child;
  }
  heap[i]=last;return top;
 }
 links.forEach((row,i)=>{for(const j of row.keys())if(i<j)push(i,j)});
 while(heap.length){
  const {i,j,vi,vj}=pop();
  if(version[i]!==vi||version[j]!==vj)continue;
  let src=i,dst=j;
  version[i]++;version[j]++;
  if(mass[src]>mass[dst])[src,dst]=[dst,src];
  history.push([src,dst]);
  mass[dst]+=mass[src];

  links[dst].delete(src);
  for(const [k,contact] of links[src]){
   if(k===dst)continue;
   const combined=(links[dst].get(k)||0)+contact;
   links[k].delete(src);links[k].set(dst,combined);links[dst].set(k,combined);
  }
  for(const k of links[dst].keys())push(dst,k);
 }
 return history;
}
function segmentSurface(m,info,target,cache){
 if(!cache.graph){
  cache.graph=regionGraph(m,info);
  cache.history=mergeTree(cache.graph);
 }
 const {graph,history}=cache;
 const parent=m.f.map((_,i)=>i);
 // Reserve a region for each disconnected island. Fold tiny detail islands into the nearest piece.

 const largest=Math.max(...info.parts.map(p=>p.area));
 const major=info.parts.filter(p=>p.area>=largest*.09);
 const minor=new Set(info.parts.filter(p=>!major.includes(p)).flatMap(p=>p.faces));
 const quotas=new Map(info.parts.map(p=>[p,1]));
 for(let i=major.length;i<target;i++){
  const part=major.reduce((a,b)=>Math.sqrt(a.area*a.faces.length)/quotas.get(a)>=Math.sqrt(b.area*b.faces.length)/quotas.get(b)?a:b);
  quotas.set(part,quotas.get(part)+1);
 }
 const remaining=new Map(info.parts.map(p=>[p,p.faces.length]));
 for(const [a,b] of history){
  const part=info.ofFace[a];
  if(remaining.get(part)<=quotas.get(part))continue;
  parent[a]=b;
  remaining.set(part,remaining.get(part)-1);
 }
 const labels=parent.map(i=>{while(parent[i]!==i)i=parent[i];return i});
 if(minor.size<m.f.length){
  for(const part of info.parts){
   if(!minor.has(part.faces[0]))continue;
   const center=average(part.faces.map(i=>graph.centers[i]));
   let best=Infinity,near;
   graph.centers.forEach((p,i)=>{
    if(minor.has(i))return;
    const d=sub(p,center),r=dot(d,d);
    if(r<best){best=r;near=i}
   });
   for(const i of part.faces)labels[i]=labels[near];
  }
 }
 return labels;
}

function regionList(labels){
 const groups=new Map();
 labels.forEach((label,i)=>{
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(i);
 });
 return [...groups].map(([id,faces])=>({id,faces}));
}

// Place the dividing contour between two taps using surface travel cost.
function splitPart(graph,labels,first,second){
 const id=labels[first],pending=new Set(),distance=new Map([[first,0],[second,0]]);
 const next=Math.max(...labels)+1;
 const side=new Map([[first,id],[second,next]]);
 labels.forEach((label,i)=>{if(label===id)pending.add(i)});
 while(pending.size){
  let at,lowest=Infinity;
  for(const i of pending)if(distance.get(i)<lowest){at=i;lowest=distance.get(i)}
  if(at==null)break;
  pending.delete(at);
  for(const [other,affinity] of graph.adjacency[at]){
   if(!pending.has(other))continue;
   const travel=len(sub(graph.centers[at],graph.centers[other]));
   const cost=lowest+travel*(1+Math.min(8,travel/(affinity+1e-9)));
   if(cost<(distance.get(other)??Infinity)){
    distance.set(other,cost);side.set(other,side.get(at));
   }
  }
 }
 if(distance.get(second)===0&&first!==second){
  const result=labels.map((v,i)=>side.get(i)??v);
  if(result.filter(v=>v===next).length>=2&&result.filter(v=>v===id).length>=2)return result;
 }
 return labels;
}
function sectionHull(points){
 const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 function chain(list){
  const result=[];
  for(const p of list){
   while(result.length>1){
    const b=result[result.length-1],a=result[result.length-2];
    if(det(sub(b,a),sub(p,a))>1e-9)break;
    result.pop();
   }
   result.push(p);
  }
  result.pop();return result;
 }
 return chain(sorted).concat(chain(sorted.reverse()));
}
function sectionProfile(m,faces){
 const ids=[...new Set(faces.flatMap(i=>m.f[i]))];
 const vertices=ids.map(i=>m.v[i]),center=average(vertices);
 const centered=vertices.map(p=>sub(p,center));
 // Find the principal length and width axes, independent of import orientation.
 const covariance=[0,1,2].map(i=>[0,1,2].map(j=>centered.reduce((s,p)=>s+p[i]*p[j],0)));
 function axis(exclude){
  function project(v){
   const w=covariance.map(row=>dot(row,v));
   return exclude?w.map((x,i)=>x-exclude[i]*dot(w,exclude)):w;
  }
  let v=covariance.map(project).sort((a,b)=>len(b)-len(a))[0];
  for(let n=0;n<22;n++)v=unit3(project(v));
  return v;
 }
 const along=axis(),wide=axis(along),deep=cross(along,wide);
 const local=centered.map(p=>[dot(p,wide),dot(p,deep),dot(p,along)]);
 const byId=new Map(ids.map((id,i)=>[id,local[i]]));
 const edges=new Map();
 for(const i of faces)m.f[i].forEach((a,j)=>{
  const b=m.f[i][(j+1)%3];
  edges.set(key(a,b),[byId.get(a),byId.get(b)]);
 });
 const span=k=>Math.max(...local.map(p=>p[k]))-Math.min(...local.map(p=>p[k]));
 const length=span(2),start=Math.min(...local.map(p=>p[2]));
 const slices=[];
 for(let t=0;t<21;t++){
  const z=start+length*(t+.5)/21,ring=[];
  for(const [a,b] of edges.values()){
   if((a[2]>z)===(b[2]>z))continue;
   const fraction=(z-a[2])/(b[2]-a[2]);
   ring.push([a[0]+fraction*(b[0]-a[0]),a[1]+fraction*(b[1]-a[1])]);
  }
  const hull=sectionHull(ring);
  const perimeter=hull.reduce((s,p,i)=>s+len(sub(p,hull[(i+1)%hull.length])),0);
  slices.push(perimeter/(2*Math.PI));
 }
 const radii=slices.map((r,i)=>((slices[i-1]??r)+2*r+(slices[i+1]??r))/4);
 const silhouette=sectionHull(local.map(([x,y,z])=>[x,z]));
 return {radii,length,silhouette,thin:span(1)<.5*span(0),center};
}

// Each gore takes an equal share of the measured circumference. Compensate
// longitudinal distance for slope so adjoining edges have equal arc length.
function templateOutline(profile,count){
 if(count===2)return profile.silhouette;
 const right=[[0,0]],radii=[0,...profile.radii,0];
 let y=0;
 for(let i=1;i<radii.length;i++){
  const dr=radii[i]-radii[i-1];
  const dz=profile.length/profile.radii.length*(i===1||i===radii.length-1 ? .5 : 1);
  y+=Math.sqrt(dz*dz+dr*dr*(1-(Math.PI/count)**2));
  right.push([Math.PI*radii[i]/count,y]);
 }
 return right.concat(right.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
}
function smoothPath(poly){
 const mid=(a,b)=>a.map((v,k)=>(v+b[k])/2);
 const point=p=>p.map(x=>x.toFixed(3)).join(' ');
 return 'M'+point(mid(poly[poly.length-1],poly[0]))+poly.map((p,i)=>' Q'+point(p)+' '+point(mid(p,poly[(i+1)%poly.length]))).join('')+' Z';
}
const partColors=['#80c6b1','#ecaa85','#92b9df','#e6cc72','#c5a1d7','#ed9fa9','#81c9d4','#bfca83','#e1ac65','#afbcce'];
function draftParts(groups,width,height,gap){
 let y=6,x=6,row=0,count=0,body='',used=0;
 const pieces=[];
 groups.forEach((g,index)=>{
  const copies=g.count;
  const outline=templateOutline(g.profile,copies);
  const min=k=>Math.min(...outline.map(p=>p[k]));
  const span=k=>Math.max(...outline.map(p=>p[k]))-min(k);
  const w=span(0)+gap*2,h=span(1)+gap*2+6;
  pieces.push({w,h,index,path:smoothPath(outline),dx:gap-min(0),dy:gap-min(1),copies});
 });
 pieces.sort((a,b)=>b.h-a.h);
 for(const {w,h,index,path,dx,dy,copies} of pieces){
  for(let i=1;i<=copies;i++){
   if(x+w+6>width){x=6;y+=row+5;row=0}
   const color=partColors[index%partColors.length];
   body+='<g data-part="'+index+'" transform="translate('+x+' '+y+')"><text font-size="3.3" y="4">R'+(index+1)+' · '+i+'/'+copies+'</text><g transform="translate('+dx+' '+(dy+6)+')">';
   // Nested strokes form a rounded parallel cut edge at the chosen allowance.
   body+='<path d="'+path+'" fill="'+color+'" stroke="#193c33" stroke-linejoin="round" stroke-width="'+(2*gap+.5)+'"/>';
   body+='<path d="'+path+'" fill="'+color+'" stroke="'+color+'" stroke-linejoin="round" stroke-width="'+2*gap+'"/>';
   body+='<path d="'+path+'" fill="none" stroke="#193c33" stroke-width=".32" stroke-dasharray="2 1"/></g></g>';
   x+=w+5;row=Math.max(row,h);used=Math.max(used,x+1);count++;
  }
 }
 y+=row+7;
 body+='<rect x="6" y="'+y+'" width="25" height="25" stroke="black" fill="none" stroke-width=".3"/><text x="9" y="'+(y+14)+'" font-size="4">25 mm</text>';
 const required=Math.ceil(y+31),wide=Math.ceil(used);
 const box='0 0 '+Math.max(width,wide)+' '+Math.max(required,height);
 return {count,required,wide,body,box,source:'<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+height+'mm" viewBox="'+box+'">'+body+'</svg>'};
}
