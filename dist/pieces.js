// Turn planned panels into sewable pieces: stitch outlines, shared seams,
// notches, darts, attachment outlines, decoration guides and a sewing order.
const letters=n=>(n>=26?letters(Math.floor(n/26)-1):'')+String.fromCharCode(65+n%26);
const lengthOf=(pts,closed)=>{let s=0;for(let i=closed?0:1;i<pts.length;i++){const a=pts[(i+pts.length-1)%pts.length];s+=Math.hypot(pts[i][0]-a[0],pts[i][1]-a[1])}return s};
// Even out a stitch line between fixed corners.
function easeCurve(points,step=.9,rounds=5){
 const total=lengthOf(points);
 if(points.length<4||total<4*step)return points;
 const n=Math.max(4,Math.round(total/step)),out=[points[0]];
 for(let i=1,j=1,walked=0;i<n;i++){
  const goal=total*i/n;
  while(j<points.length-1&&walked+Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1])<goal){walked+=Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1]);j++}
  const d=Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1])||1;
  out.push(mix(points[j-1],points[j],Math.min(1,(goal-walked)/d)));
 }
 out.push(points[points.length-1]);
 // Alternating passes smooth the line without shortening it.
 for(let r=0;r<rounds;r++)for(const w of [.5,-.52]){
  const q=out.map(p=>p.slice());
  for(let i=1;i<n;i++)for(let k=0;k<2;k++)out[i][k]=q[i][k]+w*((q[i-1][k]+q[i+1][k])/2-q[i][k]);
 }
 return out;
}
function turnAt(a,b,c){
 const p=[b[0]-a[0],b[1]-a[1]],q=[c[0]-b[0],c[1]-b[1]];
 return Math.atan2(p[0]*q[1]-p[1]*q[0],p[0]*q[0]+p[1]*q[1])*180/Math.PI;
}
// Contours of a sampled field at a level, joined into closed loops.
function contours(field,w,h,level){
 const next=new Map(),at=(x,y)=>x<0||y<0||x>=w||y>=h?-1e9:field[y*w+x];
 const point=(x0,y0,x1,y1)=>{const a=at(x0,y0),b=at(x1,y1),t=a<-1e8?1:b<-1e8?0:(level-a)/(b-a);return [x0+t*(x1-x0),y0+t*(y1-y0)]};
 for(let y=-1;y<h;y++)for(let x=-1;x<w;x++){
  const c=[at(x,y),at(x+1,y),at(x+1,y+1),at(x,y+1)].map(v=>v>=level);
  if(c.every(v=>v)||!c.some(v=>v))continue;
  const corner=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]],cross=[];
  for(let j=0;j<4;j++)if(c[j]!==c[(j+1)%4])cross.push({j,enter:c[(j+1)%4]});
  const name=j=>{const [a,b]=[corner[j],corner[(j+1)%4]].sort((p,q)=>p[1]-q[1]||p[0]-q[0]);return a+'/'+b};
  for(const e of cross.filter(q=>q.enter)){
   // Walk to the matching exit, keeping the filled side consistent.
   let j=e.j;do j=(j+1)%4;while(!(c[j]&&!c[(j+1)%4]));
   const p=corner[j],q=corner[(j+1)%4];
   next.set(name(j),{to:name(e.j),p:point(p[0],p[1],q[0],q[1])});
  }
 }
 const loops=[];
 while(next.size){
  const start=next.keys().next().value,loop=[];let k=start;
  while(next.has(k)){const n=next.get(k);next.delete(k);loop.push(n.p);k=n.to}
  if(loop.length>2)loops.push(loop);
 }
 return loops;
}
function thinPoints(points,tolerance){
 // Ramer-Douglas-Peucker on a closed loop.
 const keep=new Uint8Array(points.length);keep[0]=1;
 let far=0,gap=0;points.forEach((p,i)=>{const d=Math.hypot(p[0]-points[0][0],p[1]-points[0][1]);if(d>gap){gap=d;far=i}});
 keep[far]=1;
 const run=(a,b)=>{
  const p=points[a],q=points[b%points.length],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1e-9;let best=0,at=-1;
  for(let i=a+1;i<b;i++){const r=points[i],d=Math.abs((q[0]-p[0])*(p[1]-r[1])-(p[0]-r[0])*(q[1]-p[1]))/l;if(d>best){best=d;at=i}}
  if(best>tolerance){keep[at]=1;run(a,at);run(at,b)}
 };
 run(0,far);run(far,points.length);
 return points.filter((_,i)=>keep[i]);
}
function segmentGap(x,y,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l)):0;
 return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
}
// Cells of a grid lying inside a loop, by scanline.
function fillLoop(loop,x0,y0,step,w,h){
 const inside=new Uint8Array(w*h);
 for(let j=0;j<h;j++){
  const y=y0+j*step,hit=[];
  for(let i=0,k=loop.length-1;i<loop.length;k=i++){const [a,b]=loop[i],[c,d]=loop[k];if((b>y)!==(d>y))hit.push((c-a)*(y-b)/(d-b)+a)}
  hit.sort((a,b)=>a-b);
  for(let q=0;q+1<hit.length;q+=2)for(let i=Math.max(0,Math.ceil((hit[q]-x0)/step));i<w&&x0+i*step<=hit[q+1];i++)inside[j*w+i]=1;
 }
 return inside;
}
// True parallel cutting line at a distance, safe around tight inner corners.
function allowanceLine(loop,gap){
 if(!(gap>0))return loop;
 const xs=loop.map(p=>p[0]),ys=loop.map(p=>p[1]),x0=Math.min(...xs)-gap*1.3,y0=Math.min(...ys)-gap*1.3;
 const wide=Math.max(...xs)+gap*1.3-x0,tall=Math.max(...ys)+gap*1.3-y0,step=Math.max(gap/9,Math.max(wide,tall)/260);
 const w=Math.ceil(wide/step)+1,h=Math.ceil(tall/step)+1,reach=gap+2.5*step,far=new Float32Array(w*h).fill(reach),inside=fillLoop(loop,x0,y0,step,w,h);
 for(let k=0;k<loop.length;k++){
  const a=loop[k],b=loop[(k+1)%loop.length];
  const i0=Math.max(0,Math.floor((Math.min(a[0],b[0])-reach-x0)/step)),i1=Math.min(w-1,Math.ceil((Math.max(a[0],b[0])+reach-x0)/step));
  const j0=Math.max(0,Math.floor((Math.min(a[1],b[1])-reach-y0)/step)),j1=Math.min(h-1,Math.ceil((Math.max(a[1],b[1])+reach-y0)/step));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const d=segmentGap(x0+i*step,y0+j*step,a,b);if(d<far[j*w+i])far[j*w+i]=d}
 }
 const loops=contours(far.map((d,i)=>inside[i]?d:-d),w,h,-gap).map(l=>l.map(([x,y])=>[x0+x*step,y0+y*step]));
 return thinPoints(loops.sort((a,b)=>lengthOf(b,true)-lengthOf(a,true))[0]||loop,step*.06);
}
// Largest circle that fits: where a label goes, and whether a piece is workable.
function clearCircle(loop,avoid=[]){
 const xs=loop.map(p=>p[0]),ys=loop.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys),x1=Math.max(...xs),y1=Math.max(...ys);
 let best={r:0,x:(x0+x1)/2,y:(y0+y1)/2};
 for(let j=1;j<28;j++)for(let i=1;i<28;i++){
  const x=x0+(x1-x0)*i/28,y=y0+(y1-y0)*j/28;
  if(!insideLoop(x,y,loop))continue;
  let d=Infinity;for(let k=0;k<loop.length&&d>best.r;k++)d=Math.min(d,segmentGap(x,y,loop[k],loop[(k+1)%loop.length]));
  for(const m of avoid){if(d<=best.r)break;if(insideLoop(x,y,m)){d=0;break}for(let k=0;k<m.length;k++)d=Math.min(d,segmentGap(x,y,m[k],m[(k+1)%m.length]))}
  if(d>best.r)best={r:d,x,y};
 }
 return best;
}

