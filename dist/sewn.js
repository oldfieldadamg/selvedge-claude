// Virtual sewing. The finished flat pieces are joined along their seams and
// filled like a cushion, and the result is compared with the model. This is an
// independent check: it only uses the flat shapes a person would cut.
//
// Cloth resists stretching and hardly resists being squeezed, since it wrinkles.
// Each round fits every flat triangle into space at no more than its own size,
// then finds the positions that agree best with all of them (local and global
// steps, as in the flattening), while the filling pushes outward.
const FILLING=.0022;
// How much a direction must shrink to its own length; squeezing is nearly free.
const snug=y=>{const l=Math.sqrt(Math.max(1e-9,y));return l>1?1/l:(l+.12*(1-l))/l};
function sewPart(part,pieces,{rounds=130,filling=FILLING}={}){
 const s=part.surface,n=s.v.length,x=[0,1,2].map(k=>Float64Array.from(s.v,p=>p[k])),tri=[],weights=new Map(),used=new Uint8Array(n);
 const link=(a,b,w)=>{const k=edgeId(a,b);weights.set(k,(weights.get(k)||0)+w)};
 for(const q of pieces){
  const {piece,flat}=q.assessed;
  piece.f.forEach((t,i)=>{
   const [a,b,c]=t,ids=t.map(k=>piece.from[k]);
   let p=[flat.u[b]-flat.u[a],flat.v[b]-flat.v[a]],g=[flat.u[c]-flat.u[a],flat.v[c]-flat.v[a]],det=p[0]*g[1]-p[1]*g[0];
   if(Math.abs(det)<1e-4)return;
   const pts=[[0,0],p,g],cot=[0,1,2].map(j=>{const o=pts[j],u=pts[(j+1)%3],w=pts[(j+2)%3],d=(u[0]-o[0])*(w[0]-o[0])+(u[1]-o[1])*(w[1]-o[1]);return Math.max(.05,Math.min(5,d/Math.abs(det)/2))});
   for(let j=0;j<3;j++)link(ids[(j+1)%3],ids[(j+2)%3],cot[j]);
   for(const k of ids)used[k]=1;
   tri.push({ids,cot,pts,inv:[g[1]/det,-g[0]/det,-p[1]/det,p[0]/det]});
  });
 }
 if(!tri.length)return null;
 // The open end of a limb is held where it is sewn to the body.
 const rim=new Uint8Array(n),half=new Uint8Array(n);let held=0;
 for(const [a,b] of boundaryEdges(s)){
  if(part.mirrored&&s.v[a][0]===0&&s.v[b][0]===0){half[a]=half[b]=1;continue}
  rim[a]=rim[b]=1;held++;
 }
 for(let i=0;i<n;i++)if(!used[i])rim[i]=1;
 const A=sparse(n,weights),shift=1e-3,order=narrowOrder(A),solveSide=factorGraph(A,shift,Uint8Array.from(rim,(r,i)=>r||half[i]?1:0),order),solve=held||rim.some(Boolean)?factorGraph(A,shift,rim,order):factorGraph(A,shift,null,order);
 const b=[0,1,2].map(()=>new Float64Array(n)),old=x.map(q=>q.slice()),push=filling/6;
 const count=tri.length,ids=Int32Array.from(tri.flatMap(t=>t.ids)),cot=Float64Array.from(tri.flatMap(t=>t.cot)),pts=Float64Array.from(tri.flatMap(t=>t.pts.flat())),inv=Float64Array.from(tri.flatMap(t=>t.inv));
 let moved=0;
 for(let r=0;r<rounds;r++){
  for(let k=0;k<3;k++)for(let i=0;i<n;i++)b[k][i]=shift*x[k][i];
  const [x0,x1,x2]=x,[b0,b1,b2]=b;
  for(let i=0;i<count;i++){
   const p=ids[3*i],q=ids[3*i+1],o=ids[3*i+2],i0=inv[4*i],i1=inv[4*i+1],i2=inv[4*i+2],i3=inv[4*i+3];
   const e0=x0[q]-x0[p],e1=x1[q]-x1[p],e2=x2[q]-x2[p],g0=x0[o]-x0[p],g1=x1[o]-x1[p],g2=x2[o]-x2[p];
   // The two columns say where the flat x and y directions point in space.
   const c0=e0*i0+g0*i2,c1=e1*i0+g1*i2,c2=e2*i0+g2*i2,d0=e0*i1+g0*i3,d1=e1*i1+g1*i3,d2=e2*i1+g2*i3;
   const m=c0*c0+c1*c1+c2*c2,h=c0*d0+c1*d1+c2*d2,w=d0*d0+d1*d1+d2*d2;
   const mid=(m+w)/2,far=Math.sqrt((m-w)*(m-w)/4+h*h),t=.5*Math.atan2(2*h,m-w),C=Math.cos(t),S=Math.sin(t),f0=snug(mid+far),f1=snug(mid-far);
   const m00=f0*C*C+f1*S*S,m01=(f0-f1)*C*S,m11=f0*S*S+f1*C*C;
   const r0=c0*m00+d0*m01,r1=c1*m00+d1*m01,r2=c2*m00+d2*m01,s0=c0*m01+d0*m11,s1=c1*m01+d1*m11,s2=c2*m01+d2*m11;
   for(let j=0;j<3;j++){
    const y=ids[3*i+(j+1)%3],z=ids[3*i+(j+2)%3],k=cot[3*i+j],u=k*(pts[6*i+2*((j+2)%3)]-pts[6*i+2*((j+1)%3)]),v=k*(pts[6*i+2*((j+2)%3)+1]-pts[6*i+2*((j+1)%3)+1]);
    const p0=r0*u+s0*v,p1=r1*u+s1*v,p2=r2*u+s2*v;b0[z]+=p0;b1[z]+=p1;b2[z]+=p2;b0[y]-=p0;b1[y]-=p1;b2[y]-=p2;
   }
   const n0=push*(e1*g2-e2*g1),n1=push*(e2*g0-e0*g2),n2=push*(e0*g1-e1*g0);
   b0[p]+=n0;b1[p]+=n1;b2[p]+=n2;b0[q]+=n0;b1[q]+=n1;b2[q]+=n2;b0[o]+=n0;b1[o]+=n1;b2[o]+=n2;
  }
  moved=0;
  for(let k=0;k<3;k++){
   old[k].set(x[k]);(k||!part.mirrored?solve:solveSide)(b[k],x[k]);
   for(let i=0;i<n;i++)moved=Math.max(moved,Math.abs(x[k][i]-old[k][i]));
  }
  if(moved<.004&&r>20)break;
 }
 const out=s.v.map((p,i)=>used[i]?[part.mirrored&&half[i]?0:x[0][i],x[1][i],x[2][i]]:p.slice());
 // A free shape may have drifted a little. Lay it back over the model.
 if(!held){const c=average(out),d=average(s.v),move=[part.mirrored?0:d[0]-c[0],d[1]-c[1],d[2]-c[2]];for(const p of out)for(let k=0;k<3;k++)p[k]+=move[k]}
 return out;
}
const enclosed=(v,f)=>f.reduce((a,t)=>a+dot(v[t[0]],cross(v[t[1]],v[t[2]]))/6,0);
// Where the cloth of a sewn part went, for a point near it.
function carriedBy(host){
 const s=host.surface,find=surfaceFinder(s.v,s.f,3),half=host.mirrored||host.pair;
 return p=>{
  const m=half&&p[0]<0?-1:1,r=find([m*p[0],p[1],p[2]],30);if(r.face<0)return null;
  const move=[0,0,0];s.f[r.face].forEach((k,j)=>{const w=[1-r.u-r.w,r.u,r.w][j];for(let i=0;i<3;i++)move[i]+=w*(host.sewn[k][i]-s.v[k][i])});
  move[0]*=m;return {d:r.d,move};
 };
}
// A solid moves in one piece with the cloth right under its edge.
function seatShift(v,carry,middle){
 const near=v.map(carry).filter(Boolean).sort((a,b)=>a.d-b.d);if(!near.length)return null;
 const some=near.slice(0,Math.max(6,Math.ceil(near.length/8))),move=[0,1,2].map(k=>some.reduce((a,q)=>a+q.move[k],0)/some.length);
 if(middle)move[0]=0;return move;
}
// Every part was sewn where it was planned, but filling pushes the cloth under
// it outward. Parts, patches and small solids ride along with what holds them.
function seatParts(plan){
 const {parts}=plan,done=new Set([0]),carry=new Map(),by=i=>{if(!carry.has(i))carry.set(i,carriedBy(parts[i]));return carry.get(i)};
 const seat=i=>{
  if(done.has(i))return;done.add(i);
  const part=parts[i],own=plan.pieces.find(q=>q.sockets.some(k=>k.part===i))?.part,j=part.host??own??0;if(j===i)return;
  seat(j);if(!parts[j].sewn)return;
  const at=part.surface.v;
  if(part.flat){part.sewn=at.map(p=>{const c=by(j)(p);return c?p.map((x,k)=>x+c.move[k]):p.slice()});return}
  const move=part.sewn&&seatShift(at,by(j),part.mirrored);
  if(move)part.sewn=part.sewn.map(p=>p.map((x,k)=>x+move[k]));
 };
 parts.forEach((_,i)=>seat(i));
 for(const t of plan.trimMeshes||[])if(parts[t.part]?.sewn&&!parts[t.part].flat){const move=seatShift(t.s.v,by(t.part),t.middle);if(move)t.sewn=t.s.v.map(p=>p.map((x,k)=>x+move[k]))}
}
// Sew every part and measure it against the shape it was planned on. Distances
// are in planner units: a hundredth of the model's longest side.
function sewUp(plan,options){
 let sum=0,area=0;const far=[];
 plan.parts.forEach((part,index)=>{
  if(part.flat)return;
  const own=plan.pieces.filter(p=>p.part===index),lead=part.follow&&plan.parts[part.twin].free,v=lead?lead.map(part.follow):own.length?sewPart(part,own,options):null;if(!v)return;
  part.sewn=part.free=v;
  // Likeness is judged by the limb as it was, before it was made even.
  const s=part.surface,goal=part.goal||s,find=surfaceFinder(goal.v,goal.f,3),double=part.pair||part.mirrored?2:1,share=new Float64Array(v.length);
  s.f.forEach((t,i)=>{const a=triangleArea(s,i)/3;for(const k of t)share[k]+=a});
  let mine=0,most=0;v.forEach((p,i)=>{const d=Math.sqrt(find(p,30).d);mine+=share[i]*d;most+=share[i];far.push([d,double*share[i]])});
  part.off=mine/most;part.fill=enclosed(v,s.f)/enclosed(s.v,s.f);
  sum+=double*mine;area+=double*most;
 });
 seatParts(plan);
 far.sort((a,b)=>a[0]-b[0]);let run=0,worst=0;for(const [d,a] of far){run+=a;worst=d;if(run>=.95*area)break}
 return area?{mean:sum/area,worst}:null;
}
