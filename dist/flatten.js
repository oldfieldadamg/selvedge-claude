// Flatten a disc-shaped panel. Triangles stay as rigid as possible while stiff
// boundary links hold every sewing edge at its length on the model, so both
// sides of a seam agree. Vertices in `fold` stay on the line u=0.
function sparse(n,entries){
 // entries: Map(edgeId -> weight) of a symmetric graph Laplacian
 const count=new Int32Array(n+1),diag=new Float64Array(n);
 for(const [k] of entries){count[Math.floor(k/EDGE)+1]++;count[k%EDGE+1]++}
 for(let i=0;i<n;i++)count[i+1]+=count[i];
 const at=count.slice(),col=new Int32Array(count[n]),val=new Float64Array(count[n]);
 for(const [k,w] of entries){
  const a=Math.floor(k/EDGE),b=k%EDGE;
  col[at[a]]=b;val[at[a]++]=w;col[at[b]]=a;val[at[b]++]=w;diag[a]+=w;diag[b]+=w;
 }
 return {n,row:count,col,val,diag};
}
// Conjugate gradients with a diagonal preconditioner. `fixed` rows keep their value.
function solveGraph(A,b,x,fixed,shift,steps,tolerance=1e-7){
 const {n,row,col,val}=A,D=new Float64Array(n),r=new Float64Array(n),p=new Float64Array(n),q=new Float64Array(n);
 for(let i=0;i<n;i++)D[i]=A.diag[i]+(typeof shift==='number'?shift:shift[i]);
 const free=fixed?Float64Array.from(fixed,f=>f?0:1):null;
 for(let i=0;i<n;i++){
  let s=D[i]*x[i];
  for(let k=row[i],end=row[i+1];k<end;k++)s-=val[k]*x[col[k]];
  r[i]=(b[i]-s)*(free?free[i]:1);
 }
 let rz=0;
 for(let i=0;i<n;i++){p[i]=r[i]/D[i];rz+=r[i]*p[i]}
 const stop=tolerance*tolerance*(rz+1e-30);
 for(let it=0;it<steps&&rz>stop&&rz>1e-18;it++){
  let pq=0;
  for(let i=0;i<n;i++){
   let s=D[i]*p[i];
   for(let k=row[i],end=row[i+1];k<end;k++)s-=val[k]*p[col[k]];
   if(free)s*=free[i];
   q[i]=s;pq+=p[i]*s;
  }
  if(!(pq>0))break;
  const a=rz/pq;let next=0;
  for(let i=0;i<n;i++){x[i]+=a*p[i];const e=r[i]-=a*q[i];next+=e*e/D[i]}
  const beta=next/rz;rz=next;
  for(let i=0;i<n;i++)p[i]=r[i]/D[i]+beta*p[i];
 }
 return x;
}
// Reverse Cuthill-McKee numbering keeps the factor of a panel narrow.
function narrowOrder({n,row,col}){
 const degree=i=>row[i+1]-row[i],order=new Int32Array(n),seen=new Uint8Array(n);let count=0;
 const spread=(start,mark)=>{
  const list=[start];mark[start]=1;
  for(let q=0;q<list.length;q++){
   const near=[];
   for(let k=row[list[q]];k<row[list[q]+1];k++)if(!mark[col[k]]){mark[col[k]]=1;near.push(col[k])}
   near.sort((a,b)=>degree(a)-degree(b));for(const j of near)list.push(j);
  }
  return list;
 };
 for(let i=0;i<n;i++){
  if(seen[i])continue;
  let start=i;
  for(let t=0;t<2;t++){const far=spread(start,seen.slice());start=far[far.length-1]}
  for(const j of spread(start,seen))order[count++]=j;
 }
 return order.reverse();
}
// Direct factor of (graph Laplacian + shift). `fixed` rows hold a given value.
function factorGraph(A,shift,fixed,order=narrowOrder(A)){
 const {n,row,col,val,diag}=A,place=new Int32Array(n),first=new Int32Array(n),at=new Int32Array(n+1);
 for(let i=0;i<n;i++)place[order[i]]=i;
 for(let i=0;i<n;i++){
  const g=order[i];let low=i;
  if(!fixed?.[g])for(let k=row[g];k<row[g+1];k++)if(!fixed?.[col[k]]&&place[col[k]]<low)low=place[col[k]];
  first[i]=low;at[i+1]=at[i]+i-low+1;
 }
 const L=new Float64Array(at[n]);
 for(let i=0;i<n;i++){
  const g=order[i],base=at[i]-first[i];
  if(fixed?.[g]){L[base+i]=1;continue}
  L[base+i]=diag[g]+shift;
  for(let k=row[g];k<row[g+1];k++){const j=place[col[k]];if(j<i&&!fixed?.[col[k]])L[base+j]-=val[k]}
  for(let j=first[i];j<i;j++){
   const other=at[j]-first[j];let s=L[base+j];
   for(let k=Math.max(first[i],first[j]);k<j;k++)s-=L[base+k]*L[other+k];
   L[base+j]=s/L[other+j];
  }
  let d=L[base+i];for(let k=first[i];k<i;k++)d-=L[base+k]*L[base+k];
  L[base+i]=Math.sqrt(Math.max(d,1e-12));
 }
 const y=new Float64Array(n),z=new Float64Array(n);
 const solve=(b,x)=>{
  for(let i=0;i<n;i++){
   const g=order[i],base=at[i]-first[i];let s;
   if(fixed?.[g])s=x[g];
   else{s=b[g];if(fixed)for(let k=row[g];k<row[g+1];k++)if(fixed[col[k]])s+=val[k]*x[col[k]]}
   for(let k=first[i];k<i;k++)s-=L[base+k]*y[k];
   y[i]=s/L[base+i];
  }
  for(let i=n-1;i>=0;i--){
   const base=at[i]-first[i],s=y[i]/=L[base+i];
   for(let k=first[i];k<i;k++)y[k]-=L[base+k]*s;
  }
  for(let i=0;i<n;i++)x[order[i]]=y[i];
  return x;
 };
 // Two right-hand sides in one pass over the factor.
 solve.both=(b,x,c,w)=>{
  for(let i=0;i<n;i++){
   const g=order[i],base=at[i]-first[i],d=L[base+i];let s=b[g],t=c[g];
   for(let k=first[i],q=base+k;k<i;k++,q++){const l=L[q];s-=l*y[k];t-=l*z[k]}
   y[i]=s/d;z[i]=t/d;
  }
  for(let i=n-1;i>=0;i--){
   const base=at[i]-first[i],d=L[base+i],s=y[i]/=d,t=z[i]/=d;
   for(let k=first[i],q=base+k;k<i;k++,q++){const l=L[q];y[k]-=l*s;z[k]-=l*t}
  }
  for(let i=0;i<n;i++){x[order[i]]=y[i];w[order[i]]=z[i]}
 };
 return solve;
}
function flattenPanel(s,options={}){
 const n=s.v.length,m=s.f.length,rounds=options.rounds??40,stiff=options.stiff??6;
 const loops=boundaryLoops(s);
 if(loops.length!==1)return null;
 let loop=loops[0];
 const fold=options.fold||null;
 const rest=new Float64Array(6*m),cot=new Float64Array(3*m),area=new Float64Array(m);
 let total=0;
 for(let i=0;i<m;i++){
  const t=s.f[i],a=s.v[t[0]],e=sub(s.v[t[1]],a),g=sub(s.v[t[2]],a),l=len(e)||1e-9,x=dot(g,e)/l,y=len(cross(e,g))/l;
  rest[6*i+2]=l;rest[6*i+4]=x;rest[6*i+5]=y;
  area[i]=l*y/2;total+=area[i];
  const pts=[[0,0],[l,0],[x,y]];
  for(let j=0;j<3;j++){
   const o=pts[j],p=pts[(j+1)%3],q=pts[(j+2)%3],u=[p[0]-o[0],p[1]-o[1]],w=[q[0]-o[0],q[1]-o[1]];
   cot[3*i+j]=Math.max(.04,Math.min(6,(u[0]*w[0]+u[1]*w[1])/Math.max(1e-9,Math.abs(u[0]*w[1]-u[1]*w[0]))/2));
  }
 }
 const span=k=>len(sub(s.v[loop[k]],s.v[loop[(k+1)%loop.length]]));
 // Start from a fold-free convex embedding.
 const u=new Float64Array(n),v=new Float64Array(n),pinned=new Uint8Array(n);
 for(const k of loop)pinned[k]=1;
 let straight=0;
 if(fold){
  const on=loop.map((k,i)=>fold.has(k)&&fold.has(loop[(i+1)%loop.length]));
  const shift=on.findIndex((x,i)=>x&&!on[(i+loop.length-1)%loop.length]);
  if(shift<0)return null;
  loop=loop.slice(shift).concat(loop.slice(0,shift));
  while(straight<loop.length&&fold.has(loop[straight])&&fold.has(loop[(straight+1)%loop.length]))straight++;
  if(straight>=loop.length)return null;
 }
 let foldLength=0,curve=0;
 for(let k=0;k<loop.length;k++)if(k<straight)foldLength+=span(k);else curve+=span(k);
 const radius=Math.sqrt(total/Math.PI*(fold?2:1));
 for(let k=0,x=0,y=0;k<loop.length;k++){
  if(k<straight){u[loop[k]]=0;v[loop[k]]=radius*(1-2*x/foldLength);x+=span(k)}
  else{
   const t=fold?-Math.PI/2+Math.PI*y/curve:2*Math.PI*y/curve;
   u[loop[k]]=radius*Math.cos(t);v[loop[k]]=radius*Math.sin(t);
   if(fold&&k===straight){u[loop[k]]=0;v[loop[k]]=-radius}
   y+=span(k);
  }
 }
 if(options.start){
  // Continue from an earlier layout of a larger piece.
  u.set(options.start.u);v.set(options.start.v);
  if(fold)for(let k=0;k<=straight&&k<loop.length;k++)u[loop[k]]=0;
 }else{
 const spring=new Map();
 for(const [a,b,c] of s.f)for(const [p,q] of [[a,b],[b,c],[c,a]])spring.set(edgeId(p,q),1/(len(sub(s.v[p],s.v[q]))+1e-6));
 const zero=new Float64Array(n),embed=factorGraph(sparse(n,spring),0,pinned);
 embed(zero,u);embed(zero,v);
 }
 // The convex start fixes orientation; the counter-clockwise loop gives positive areas.
 const weights=new Map();
 const add=(a,b,w)=>{const k=edgeId(a,b);weights.set(k,(weights.get(k)||0)+w)};
 s.f.forEach((t,i)=>{for(let j=0;j<3;j++)add(t[(j+1)%3],t[(j+2)%3],cot[3*i+j])});
 const links=[];
 for(let k=0;k<loop.length;k++){
  const a=loop[k],b=loop[(k+1)%loop.length];
  links.push([a,b,span(k)*(options.scale?.get(edgeId(a,b))??1),stiff]);add(a,b,stiff);
 }
 for(const [a,b,l,w] of options.links||[]){links.push([a,b,l,w]);add(a,b,w)}
 const A=sparse(n,weights),bu=new Float64Array(n),bv=new Float64Array(n),onFold=new Uint8Array(n);
 if(fold)for(let k=0;k<=straight&&k<loop.length;k++)onFold[loop[k]]=1;
 const shift=1e-4,order=narrowOrder(A),solveV=factorGraph(A,shift,null,order),solveU=fold?factorGraph(A,shift,onFold,order):solveV;
 const wasU=new Float64Array(n),wasV=new Float64Array(n),tri=new Int32Array(3*m),hold=new Float64Array(6*m),ends=new Int32Array(2*links.length),size=new Float64Array(links.length);
 for(let i=0;i<m;i++)for(let j=0;j<3;j++){
  const p=(j+1)%3,q=(j+2)%3,w=cot[3*i+j];tri[3*i+j]=s.f[i][j];
  hold[6*i+2*j]=w*(rest[6*i+2*q]-rest[6*i+2*p]);hold[6*i+2*j+1]=w*(rest[6*i+2*q+1]-rest[6*i+2*p+1]);
 }
 links.forEach(([a,b,l,w=stiff],i)=>{ends[2*i]=a;ends[2*i+1]=b;size[i]=w*l});
 for(let r=0;r<rounds;r++){
  wasU.set(u);wasV.set(v);
  for(let i=0;i<n;i++){bu[i]=shift*u[i];bv[i]=shift*v[i]}
  for(let i=0;i<m;i++){
   // Turn the triangle's own shape to where its corners are now.
   const p=tri[3*i],q=tri[3*i+1],o=tri[3*i+2],x0=hold[6*i],y0=hold[6*i+1],x1=hold[6*i+2],y1=hold[6*i+3],x2=hold[6*i+4],y2=hold[6*i+5];
   const e0=u[o]-u[q],g0=v[o]-v[q],e1=u[p]-u[o],g1=v[p]-v[o],e2=u[q]-u[p],g2=v[q]-v[p];
   let c=x0*e0+y0*g0+x1*e1+y1*g1+x2*e2+y2*g2,d=x0*g0-y0*e0+x1*g1-y1*e1+x2*g2-y2*e2;
   const h=Math.sqrt(c*c+d*d)||1;c/=h;d/=h;
   const a0=c*x0-d*y0,b0=d*x0+c*y0,a1=c*x1-d*y1,b1=d*x1+c*y1,a2=c*x2-d*y2,b2=d*x2+c*y2;
   bu[o]+=a0-a1;bv[o]+=b0-b1;bu[p]+=a1-a2;bv[p]+=b1-b2;bu[q]+=a2-a0;bv[q]+=b2-b0;
  }
  for(let i=0;i<size.length;i++){
   const a=ends[2*i],b=ends[2*i+1],x=u[b]-u[a],y=v[b]-v[a],h=size[i]/(Math.sqrt(x*x+y*y)||1);
   bu[b]+=h*x;bu[a]-=h*x;bv[b]+=h*y;bv[a]-=h*y;
  }
  if(solveU===solveV)solveV.both(bu,u,bv,v);else{solveU(bu,u);solveV(bv,v)}
  // Further rounds change nothing once the piece lies still.
  let moved=0;for(let i=0;i<n;i++){const x=Math.abs(u[i]-wasU[i]),y=Math.abs(v[i]-wasV[i]);if(x>moved)moved=x;if(y>moved)moved=y}
  if(moved<.015)break;
 }
 return {u,v,loop,straight,...strainOf(s,u,v,rest,area),area:total};
}
// Principal stretches of the flat piece relative to the model surface.
function strainOf(s,u,v,rest,area){
 const strain=new Float64Array(s.f.length),order=[];
 let flips=0,sum=0,total=0;
 s.f.forEach(([a,b,c],i)=>{
  const l=rest[6*i+2],x=rest[6*i+4],y=rest[6*i+5]||1e-9;
  const m00=(u[b]-u[a])/l,m10=(v[b]-v[a])/l,m01=((u[c]-u[a])-m00*x)/y,m11=((v[c]-v[a])-m10*x)/y;
  const e=(m00+m11)/2,f=(m00-m11)/2,g=(m10+m01)/2,h=(m10-m01)/2,q=Math.hypot(e,h),r=Math.hypot(f,g);
  const hi=q+r,lo=q-r;
  // Needle triangles carry no useful strain signal.
  const skip=area[i]<1e-5;
  if(lo<=0&&!skip)flips+=area[i];
  strain[i]=skip?0:Math.abs(hi-1)>Math.abs(1-lo)?hi-1:lo-1;
  if(!skip){sum+=area[i]*((hi-1)**2+(lo-1)**2)/2;total+=area[i];order.push(i)}
 });
 order.sort((a,b)=>Math.abs(strain[a])-Math.abs(strain[b]));
 let run=0,p95=0;
 for(const i of order){run+=area[i];p95=Math.abs(strain[i]);if(run>=.95*total)break}
 return {strain,flips:flips/total,rms:Math.sqrt(sum/total),p95};
}

