// Very detailed models are reduced when they are opened. Edges are collapsed in
// order of how little that moves the surface, then the original colors are
// copied onto the simpler shape.
const MODEL_TARGET=5000;

// Nearest point on a triangle mesh, looked up in a grid of cells.
function surfaceFinder(v,f,cell){
 const grid=new Map(),slot=(x,y,z)=>(x+4096)*67108864+(y+4096)*8192+z+4096,at=x=>Math.floor(x/cell),stamp=new Int32Array(f.length);let turn=0;
 f.forEach((t,i)=>{
  const lo=[0,1,2].map(k=>at(Math.min(v[t[0]][k],v[t[1]][k],v[t[2]][k]))),hi=[0,1,2].map(k=>at(Math.max(v[t[0]][k],v[t[1]][k],v[t[2]][k])));
  for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){const k=slot(x,y,z),g=grid.get(k);if(g)g.push(i);else grid.set(k,[i])}
 });
 const out={d:Infinity,face:-1,u:0,w:0};
 const probe=(i,x,y,z)=>{
  const a=v[f[i][0]],b=v[f[i][1]],c=v[f[i][2]],e0=b[0]-a[0],e1=b[1]-a[1],e2=b[2]-a[2],g0=c[0]-a[0],g1=c[1]-a[1],g2=c[2]-a[2],p0=x-a[0],p1=y-a[1],p2=z-a[2];
  const ee=e0*e0+e1*e1+e2*e2,eg=e0*g0+e1*g1+e2*g2,gg=g0*g0+g1*g1+g2*g2,pe=p0*e0+p1*e1+p2*e2,pg=p0*g0+p1*g1+p2*g2,det=ee*gg-eg*eg;
  let u=det>1e-14?(gg*pe-eg*pg)/det:-1,w=det>1e-14?(ee*pg-eg*pe)/det:-1;
  if(u<0||w<0||u+w>1){
   // Outside the triangle: the nearest point is on one of its sides.
   let best=Infinity;const side=(s,t)=>{const q0=p0-s*e0-t*g0,q1=p1-s*e1-t*g1,q2=p2-s*e2-t*g2,d=q0*q0+q1*q1+q2*q2;if(d<best){best=d;u=s;w=t}};
   side(Math.max(0,Math.min(1,pe/(ee||1))),0);side(0,Math.max(0,Math.min(1,pg/(gg||1))));
   const hh=ee-2*eg+gg,q=Math.max(0,Math.min(1,(pg-pe-eg+ee)/(hh||1)));side(1-q,q);
  }
  const q0=p0-u*e0-w*g0,q1=p1-u*e1-w*g1,q2=p2-u*e2-w*g2;return {d:q0*q0+q1*q1+q2*q2,u,w};
 };
 // `accept` can refuse a face, for example the far side of a thin sheet.
 // The answer for the previous point is tried first: neighbours are often alike.
 let last=-1,links=null;
 const search=(p,reach,accept)=>{
  out.d=reach*reach;out.face=-1;turn++;
  if(last>=0&&(!accept||accept(last))){stamp[last]=turn;const h=probe(last,p[0],p[1],p[2]);if(h.d<out.d){out.d=h.d;out.face=last;out.u=h.u;out.w=h.w}}
  const c=p.map(at),most=Math.ceil(reach/cell),off=(i,k)=>{const x=i*cell-p[k];return x>0?x:x<-cell?-cell-x:0},wall=Math.min(...p.map((x,k)=>Math.min(x-c[k]*cell,(c[k]+1)*cell-x)));
  for(let r=0;r<=most;r++){
   if(r&&((r-1)*cell+wall)**2>out.d)break;
   for(let x=c[0]-r;x<=c[0]+r;x++){const dx=off(x,0)**2;if(dx>out.d)continue;for(let y=c[1]-r;y<=c[1]+r;y++){const dy=dx+off(y,1)**2;if(dy>out.d)continue;for(let z=c[2]-r;z<=c[2]+r;z++){
    if(Math.max(Math.abs(x-c[0]),Math.abs(y-c[1]),Math.abs(z-c[2]))!==r||dy+off(z,2)**2>out.d)continue;
    const list=grid.get(slot(x,y,z));if(!list)continue;
    for(const i of list){if(stamp[i]===turn)continue;stamp[i]=turn;if(accept&&!accept(i))continue;const h=probe(i,p[0],p[1],p[2]);if(h.d<out.d){out.d=h.d;out.face=i;out.u=h.u;out.w=h.w}}
   }}}
  }
  last=out.face;return out;
 };
 // Neighbouring pixels lie on neighbouring triangles: step from the last hit to
 // whichever triangle around it is nearer. Good enough when it ends very close.
 search.walk=(p,accept,close)=>{
  if(last<0||!accept(last))return null;
  if(!links){const at=new Map();links=f.map(()=>[]);f.forEach((t,i)=>{for(let j=0;j<3;j++){const k=edgeId(t[j],t[(j+1)%3]),o=at.get(k);if(o==null)at.set(k,i);else{links[i].push(o);links[o].push(i)}}})}
  let now=last,h=probe(now,p[0],p[1],p[2]);
  for(let step=0;step<40;step++){let best=-1;for(const i of links[now]){if(!accept(i))continue;const q=probe(i,p[0],p[1],p[2]);if(q.d<h.d-1e-12){h=q;best=i}}if(best<0)break;now=best}
  if(h.d>close*close)return null;
  last=now;out.d=h.d;out.face=now;out.u=h.u;out.w=h.w;return out;
 };
 return search;
}
function collapseMesh(v,f,target){
 const n=v.length,V=v.map(p=>p.slice()),F=f.map(t=>t.slice()),live=new Uint8Array(F.length).fill(1),around=V.map(()=>[]),Q=new Float64Array(10*n),age=new Int32Array(n);
 F.forEach((t,i)=>{for(const k of t)around[k].push(i)});
 const plane=(k,a,b,c,d,w)=>{const o=10*k;Q[o]+=w*a*a;Q[o+1]+=w*a*b;Q[o+2]+=w*a*c;Q[o+3]+=w*a*d;Q[o+4]+=w*b*b;Q[o+5]+=w*b*c;Q[o+6]+=w*b*d;Q[o+7]+=w*c*c;Q[o+8]+=w*c*d;Q[o+9]+=w*d*d};
 const edges=new Map();
 F.forEach((t,i)=>{
  const [a,b,c]=t.map(k=>V[k]),x=cross(sub(b,a),sub(c,a)),l=len(x);if(l>1e-12){const m=x.map(q=>q/l);for(const k of t)plane(k,...m,-dot(m,a),l/2)}
  for(let j=0;j<3;j++){const k=edgeId(t[j],t[(j+1)%3]);edges.set(k,edges.has(k)?-1:i)}
 });
 // Open edges are held in place by a plane standing on them.
 for(const [k,i] of edges)if(i>=0){
  const a=Math.floor(k/EDGE),b=k%EDGE,[p,q,r]=F[i].map(m=>V[m]),x=cross(cross(sub(q,p),sub(r,p)),sub(V[b],V[a])),l=len(x);if(l<1e-12)continue;
  const m=x.map(y=>y/l),w=8*len(sub(V[b],V[a]))**2;for(const m2 of [a,b])plane(m2,...m,-dot(m,V[a]),w);
 }
 const error=(a,b,p)=>{let s=0;const [x,y,z]=p;for(const o of [10*a,10*b])s+=Q[o]*x*x+2*Q[o+1]*x*y+2*Q[o+2]*x*z+2*Q[o+3]*x+Q[o+4]*y*y+2*Q[o+5]*y*z+2*Q[o+6]*y+Q[o+7]*z*z+2*Q[o+8]*z+Q[o+9];return Math.max(0,s)};
 const heap=[];
 const push=(a,b)=>{
  const o=10*a,w=10*b,q=i=>Q[o+i]+Q[w+i],d=len(sub(V[a],V[b])),tries=[V[a],V[b],mix(V[a],V[b],.5)];
  const [m0,m1,m2,m3,m4,m5,m6,m7,m8]=[0,1,2,3,4,5,6,7,8].map(q),D=m0*(m4*m7-m5*m5)-m1*(m1*m7-m5*m2)+m2*(m1*m5-m4*m2);
  if(Math.abs(D)>1e-9){const s=[-m3,-m6,-m8],p=[(s[0]*(m4*m7-m5*m5)-m1*(s[1]*m7-m5*s[2])+m2*(s[1]*m5-m4*s[2]))/D,(m0*(s[1]*m7-m5*s[2])-s[0]*(m1*m7-m5*m2)+m2*(m1*s[2]-s[1]*m2))/D,(m0*(m4*s[2]-s[1]*m5)-m1*(m1*s[2]-s[1]*m2)+s[0]*(m1*m5-m4*m2))/D];if(len(sub(p,tries[2]))<d)tries.push(p)}
  let best=null,x=Infinity;for(const p of tries){const e=error(a,b,p);if(e<x){x=e;best=p}}
  const one={a,b,p:best,x:x+1e-4*d**4,s:age[a]+age[b]};let i=heap.length;heap.push(one);
  while(i){const up=(i-1)>>1;if(heap[up].x<=one.x)break;heap[i]=heap[up];i=up}heap[i]=one;
 };
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let i=0;while(2*i+1<heap.length){let c=2*i+1;if(c+1<heap.length&&heap[c+1].x<heap[c].x)c++;if(heap[c].x>=last.x)break;heap[i]=heap[c];i=c}heap[i]=last}return top};
 for(const k of edges.keys())push(Math.floor(k/EDGE),k%EDGE);
 let left=F.length;const ring=k=>{const s=new Set();for(const i of around[k])for(const w of F[i])if(w!==k)s.add(w);return s};
 while(left>target&&heap.length){
  const {a,b,p,s}=pop();if(s!==age[a]+age[b]||!around[a].length||!around[b].length)continue;
  const both=around[a].filter(i=>F[i].includes(b));if(!both.length)continue;
  const ra=ring(a),rb=ring(b);let common=0;for(const k of ra)if(rb.has(k))common++;
  if(common!==both.length)continue;
  const bad=k=>around[k].some(i=>{if(both.includes(i))return false;const t=F[i],o=t.map(m=>V[m]),q=t.map(m=>m===k?p:V[m]),x=cross(sub(o[1],o[0]),sub(o[2],o[0])),y=cross(sub(q[1],q[0]),sub(q[2],q[0]));return dot(x,y)<.25*len(x)*len(y)||len(y)<1e-9});
  if(bad(a)||bad(b))continue;
  for(const i of both){live[i]=0;left--;for(const k of F[i])if(k!==b)around[k]=around[k].filter(m=>m!==i)}
  for(const i of around[b])if(live[i]){F[i]=F[i].map(k=>k===b?a:k);around[a].push(i)}
  around[b]=[];V[a]=p;for(let k=0;k<10;k++)Q[10*a+k]+=Q[10*b+k];
  // Stamps only grow, so an outdated entry can never look current again.
  age[b]=-1e9;age[a]+=1;const near=ring(a);for(const k of near)push(a,k);
 }
 const ids=new Map(),out={v:[],f:[]};
 F.forEach((t,i)=>{if(live[i])out.f.push(t.map(k=>{if(!ids.has(k)){ids.set(k,out.v.length);out.v.push(V[k])}return ids.get(k)}))});
 return out;
}
// Copy colors: two triangles share one square of a new picture, and every pixel
// looks up the nearest point of the original facing the same way.
function bakeColors(old,next,unit){
 const {v,f,surfaces}=old;if(!surfaces?.some(Boolean))return next.f.map(()=>null);
 const normal=(V,t)=>{const [a,b,c]=t.map(k=>V[k]),x=cross(sub(b,a),sub(c,a)),l=len(x)||1;return x.map(y=>y/l)};
 const side=f.map(t=>normal(v,t)),find=surfaceFinder(v,f,1.6*unit),turn=next.flip?-1:1,tiles=Math.ceil(next.f.length/2),across=Math.ceil(Math.sqrt(tiles)),n=Math.max(6,Math.min(14,Math.floor(1024/across))),size=across*n,data=new Uint8ClampedArray(4*size*size).fill(255);
 const image={width:size,height:size,data};
 return next.f.map((t,i)=>{
  const col=(i>>1)%across*n,row=Math.floor((i>>1)/across)*n,flip=i%2,[a,b,c]=t.map(k=>next.v[k]),facing=normal(next.v,t),m=n-3,along=(x,y)=>flip?[n-1-x,n-1-y]:[x,y];
  for(let y=0;y<n;y++)for(let x=0;x<n-y;x++){
   if(flip&&x+y===n-1)continue;
   let u=Math.max(0,Math.min(1,(x-.0)/m)),w=Math.max(0,Math.min(1,y/m));if(u+w>1){const s=u+w;u/=s;w/=s}
   const p=[0,1,2].map(k=>a[k]+u*(b[k]-a[k])+w*(c[k]-a[k])),near=i=>turn*dot(side[i],facing)>.2;let hit=find.walk(p,near,.4*unit)||find(p,4*unit,near);if(hit.face<0)hit=find(p,12*unit);
   const color=hit.face<0?null:surfaceColor(surfaces,hit.face,[1-hit.u-hit.w,hit.u,hit.w]),[px,py]=along(x,y),o=4*((row+py)*size+col+px);
   if(color)for(let k=0;k<3;k++)data[o+k]=color[k];else data.fill(200,o,o+3);
  }
  const uv=(x,y)=>{const [px,py]=along(x,y);return [(col+px+.5)/size,(row+py+.5)/size]};
  return {image,color:[255,255,255],coords:[uv(0,0),uv(m,0),uv(0,m)],sampler:undefined};
 });
}
function reduceModel(model,target=MODEL_TARGET){
 const keep=[],lo=[0,1,2].map(k=>model.v.reduce((m,p)=>Math.min(m,p[k]),Infinity)),hi=[0,1,2].map(k=>model.v.reduce((m,p)=>Math.max(m,p[k]),-Infinity)),scale=100/Math.max(...hi.map((x,k)=>x-lo[k])),v=model.v.map(p=>p.map((x,k)=>(x-lo[k])*scale));
 let area=0;model.f.forEach((t,i)=>{const [a,b,c]=t.map(k=>v[k]),x=len(cross(sub(b,a),sub(c,a)))/2;if(x>1e-9){keep.push(i);area+=x}});
 const old={v,f:keep.map(i=>model.f[i]),surfaces:keep.map(i=>model.surfaces?.[i]??null)},next=collapseMesh(v,old.f,target),surfaces=bakeColors(old,next,Math.sqrt(2.3*area/old.f.length));
 // Left and right rarely keep matching points, so the original answers for them.
 const mirror=findMirror({v});
 return {...model,warnings:[...(model.warnings||[]),'Simplified from '+model.f.length.toLocaleString('en-US')+' triangles.'],mirrorAxis:mirror.axis,v:next.v.map(p=>p.map((x,k)=>x/scale+lo[k])),f:next.f,surfaces,reduced:{from:model.f.length,to:next.f.length}};
}