// ---- Stitch lines ---------------------------------------------------------
// Classify every edge of one flat panel by what it is sewn to.
function edgeRoles(part,label,assessed,edges){
 const {piece,flat,fold}=assessed,{loop,straight}=flat,s=part.surface;
 return loop.map((v,i)=>{
  const a=piece.from[v],b=piece.from[loop[(i+1)%loop.length]],k=edgeId(a,b);
  if(fold&&i<straight)return {type:'fold',k};
  if(s.slits?.has(k))return {type:'dart',k,other:label};
  const other=(edges.get(k)||[]).map(j=>s.panel[j]).find(l=>l!==label);
  if(other!=null)return {type:'seam',other,k};
  if(part.flat)return part.open.has(k)?{type:'open',k}:{type:'seam',other:label,k};
  if(part.mirrored&&s.v[a][0]===0&&s.v[b][0]===0)return {type:'seam',other:label,k};
  return {type:'open',k};
 });
}
// Corners stay sharp: changes of partner, dart ends and real angles.
function findCorners(part,assessed,roles){
 const {piece,flat}=assessed,{u,v,loop}=flat,n=loop.length,same=(a,b)=>a.type===b.type&&a.other===b.other;
 const at=i=>[u[loop[(i+2*n)%n]],v[loop[(i+2*n)%n]]],role=i=>roles[(i+2*n)%n];
 const bend=i=>{
  // Measure over a short window so triangle-sized jitter is ignored.
  let p=i,q=i,dp=0,dq=0;const r=role(i);
  while(dp<2&&p>i-n/3&&same(role(p-1),r)){dp+=Math.hypot(at(p)[0]-at(p-1)[0],at(p)[1]-at(p-1)[1]);p--}
  while(dq<2&&q<i+n/3&&same(role(q),r)){dq+=Math.hypot(at(q)[0]-at(q+1)[0],at(q)[1]-at(q+1)[1]);q++}
  return p===i||q===i?0:Math.abs(turnAt(at(p),at(i),at(q)));
 };
 const turn=roles.map((r,i)=>r.type==='fold'||r.type==='dart'?0:bend(i)),limit=part.flat?28:48;
 return roles.map((r,i)=>{
  const before=role(i-1);
  if(!same(r,before))return true;
  if(r.type==='dart')return piece.from[loop[(i+n-1)%n]]===piece.from[loop[(i+1)%n]];
  if(turn[i]<limit)return false;
  // Only the sharpest vertex of a neighbourhood is the corner.
  for(const d of [-1,1])for(let j=i+d,walk=0;;j+=d){
   walk+=Math.hypot(at(j)[0]-at(j-d)[0],at(j)[1]-at(j-d)[1]);
   if(walk>2.4)break;
   const t=turn[(j+2*n)%n];if(t>turn[i]||(t===turn[i]&&d<0))return false;
  }
  return true;
 });
}
function traceRuns(part,assessed,roles,sharp,final=false){
 const {piece,flat,fold}=assessed,{u,v,loop}=flat,n=loop.length;
 const corner=loop.map((k,i)=>sharp.has(piece.from[k])&&!(roles[i].type==='fold'&&roles[(i+n-1)%n].type==='fold'));
 let start=fold?0:corner.findIndex(Boolean);if(start<0)start=0;
 const runs=[];
 for(let q=0;q<n;q++){
  const i=(start+q)%n;
  if(!runs.length||corner[i])runs.push({type:roles[i].type,other:roles[i].other,ids:[loop[i]],keys:[]});
  const r=runs[runs.length-1];r.ids.push(loop[(i+1)%n]);r.keys.push(roles[i].k);
 }
 // Lengths are matched on the full edge; the drawn edge has its loops removed.
 const laid=r=>{const raw=r.ids.map(k=>[u[k],v[k]]);return final?untieRun(raw):raw};
 for(const r of runs){
  const raw=laid(r);
  r.points=r.type==='seam'||r.type==='open'?easeCurve(raw,.9,part.flat?2:7):[raw[0],raw[raw.length-1]];
  r.from=piece.from[r.ids[0]];r.to=piece.from[r.ids[r.ids.length-1]];
  r.solid=r.ids.reduce((sum,k,i)=>i?sum+len(sub(piece.v[k],piece.v[r.ids[i-1]])):0,0);
 }
 // Dart legs are straight and equal.
 runs.forEach((r,i)=>{
  const w=runs[(i+1)%runs.length];
  if(r.type!=='dart'||w.type!=='dart'||r.from!==w.to||r===w)return;
  const a=r.points[0],b=w.points[1],tip=r.points[1],m=mix(a,b,.5),d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...d)||1,x=[-d[1]/l,d[0]/l];
  const depth=(tip[0]-m[0])*x[0]+(tip[1]-m[1])*x[1],even=[m[0]+depth*x[0],m[1]+depth*x[1]];
  r.points[1]=even;w.points[0]=even;r.leg=1;w.leg=2;r.open=l;
 });
 // Smoothing can overshoot at a tight corner. Ease those edges less.
 for(const rounds of [2,0]){
  const tangled=tangledRuns(runs);if(!tangled.size)break;
  for(const r of tangled)if(r.type==='seam'||r.type==='open'){const raw=laid(r);r.points=rounds?easeCurve(raw,.9,rounds):raw}
 }
 for(const r of runs)r.length=lengthOf(r.points);
 return runs;
}
// Where strained cloth makes an edge loop over itself, the loop is cut off at
// the crossing. The little length it held is eased in while sewing.
function untieRun(points){
 const out=points.map(p=>p.slice()),turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 for(let i=0;i<out.length-3;i++)for(let j=out.length-2;j>i+1;j--){
  const a=out[i],b=out[i+1],c=out[j],d=out[j+1],x=turn(a,b,c),y=turn(a,b,d);
  if(x*y>=0||turn(c,d,a)*turn(c,d,b)>=0)continue;
  let loop=0;for(let k=i+1;k<j;k++)loop+=Math.hypot(out[k+1][0]-out[k][0],out[k+1][1]-out[k][1]);
  if(loop>12)continue;
  out.splice(i+1,j-i,mix(c,d,x/(x-y)));break;
 }
 return out;
}
// Stitch runs of one piece that cross each other or the fold.
function tangledRuns(runs){
 const parts=runs.flatMap(r=>r.points.slice(1).map((b,i)=>[r.points[i],b,r])),n=parts.length,out=new Set();
 const turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  const [a,b,r]=parts[i],[c,d,w]=parts[j];
  if(!i&&j===n-1||Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0]))continue;
  if(turn(a,b,c)*turn(a,b,d)<-1e-9&&turn(c,d,a)*turn(c,d,b)<-1e-9){out.add(r);out.add(w)}
 }
 return out;
}
// Where the nap runs: down the body, or from a limb's base toward its tip.
function napAngle(piece,flat,direction){
 let x=0,y=0;
 for(const [a,b,c] of piece.f){
  const p=sub(piece.v[b],piece.v[a]),q=sub(piece.v[c],piece.v[a]),area=len(cross(p,q));
  if(area<1e-9)continue;
  const pp=dot(p,p),pq=dot(p,q),qq=dot(q,q),dp=dot(direction,p),dq=dot(direction,q),den=pp*qq-pq*pq;
  if(den<1e-12)continue;
  const s=(dp*qq-dq*pq)/den,t=(dq*pp-dp*pq)/den;
  x+=area*(s*(flat.u[b]-flat.u[a])+t*(flat.u[c]-flat.u[a]));
  y+=area*(s*(flat.v[b]-flat.v[a])+t*(flat.v[c]-flat.v[a]));
 }
 return Math.atan2(y,x);
}

