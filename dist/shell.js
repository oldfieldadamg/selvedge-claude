// Signed tetrahedral volumes require an oriented, closed shell.
function shellVolume(mesh){
 const edges=new Map(),neighbors=mesh.f.map(()=>[]);
 let total=0;
 mesh.f.forEach(([a,b,c],i)=>{
  total+=dot(mesh.v[a],cross(mesh.v[b],mesh.v[c]))/6;
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const k=key(u,v),old=edges.get(k);
   if(old){if(old.u===u||old.paired)old.invalid=true;old.paired=true;neighbors[i].push(old.i);neighbors[old.i].push(i)}
   else edges.set(k,{u,i});
  }
 });
 if([...edges.values()].some(e=>!e.paired||e.invalid))return 0;
 const seen=new Set([0]),stack=[0];while(stack.length){for(const i of neighbors[stack.pop()])if(!seen.has(i)){seen.add(i);stack.push(i)}}
 return seen.size===mesh.f.length?total:0;
}
// Subdivide the sewn shell, apply outward loading, and project directional edge-length constraints.
function inflate(m,layout,amount,lengthStretch,crossStretch,turned,volume){
 const v=m.v.map(p=>p.slice()),f=[],parents=[],mids=new Map(),springs=new Map();
 const panelOf=[];layout.panels.forEach(p=>p.faces.forEach(i=>panelOf[i]=p));
 function midpoint(a,b){const k=key(a,b);if(!mids.has(k)){mids.set(k,v.length);v.push(v[a].map((x,j)=>(x+v[b][j])/2))}return mids.get(k)}
 m.f.forEach(([a,b,c],i)=>{
  const p=panelOf[i],flat=new Map(p.ids.map((id,j)=>[id,p.points[j]]));
  const mid=(u,w)=>{const id=midpoint(u,w);flat.set(id,flat.get(u).map((x,j)=>(x+flat.get(w)[j])/2));return id};
  const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
  for(const tri of [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]]){
   f.push(tri);parents.push(i);
   tri.forEach((u,j)=>{
    const w=tri[(j+1)%3],k=key(u,w),d=sub(flat.get(w),flat.get(u)),rest=len(sub(v[u],v[w]));
    const radians=(p.angle??(turned?90:0))*Math.PI/180;
    const across=(d[0]*Math.cos(radians)-d[1]*Math.sin(radians))**2/dot(d,d);
    const max=rest*(1+amount*(crossStretch*across+lengthStretch*(1-across))/100);
    if(springs.has(k))springs.get(k).max=Math.min(max,springs.get(k).max);else springs.set(k,{u,w,rest,max});
   });
  }
 });
 const links=[...springs.values()],info=typeof volume==='object'?volume:analyzeParts(m);
 const steps=[],directions=f.map((tri,i)=>{
  const parent=parents[i];
  for(const id of tri)steps[id]=info.ofFace[parent].scale*amount*.006;
  return info.signs[parent];
 });
 for(let iteration=0;iteration<24;iteration++){
  const normals=v.map(()=>[0,0,0]);
  for(const [index,[a,b,c]] of f.entries()){const n=cross(sub(v[b],v[a]),sub(v[c],v[a]));for(const id of [a,b,c])for(let j=0;j<3;j++)normals[id][j]+=directions[index]*n[j]}
  normals.forEach((n,i)=>{const l=len(n)||1;for(let j=0;j<3;j++)v[i][j]+=(steps[i]||0)*n[j]/l});
  for(let pass=0;pass<3;pass++)for(const {u,w,rest,max} of links){
   const delta=sub(v[w],v[u]),l=len(delta)||1,goal=Math.min(max,Math.max(rest*.98,l)),factor=(l-goal)/(2*l);
   for(let j=0;j<3;j++){v[u][j]+=delta[j]*factor;v[w][j]-=delta[j]*factor}
  }
 }
 return {v,f,parents};
}

// Resolve winding per connected component without reordering texture corners.
function analyzeParts(m){
 const signs=[],parts=[],ofFace=[];
 for(let seed=0;seed<m.f.length;seed++){
  if(signs[seed])continue;
  const part={faces:[],closed:true,volume:0,area:0},stack=[seed];
  signs[seed]=1;
  parts.push(part);
  while(stack.length){
   const i=stack.pop(),face=m.f[i], [a,b,c]=face.map(id=>m.v[id]);
   ofFace[i]=part;
   part.faces.push(i);
   part.volume+=signs[i]*dot(a,cross(b,c))/6;
   part.area+=len(cross(sub(b,a),sub(c,a)))/2;
   face.forEach((u,j)=>{
    const w=face[(j+1)%3],other=m.edges.get(key(u,w)).faces.find(k=>k!==i);
    if(other===undefined){part.closed=false;return}
    const next=m.f[other],same=next[(next.indexOf(u)+1)%3]===w;
    const sign=same?-signs[i]:signs[i];
    if(!signs[other]){signs[other]=sign;stack.push(other)}
    else if(signs[other]!==sign)part.closed=false;
   });
  }
  if(Math.abs(part.volume)<1e-9)part.closed=false;
  const direction=part.closed?Math.sign(part.volume):1;
  part.scale=part.closed?Math.cbrt(Math.abs(part.volume)):Math.sqrt(part.area)/2;
  for(const i of part.faces)signs[i]*=direction;
 }
 return {parts,signs,ofFace,open:parts.filter(p=>!p.closed).length};
}
function filledLitres(shell,info){
 let volume=0;
 shell.f.forEach(([a,b,c],i)=>{
  const parent=shell.parents?.[i]??i;
  if(info.ofFace[parent].closed)volume+=info.signs[parent]*dot(shell.v[a],cross(shell.v[b],shell.v[c]))/6;
 });
 return Math.abs(volume)/1e6;
}

// Compare the deformed subdivided edge lengths of one panel with its sewn dimensions.
function panelStretch(panel,mesh,shell){
 if(!shell.parents)return '';
 let max=0;
 for(const face of panel.faces){
  const ids=mesh.f[face],corners=shell.f[4*face+3];
  for(let j=0;j<3;j++){
   const a=ids[j],b=ids[(j+1)%3],mid=shell.v[corners[j]];
   const actual=len(sub(shell.v[a],mid))+len(sub(shell.v[b],mid));
   max=Math.max(max,actual/len(sub(mesh.v[a],mesh.v[b]))-1);
  }
 }
 return ' · peak edge extension '+(max*100).toFixed(1)+'%';
}