// Round off features too small to sew. Two passes of the same filter restore
// the size of larger forms, so limbs keep their girth while fingers merge.
// `radius` may differ from vertex to vertex.
function roundSurface(s,radius,mirrored){
 const at=Array.isArray(radius)?(a,b)=>radius[a]*radius[b]:()=>radius*radius;
 const n=s.v.length,mass=new Float64Array(n),links=new Map();
 for(const t of s.f){
  const p=t.map(k=>s.v[k]),area=len(cross(sub(p[1],p[0]),sub(p[2],p[0])))/2;
  for(let j=0;j<3;j++){
   mass[t[j]]+=area/3;
   const a=sub(p[(j+1)%3],p[j]),b=sub(p[(j+2)%3],p[j]),w=Math.max(.02,Math.min(8,dot(a,b)/Math.max(1e-9,len(cross(a,b)))/2)),k=edgeId(t[(j+1)%3],t[(j+2)%3]);
   links.set(k,(links.get(k)||0)+w*at(t[(j+1)%3],t[(j+2)%3]));
  }
 }
 for(let i=0;i<n;i++)mass[i]=Math.max(mass[i],1e-6);
 const A=sparse(n,links),flat=mirrored?Uint8Array.from(s.v,p=>p[0]===0?1:0):null;
 const smooth=x=>{const b=x.map((v,i)=>v*mass[i]);return solveGraph(A,b,Float64Array.from(x),null,mass,120,1e-5)};
 const smoothX=x=>{const b=x.map((v,i)=>v*mass[i]),y=Float64Array.from(x);return solveGraph(A,b,y,flat,mass,120,1e-5)};
 const out=[0,1,2].map(k=>{
  const run=k===0&&flat?smoothX:smooth,x=Float64Array.from(s.v,p=>p[k]),h=run(x),g=run(h);
  return h.map((v,i)=>2*v-g[i]);
 });
 s.v=s.v.map((p,i)=>[flat?.[i]?0:out[0][i],out[1][i],out[2][i]]);
 return s;
}
// Rounding would shrink a leg thinner than its own radius to a thread. Tubes a
// quarter as long as the model get a smaller radius; short ones, such as fingers
// and bills, are still rounded off.
function gentleRadius(s,radius,mirrored=false){
 const n=s.v.length,shell=coarsenSurface(subSurface(s,[...s.f.keys()]),2.2),around=vertexFaces(s),near=neighborLists(s),limit=2.1*radius,thick=new Float64Array(n).fill(Infinity);
 // Triangles near a point are looked up in a grid of cells.
 const cell=limit,grid=new Map(),slot=(x,y,z)=>(x+512)*1048576+(y+512)*1024+z+512;
 // Half a model is as thick as the whole one, so the other half counts as well.
 const other=mirrored?shell.v.map(([x,y,z])=>[-x,y,z]):null;
 for(const side of other?[shell.v,other]:[shell.v])for(const t of shell.f){
  const [a,b,c]=t.map(k=>side[k]),one={a,u:sub(b,a),w:sub(c,a)},from=[0,1,2].map(k=>Math.floor(Math.min(a[k],b[k],c[k])/cell)),to=[0,1,2].map(k=>Math.floor(Math.max(a[k],b[k],c[k])/cell));
  for(let x=from[0];x<=to[0];x++)for(let y=from[1];y<=to[1];y++)for(let z=from[2];z<=to[2];z++){const k=slot(x,y,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(one)}
 }
 for(let i=0;i<n;i++){
  const o=s.v[i],d=[0,0,0];
  for(const j of around[i]){const [a,b,c]=s.f[j].map(k=>s.v[k]),x=cross(sub(b,a),sub(c,a));for(let k=0;k<3;k++)d[k]-=x[k]}
  if(mirrored&&o[0]===0)d[0]=0;
  const l=len(d)||1;for(let k=0;k<3;k++)d[k]/=l;
  const far=[0,1,2].map(k=>o[k]+limit*d[k]),from=[0,1,2].map(k=>Math.floor(Math.min(o[k],far[k])/cell)),to=[0,1,2].map(k=>Math.floor(Math.max(o[k],far[k])/cell));let best=limit;
  for(let x=from[0];x<=to[0];x++)for(let y=from[1];y<=to[1];y++)for(let z=from[2];z<=to[2];z++)for(const {a,u,w} of grid.get(slot(x,y,z))||[]){
   const hx=d[1]*w[2]-d[2]*w[1],hy=d[2]*w[0]-d[0]*w[2],hz=d[0]*w[1]-d[1]*w[0],e=u[0]*hx+u[1]*hy+u[2]*hz;if(Math.abs(e)<1e-9)continue;
   const q0=o[0]-a[0],q1=o[1]-a[1],q2=o[2]-a[2],p=(q0*hx+q1*hy+q2*hz)/e;if(p<0||p>1)continue;
   const g0=q1*u[2]-q2*u[1],g1=q2*u[0]-q0*u[2],g2=q0*u[1]-q1*u[0],r=(d[0]*g0+d[1]*g1+d[2]*g2)/e;if(r<0||p+r>1)continue;
   const t=(w[0]*g0+w[1]*g1+w[2]*g2)/e;if(t>.25&&t<best)best=t;
  }
  if(best<limit)thick[i]=best;
 }
 // A re-moulded model has lost its small detail already. What is thin there is
 // an ear, a fin or a leg, and it keeps its size.
 if(s.soft&&!s.limb){const out=Array.from(thick,t=>Math.min(radius,.22*t));return out.some(r=>r<radius)?Array.from(diffuse(s,out,2,near)):radius}
 const out=new Array(n).fill(radius),seen=new Uint8Array(n);let changed=false;
 for(let seed=0;seed<n;seed++){
  if(seen[seed]||thick[seed]===Infinity)continue;
  const list=[seed];seen[seed]=1;for(let q=0;q<list.length;q++)for(const k of near[list[q]])if(!seen[k]&&thick[k]<Infinity){seen[k]=1;list.push(k)}
  if(list.length<12)continue;
  // Length by the farthest pair, girth by area: a fin is wide, a tube is not.
  const far=p=>list.reduce((b,k)=>len(sub(s.v[k],p))>len(sub(s.v[b],p))?k:b,list[0]),a=s.v[far(s.v[seed])],b=s.v[far(a)],long=len(sub(a,b)),on=new Set(list);
  // Within a limb, only a limb that is thin all along counts.
  if(s.limb&&list.length<.55*n)continue;
  const mean=list.reduce((x,k)=>x+thick[k],0)/list.length,area=s.f.reduce((x,t,i)=>x+(t.every(k=>on.has(k))?triangleArea(s,i):0),0);
  if(long<(s.limb?4*mean:Math.max(25,7*mean))||area/long>4.2*mean)continue;
  for(const k of list)out[k]=Math.min(radius,.22*thick[k]);changed=true;
 }
 return changed?Array.from(diffuse(s,out,2,near)):radius;
}
// Places where a flat outline runs over itself. Such a piece cannot be cut out.
// Loops shorter than `slack` are roughness of the cut edge, not a tangle.
function outlineKnots(u,v,loop,slack=0){
 const n=loop.length;let count=0;
 const run=new Float64Array(n+1);for(let i=0;i<n;i++){const a=loop[i],b=loop[(i+1)%n];run[i+1]=run[i]+Math.hypot(u[a]-u[b],v[a]-v[b])}
 const small=(i,j)=>{const d=run[j]-run[i+1];return Math.min(d,run[n]-run[j+1]+run[i])<slack};
 for(let i=0;i<n;i++){
  const a=loop[i],b=loop[(i+1)%n],ax=u[a],ay=v[a],bx=u[b],by=v[b],x0=Math.min(ax,bx),x1=Math.max(ax,bx),y0=Math.min(ay,by),y1=Math.max(ay,by);
  for(let j=i+2;j<n;j++){
   if(!i&&j===n-1)continue;
   const c=loop[j],d=loop[(j+1)%n],cx=u[c],cy=v[c],dx=u[d],dy=v[d];
   if(cx<x0&&dx<x0||cx>x1&&dx>x1||cy<y0&&dy<y0||cy>y1&&dy>y1)continue;
   if(((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))*((bx-ax)*(dy-ay)-(by-ay)*(dx-ax))<0&&((dx-cx)*(ay-cy)-(dy-cy)*(ax-cx))*((dx-cx)*(by-cy)-(dy-cy)*(bx-cx))<0&&!(slack&&small(i,j)))count++;
  }
 }
 return count;
}
// Ties that hold an outline to the bends it has on the surface itself: a short
// stretch of edge is unrolled on its own, and its ends are kept that far apart.
function edgeTies(s,loop,weight){
 const n=loop.length,at=new Map(loop.map((k,i)=>[k,i])),angle=new Float64Array(n),links=[];
 for(const t of s.f)for(let j=0;j<3;j++){
  const i=at.get(t[j]);if(i==null)continue;
  const a=sub(s.v[t[(j+1)%3]],s.v[t[j]]),b=sub(s.v[t[(j+2)%3]],s.v[t[j]]);
  angle[i]+=Math.acos(Math.max(-1,Math.min(1,dot(a,b)/((len(a)*len(b))||1))));
 }
 for(const span of [2,4,8])if(n>3*span)for(let i=0;i<n;i++){
  let x=0,y=0,turn=0;
  for(let j=0;j<span;j++){
   const l=len(sub(s.v[loop[(i+j)%n]],s.v[loop[(i+j+1)%n]]));
   x+=l*Math.cos(turn);y+=l*Math.sin(turn);turn+=Math.PI-angle[(i+j+1)%n];
  }
  links.push([loop[i],loop[(i+span)%n],Math.hypot(x,y),weight]);
 }
 return links;
}
// A knotted outline is laid out again with ties, as gently as untangles it.
function untangle(piece,flat,fold){
 let best=flat,count=outlineKnots(flat.u,flat.v,flat.loop);
 for(const weight of [1,3,9,27]){
  if(!count)break;
  const next=flattenPanel(piece,{rounds:60,fold,links:edgeTies(piece,flat.loop,weight)});if(!next)continue;
  const knots=outlineKnots(next.u,next.v,next.loop);
  if(knots<count){best=next;count=knots}
 }
 return combEdge(best);
}
// Where the edge makes a tiny loop, a few stitches long, its points are laid back
// in line between the two that lead in and out. Points on the fold stay there.
function combEdge(flat,most=8){
 const {loop,straight}=flat,n=loop.length,u=Float64Array.from(flat.u),v=Float64Array.from(flat.v),turn=(a,b,c)=>(u[b]-u[a])*(v[c]-v[a])-(v[b]-v[a])*(u[c]-u[a]),fixed=i=>straight>0&&i<=straight;let changed=false;
 for(let round=0;round<6;round++){
  let hit=false;
  for(let i=0;i<n;i++)for(let span=2;span<=12&&span<n/3;span++){
   const a=loop[i],b=loop[(i+1)%n],c=loop[(i+span)%n],d=loop[(i+span+1)%n];
   if(!(turn(a,b,c)*turn(a,b,d)<0&&turn(c,d,a)*turn(c,d,b)<0))continue;
   let long=0,held=false;for(let k=1;k<=span;k++){const p=loop[(i+k)%n],q=loop[(i+k+1)%n];if(k<span)long+=Math.hypot(u[p]-u[q],v[p]-v[q]);if(fixed((i+k)%n))held=true}
   if(long>most||held)continue;
   for(let k=1;k<=span;k++){const p=loop[(i+k)%n],t=k/(span+1);u[p]=u[a]+t*(u[d]-u[a]);v[p]=v[a]+t*(v[d]-v[a])}
   hit=changed=true;
  }
  if(!hit)break;
 }
 return changed?{...flat,u,v}:flat;
}
function insideLoop(x,y,loop){
 let odd=false;
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){const [a,b]=loop[i],[c,d]=loop[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)odd=!odd}
 return odd;
}
// Narrowest crossing of a flat piece between two substantial parts of its edge.
// Thin necks and slivers are hard to sew and turn, whatever their strain.
function narrowest({u,v,loop,straight},slit=()=>false){
 const n=loop.length,at=[0];
 for(let i=0;i<n;i++){const a=loop[i],b=loop[(i+1)%n];at.push(at[i]+Math.hypot(u[b]-u[a],v[b]-v[a]))}
 const total=at[n],step=Math.max(1,Math.floor(n/60)),pts=[];
 for(let i=0;i<n;i+=step)pts.push(i);
 const edge=loop.map(k=>[u[k],v[k]]);let best=Infinity;
 for(let x=0;x<pts.length;x++)for(let y=x+1;y<pts.length;y++){
  const i=pts[x],j=pts[y],a=edge[i],b=edge[j],p=i<=straight&&straight>0,q=j<=straight&&straight>0;
  if((p&&q)||(slit(loop[i])&&slit(loop[j])))continue;
  let d=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const run=at[j]-at[i],arc=Math.min(run,total-run);
  if(d>=best||arc<.14*total||arc<2.6*d)continue;
  if(p||q)d*=2;
  if(d<best&&insideLoop((a[0]+b[0])/2,(a[1]+b[1])/2,edge))best=d;
 }
 return best;
}