// ---- Marks read from the texture ------------------------------------------
// Sample a flat panel on a grid. Folded panels are sampled on both sides.
function sampleFlat(assessed,wanted,step){
 const {piece,flat,fold}=assessed,{u,v}=flat,list=[];
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 piece.f.forEach((t,i)=>{if(wanted[i]){list.push(i);for(const k of t){x0=Math.min(x0,u[k]);x1=Math.max(x1,u[k]);y0=Math.min(y0,v[k]);y1=Math.max(y1,v[k])}}});
 if(!list.length)return null;
 if(fold){x1=Math.max(x1,-x0);x0=-x1}
 x0-=3*step;y0-=3*step;
 const w=Math.ceil((x1-x0)/step)+4,h=Math.ceil((y1-y0)/step)+4,face=new Int32Array(w*h).fill(-1),bary=new Float32Array(2*w*h);
 for(const i of list)for(const m of fold?[1,-1]:[1]){
  const [a,b,c]=piece.f[i].map(k=>[m*u[k],v[k]]),d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(Math.abs(d)<1e-9)continue;
  const i0=Math.max(0,Math.ceil((Math.min(a[0],b[0],c[0])-x0)/step)),i1=Math.min(w-1,Math.floor((Math.max(a[0],b[0],c[0])-x0)/step));
  const j0=Math.max(0,Math.ceil((Math.min(a[1],b[1],c[1])-y0)/step)),j1=Math.min(h-1,Math.floor((Math.max(a[1],b[1],c[1])-y0)/step));
  for(let j=j0;j<=j1;j++)for(let q=i0;q<=i1;q++){
   const x=x0+q*step-a[0],y=y0+j*step-a[1],s=(x*(c[1]-a[1])-y*(c[0]-a[0]))/d,t=((b[0]-a[0])*y-(b[1]-a[1])*x)/d;
   if(s<-1e-6||t<-1e-6||s+t>1+1e-6)continue;
   face[j*w+q]=i;bary[2*(j*w+q)]=s;bary[2*(j*w+q)+1]=t;
  }
 }
 return {x0,y0,w,h,step,face,bary};
}
// Smooth outlines of the marked cells. Unsampled cells do not pull the edge in.
function outlineCells(grid,on,radius=2,smallest=0){
 const {w,h,x0,y0,step,face}=grid;let value=Float32Array.from(on,x=>x?1:0),weight=Float32Array.from(face,x=>x>=0?1:0);
 for(let i=0;i<value.length;i++)value[i]*=weight[i];
 const blur=src=>{
  for(const [nx,ny,sx,sy] of [[w,h,1,w],[h,w,w,1]]){
   const out=new Float32Array(src.length);
   for(let j=0;j<ny;j++){
    let sum=0;const at=i=>i<0||i>=nx?0:src[j*sy+i*sx];
    for(let i=-radius;i<=radius;i++)sum+=at(i);
    for(let i=0;i<nx;i++){out[j*sy+i*sx]=sum;sum+=at(i+radius+1)-at(i-radius)}
   }
   src=out;
  }
  return src;
 };
 for(let pass=0;pass<2;pass++){value=blur(value);weight=blur(weight)}
 const field=value.map((v,i)=>face[i]<0||!weight[i]?0:v/weight[i]);
 return contours(field,w,h,.5).map(l=>thinPoints(l.map(([x,y])=>[x0+x*step,y0+y*step]),.3*step)).filter(l=>l.length>3&&Math.abs(loopArea(l))>smallest);
}
const loopArea=l=>l.reduce((s,p,i)=>{const q=l[(i+1)%l.length];return s+(p[0]*q[1]-q[0]*p[1])/2},0);
function readMarks(part,assessed,plan){
 const {piece}=assessed,s=part.surface,ids=piece.faces,near=new Map(),marks=[],sockets=[];
 for(const i of ids)if(s.ink[i]>=0)for(const k of s.f[i])near.set(k,s.ink[i]);
 const owner=ids.map(i=>s.ink[i]>=0?s.ink[i]:s.f[i].map(k=>near.get(k)).find(x=>x!=null)??-1);
 const grid=sampleFlat(assessed,owner.map(x=>x>=0),.36);
 if(grid){
  const cells=new Int32Array(grid.face.length).fill(-1),kind=new Int32Array(grid.face.length).fill(-1),memo=new Map();
  for(let n=0;n<cells.length;n++){
   const q=grid.face[n];if(q<0)continue;
   const i=ids[q],detail=plan.details[owner[q]];
   if(s.src[i]<0){if(s.tag[i]>=1000){cells[n]=s.tag[i]-1000;kind[n]=plan.details[cells[n]].colors[0]??0}continue}
   const a=grid.bary[2*n],b=grid.bary[2*n+1],c=s.bc[i],rgb=surfaceColor(plan.surfaces,s.src[i],[0,1,2].map(k=>c[0][k]*(1-a-b)+c[1][k]*a+c[2][k]*b));
   if(!rgb)continue;
   // Blended edge pixels go to the closest of the colors really present.
   const id=owner[q]+'/'+s.label[i]+'/'+rgb.map(x=>x>>2).join();
   if(!memo.has(id))memo.set(id,nearestColor([s.label[i],...detail.colors].map(k=>plan.palette[k]),rgb));
   const color=memo.get(id);
   if(color!==s.label[i]){cells[n]=owner[q];kind[n]=color}
  }
  for(const id of new Set(cells)){
   // Specks about a millimetre wide on a small plush are color noise.
   if(id<0||plan.details[id].faint||plan.details[id].area<.4)continue;
   const d=plan.details[id],on=cells.map(x=>x===id?1:0),loops=outlineCells(grid,on,d.line?1:2,d.line?.15:.5);
   if(!loops.length)continue;
   const layers=d.colors.length<2?[]:d.colors.map(color=>({color,loops:outlineCells(grid,kind.map((k,n)=>k===color&&cells[n]===id?1:0),1,.35)})).filter(l=>l.loops.length);
   marks.push({detail:id,loops,layers});
  }
 }
 for(const tag of new Set(ids.map(i=>s.tag[i]))){
  if(tag<=0||tag>=1000)continue;
  const wanted=ids.map(i=>s.tag[i]===tag),ring=sampleFlat(assessed,ids.map(()=>true),.7);
  const loops=outlineCells(ring,ring.face.map(q=>q>=0&&wanted[q]?1:0),2,1);
  if(loops.length)sockets.push({tag,loops});
 }
 return {marks,sockets};
}
