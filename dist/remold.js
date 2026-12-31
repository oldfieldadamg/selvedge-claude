// Getting a model ready. Scans and downloads lean, face any way, have holes,
// loose bits and fur, and their left and right never match point for point.
// The shape is poured into a grid of distances, like clay into a mold: that
// gives one closed skin, shows the plane between left and right wherever it
// lies, and makes the result independent of how the file was triangulated.
const CELL=1.4,AROUND=5;
function boundsOf(v){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const p of v)for(let k=0;k<3;k++){if(p[k]<lo[k])lo[k]=p[k];if(p[k]>hi[k])hi[k]=p[k]}
 return {lo,hi,size:hi.map((x,k)=>x-lo[k])};
}
// Signed distance to a triangle soup on a grid, negative inside. Distances are
// exact near the surface and good estimates further away.
function distanceGrid(v,f,cell=CELL){
 const {lo,hi}=boundsOf(v),o=lo.map(x=>x-AROUND*cell-.013),dims=hi.map((x,k)=>Math.ceil((x-o[k])/cell)+AROUND+1),[nx,ny,nz]=dims,total=nx*ny*nz,d=new Float32Array(total).fill(1e6),px=new Float32Array(total),py=new Float32Array(total),pz=new Float32Array(total),reach=1.8*cell;
 const id=(i,j,k)=>(i*ny+j)*nz+k;
 for(const t of f){
  const a=v[t[0]],b=v[t[1]],c=v[t[2]],e0=b[0]-a[0],e1=b[1]-a[1],e2=b[2]-a[2],g0=c[0]-a[0],g1=c[1]-a[1],g2=c[2]-a[2],ee=e0*e0+e1*e1+e2*e2,eg=e0*g0+e1*g1+e2*g2,gg=g0*g0+g1*g1+g2*g2,det=ee*gg-eg*eg,hh=ee-2*eg+gg;
  const from=[0,1,2].map(k=>Math.max(0,Math.ceil((Math.min(a[k],b[k],c[k])-reach-o[k])/cell))),to=[0,1,2].map(k=>Math.min(dims[k]-1,Math.floor((Math.max(a[k],b[k],c[k])+reach-o[k])/cell)));
  for(let i=from[0];i<=to[0];i++)for(let j=from[1];j<=to[1];j++)for(let k=from[2];k<=to[2];k++){
   const x=o[0]+i*cell,y=o[1]+j*cell,z=o[2]+k*cell,p0=x-a[0],p1=y-a[1],p2=z-a[2],pe=p0*e0+p1*e1+p2*e2,pg=p0*g0+p1*g1+p2*g2;
   let u=det>1e-12?(gg*pe-eg*pg)/det:-1,w=det>1e-12?(ee*pg-eg*pe)/det:-1;
   if(u<0||w<0||u+w>1){
    // Outside the triangle the nearest point lies on one of its three sides.
    const s1=ee?Math.max(0,Math.min(1,pe/ee)):0,s2=gg?Math.max(0,Math.min(1,pg/gg)):0,s3=hh?Math.max(0,Math.min(1,(pg-pe-eg+ee)/hh)):0,s4=1-s3;
    const x1=p0-s1*e0,y1=p1-s1*e1,z1=p2-s1*e2,x2=p0-s2*g0,y2=p1-s2*g1,z2=p2-s2*g2,x3=p0-s4*e0-s3*g0,y3=p1-s4*e1-s3*g1,z3=p2-s4*e2-s3*g2,m1=x1*x1+y1*y1+z1*z1,m2=x2*x2+y2*y2+z2*z2,m3=x3*x3+y3*y3+z3*z3;
    if(m1<=m2&&m1<=m3){u=s1;w=0}else if(m2<=m3){u=0;w=s2}else{u=s4;w=s3}
   }
   const qx=a[0]+u*e0+w*g0,qy=a[1]+u*e1+w*g1,qz=a[2]+u*e2+w*g2,rx=x-qx,ry=y-qy,rz=z-qz,m=Math.sqrt(rx*rx+ry*ry+rz*rz),n=(i*ny+j)*nz+k;
   if(m<d[n]){d[n]=m;px[n]=qx;py[n]=qy;pz[n]=qz}
  }
 }
 // Nearest points spread outward in two sweeps each way.
 const step=(n,m,x,y,z)=>{if(d[m]>=1e6)return;const a=x-px[m],b=y-py[m],c=z-pz[m],q=Math.sqrt(a*a+b*b+c*c);if(q<d[n]){d[n]=q;px[n]=px[m];py[n]=py[m];pz[n]=pz[m]}};
 for(let pass=0;pass<2;pass++){
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){const n=id(i,j,k),x=o[0]+i*cell,y=o[1]+j*cell,z=o[2]+k*cell;if(i)step(n,n-ny*nz,x,y,z);if(j)step(n,n-nz,x,y,z);if(k)step(n,n-1,x,y,z)}
  for(let i=nx-1;i>=0;i--)for(let j=ny-1;j>=0;j--)for(let k=nz-1;k>=0;k--){const n=id(i,j,k),x=o[0]+i*cell,y=o[1]+j*cell,z=o[2]+k*cell;if(i<nx-1)step(n,n+ny*nz,x,y,z);if(j<ny-1)step(n,n+nz,x,y,z);if(k<nz-1)step(n,n+1,x,y,z)}
 }
 // Inside or outside: rays along the three axes count the walls they cross, and
 // the majority decides, so a hole or a stray sheet misleads only some of them.
 const vote=new Int8Array(total),stride=[ny*nz,nz,1];
 for(let axis=0;axis<3;axis++){
  const p=(axis+1)%3,q=(axis+2)%3,columns=new Map();
  for(const t of f){
   const [a,b,c]=t.map(k=>v[k]),x0=(a[p]-o[p])/cell,y0=(a[q]-o[q])/cell,x1=(b[p]-o[p])/cell,y1=(b[q]-o[q])/cell,x2=(c[p]-o[p])/cell,y2=(c[q]-o[q])/cell,det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
   if(Math.abs(det)<1e-12)continue;
   for(let i=Math.max(0,Math.ceil(Math.min(x0,x1,x2)));i<=Math.min(dims[p]-1,Math.floor(Math.max(x0,x1,x2)));i++)for(let j=Math.max(0,Math.ceil(Math.min(y0,y1,y2)));j<=Math.min(dims[q]-1,Math.floor(Math.max(y0,y1,y2)));j++){
    const u=((i-x0)*(y2-y0)-(x2-x0)*(j-y0))/det,w=((x1-x0)*(j-y0)-(i-x0)*(y1-y0))/det;if(u<0||w<0||u+w>1)continue;
    const key=i*4096+j;if(!columns.has(key))columns.set(key,[]);columns.get(key).push([(a[axis]+u*(b[axis]-a[axis])+w*(c[axis]-a[axis])-o[axis])/cell,det>0?-1:1]);
   }
  }
  for(const [key,hits] of columns){
   hits.sort((a,b)=>a[0]-b[0]);const base=Math.floor(key/4096)*stride[p]+(key%4096)*stride[q],sum=hits.reduce((a,h)=>a+h[1],0),sure=sum===0?2:1;
   let wind=0,at=0;for(let k=0;k<dims[axis];k++){while(at<hits.length&&hits[at][0]<k)wind+=hits[at++][1];vote[base+k*stride[axis]]+=(wind>0&&at<hits.length?sure:-sure)}
  }
 }
 for(let n=0;n<total;n++)if(vote[n]>0)d[n]=-d[n];
 return {d,o,dims,cell,id};
}
// The same for a model whose faces point inward: the whole grid changes sign.
const insideOut=(v,f)=>{let s=0;for(const t of f){const [a,b,c]=t.map(k=>v[k]);s+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0])}return s<0};
function gridReader({d,o,dims,cell}){
 const [nx,ny,nz]=dims;
 return (x,y,z)=>{
  const a=Math.max(0,Math.min(nx-1.001,(x-o[0])/cell)),b=Math.max(0,Math.min(ny-1.001,(y-o[1])/cell)),c=Math.max(0,Math.min(nz-1.001,(z-o[2])/cell)),i=Math.floor(a),j=Math.floor(b),k=Math.floor(c),u=a-i,v=b-j,w=c-k,n=(i*ny+j)*nz+k,X=ny*nz;
  const mixed=(p,q,t)=>p+t*(q-p);
  return mixed(mixed(mixed(d[n],d[n+1],w),mixed(d[n+nz],d[n+nz+1],w),v),mixed(mixed(d[n+X],d[n+X+1],w),mixed(d[n+X+nz],d[n+X+nz+1],w),v),u);
 };
}
// Points spread evenly over the surface, always the same ones for one model.
function surfacePoints(v,f,count){
 const list=[];let total=0;const area=f.map(t=>{const [a,b,c]=t.map(k=>v[k]),x=len(cross(sub(b,a),sub(c,a)))/2;total+=x;return x}),step=total/count;let next=step/2,run=0;
 f.forEach((t,i)=>{run+=area[i];while(next<run){const n=list.length,p=(n*.618034)%1,q=(n*.754878)%1,s=Math.sqrt(p),w=[1-s,s*(1-q),s*q];list.push(Object.assign([0,1,2].map(k=>w[0]*v[t[0]][k]+w[1]*v[t[1]][k]+w[2]*v[t[2]][k]),{face:i,w}));next+=step}});
 return list;
}
// The plane that best swaps left and right: how far mirrored points land from
// the surface, on average, in hundredths of the model's size. The plane stands
// upright, give or take a small lean.
function findPlane(grid,points,color){
 const read=gridReader(grid),mid=average(points),cap=9,normal=p=>[Math.cos(p.turn)*Math.cos(p.lean),Math.sin(p.turn)*Math.cos(p.lean),Math.sin(p.lean)];
 const score=(p,every=1)=>{
  const n=normal(p);let s=0,m=0;
  for(let i=0;i<points.length;i+=every){const q=points[i],t=2*((q[0]-mid[0])*n[0]+(q[1]-mid[1])*n[1]+(q[2]-mid[2])*n[2]-p.at);s+=Math.min(cap,Math.abs(read(q[0]-t*n[0],q[1]-t*n[1],q[2]-t*n[2])));m++}
  return s/m;
 };
 const first=[];for(let a=0;a<36;a++)for(let at=-9;at<=9;at+=3){const p={turn:a*Math.PI/36,lean:0,at};p.x=score(p,3);first.push(p)}
 first.sort((p,q)=>p.x-q.x);
 // Follow the best start in each direction, so a wrong plane cannot crowd out
 // the right one.
 const starts=[],good=[];for(const p of first)if(starts.length<6&&!starts.some(q=>Math.abs(Math.sin(p.turn-q.turn))<.3))starts.push(p);
 for(const start of starts){
  let now={...start,x:score(start)};
  for(let size=1;size>.03;size/=2)for(let again=0;again<6;again++){
   let next=now;
   for(const [a,b,c] of [[.09,0,0],[-.09,0,0],[0,.06,0],[0,-.06,0],[0,0,1.6],[0,0,-1.6]]){const t={turn:now.turn+a*size,lean:Math.max(-.3,Math.min(.3,now.lean+b*size)),at:now.at+c*size};t.x=score(t);if(t.x<next.x-1e-5)next=t}
   if(next===now)break;now=next;
  }
  if(!good.some(p=>Math.abs(dot(normal(p),normal(now)))>.99))good.push(now);
 }
 // Skin distances hardly tell the front from the side of a thin animal. How much
 // of the body lands inside itself does. A plain doll passes both ways: there its
 // face and hair decide, and otherwise the direction the file itself uses.
 const {d,o,dims:[,ny,nz],cell}=grid,inside=[];let full=0;for(const x of d)if(x<0)full++;
 const step=Math.max(1,Math.floor(full/4000));let seen=0;
 for(let m=0;m<d.length;m++)if(d[m]<0&&seen++%step===0)inside.push([o[0]+Math.floor(m/(ny*nz))*cell,o[1]+(Math.floor(m/nz)%ny)*cell,o[2]+(m%nz)*cell]);
 for(const p of good){
  const n=normal(p),at=dot(n,mid)+p.at,back=q=>{const t=2*(dot(q,n)-at);return q.map((x,k)=>x-t*n[k])};
  p.share=inside.filter(q=>read(...back(q))<0).length/inside.length;
  p.cost=10*(1-p.share)+.5*p.x-(Math.abs(n[0])>.98?.12:0);
  if(color&&good.length>1){let s=0,m=0;for(let i=0;i<points.length;i+=2){const q=points[i],a=color(q),b=color(back(q));if(a&&b){m++;s+=Math.min(60,colorGap(labColor(a),labColor(b)))}}if(m)p.cost+=.07*s/m}
 }
 const best=good.sort((p,q)=>p.cost-q.cost)[0],n=normal(best);
 return {n,at:dot(n,mid)+best.at,off:best.x,share:best.share,tried:good};
}
// The way up, 1 for y and 2 for z. Print files stand on z and most downloads on
// y; `lean` says how much more likely y is before looking. A model that rests
// exactly on zero tells its way up, a flat figure stands rather than lies, and
// the wider footprint is more likely the bottom. People can correct this guess.
function findUp(v,lean=.7){
 const {lo,size}=boundsOf(v),most=Math.max(...size);
 const clue=axis=>{
  const [p,q]=[0,1,2].filter(k=>k!==axis),foot=boundsOf(v.filter(a=>a[axis]<lo[axis]+.04*most)),share=foot.size[p]*foot.size[q]/(size[p]*size[q]||1);
  return (Math.abs(lo[axis])<.004*most?2.5:0)+.45*Math.log(Math.max(.03,Math.min(1,share)))-4*Math.max(0,.5-size[axis]/(Math.min(size[p],size[q])||1));
 };
 return lean+clue(1)>clue(2)?1:2;
}
const wayUp=(model,format=model.format)=>model.up??(model.rigged?2:format==='obj'?findUp(model.v):format==='stl'?findUp(model.v,-1.6):2);
// The ways a model can stand: 0 to 2 for x, y or z up, 3 to 5 for the same axes
// upside down, and 6 more for the same facing the other way. The planner takes
// -y as the front. Turning never mirrors the model.
function standUp(v,up){
 const axis=up%3,down=up%6>2?-1:1,round=up>5?-1:1,on=axis===1?([x,y,z])=>[x,-z,y]:axis===0?([x,y,z])=>[y,z,x]:p=>p;
 return v.map(p=>{const [x,y,z]=on(p);return [down*round*x,round*y,down*z]});
}
// Soft clay: blur the distances, then give back most of the size that costs.
// Whiskers, tags, fur and narrow gaps are gone afterwards, ears and tails stay.
function softenGrid(g,passes=2){
 const {dims:[,ny,nz]}=g,blur=a=>{
  // Nothing touches the border of the grid, so its outermost layer can stay.
  const s=ny*nz,p=a.slice(),q=a.slice(),r=a.slice();
  for(let i=s;i<a.length-s;i++)p[i]=.5*a[i]+.25*(a[i-s]+a[i+s]);
  for(let i=nz;i<a.length-nz;i++)q[i]=.5*p[i]+.25*(p[i-nz]+p[i+nz]);
  for(let i=1;i<a.length-1;i++)r[i]=.5*q[i]+.25*(q[i-1]+q[i+1]);
  return r;
 };
 let near=g.d.map(x=>Math.max(-6,Math.min(6,x)));for(let i=0;i<passes;i++)near=blur(near);
 let more=near;for(let i=0;i<passes;i++)more=blur(more);
 g.d=near.map((x,i)=>2*x-more[i]);return g;
}
// Legs, tails and horns too thin to turn right side out get a girth that can be
// sewn. A thin tube shows as a deep enough place with almost nothing around it;
// ears and fins have a whole sheet around them and stay as they are.
const LEAST=2.7;
function thickenGrid(g){
 const {d,dims:[nx,ny,nz],cell}=g,X=ny*nz,sum=Float32Array.from(d,x=>x<0?1:0),reach=5;
 for(const [s,n] of [[X,nx],[nz,ny],[1,nz]]){
  const line=new Float32Array(n+1);
  for(let m=0;m<d.length;m++){
   if(Math.floor(m/s)%n)continue;
   for(let i=0;i<n;i++)line[i+1]=line[i]+sum[m+i*s];
   for(let i=0;i<n;i++)sum[m+i*s]=line[Math.min(n,i+reach+1)]-line[Math.max(0,i-reach)];
  }
 }
 const most=.06*(2*reach+1)**3,spots=[];
 for(let m=X;m<d.length-X;m++)if(d[m]<-.62&&sum[m]<most&&[1,nz,X].every(s=>d[m]<=d[m-s]+.3&&d[m]<=d[m+s]+.3||d[m]<=d[m-s]&&d[m]<=d[m+s]))spots.push(m);
 const far=Math.ceil((LEAST+2.5)/cell);
 for(const m of spots){
  const k0=m%nz,j0=Math.floor(m/nz)%ny,i0=Math.floor(m/X);
  for(let i=Math.max(0,i0-far);i<=Math.min(nx-1,i0+far);i++)for(let j=Math.max(0,j0-far);j<=Math.min(ny-1,j0+far);j++)for(let k=Math.max(0,k0-far);k<=Math.min(nz-1,k0+far);k++){
   const x=cell*Math.sqrt((i-i0)**2+(j-j0)**2+(k-k0)**2)-LEAST,n=i*X+j*nz+k;if(x<d[n])d[n]=x;
  }
 }
 return spots.length;
}
// One solid without hollows: the largest inside region, and everything the
// outside cannot reach.
function oneSolid(g){
 const {d,dims:[nx,ny,nz]}=g,X=ny*nz,seen=new Int32Array(d.length);let label=0;const sizes=[0];
 const flood=(start,inside)=>{
  const list=[start];seen[start]=++label;let n=0;
  while(list.length){
   const m=list.pop();n++;const k=m%nz,j=Math.floor(m/nz)%ny,i=Math.floor(m/X);
   for(const [ok,q] of [[i>0,m-X],[i<nx-1,m+X],[j>0,m-nz],[j<ny-1,m+nz],[k>0,m-1],[k<nz-1,m+1]])if(ok&&!seen[q]&&(d[q]<0)===inside){seen[q]=label;list.push(q)}
  }
  sizes.push(n);return label;
 };
 const outside=flood(0,false);let best=0;
 for(let m=0;m<d.length;m++)if(!seen[m]&&d[m]<0){const l=flood(m,true);if(sizes[l]>(sizes[best]||0))best=l}
 for(let m=0;m<d.length;m++){if(d[m]<0&&seen[m]!==best)d[m]=Math.max(.05,-d[m]);else if(d[m]>=0&&seen[m]!==outside)d[m]=-Math.max(.05,d[m])}
 return sizes[best]*g.cell**3;
}
// A bent tail or a tilted head still belongs to the middle. For every line from
// left to right this finds how far the middle of the body lies off the plane,
// following it outward from the lines that certainly cross it.
function middleShift(g,zero){
 const {d,dims:[nx,ny,nz],cell}=g,X=ny*nz,rows=ny*nz,runs=new Array(rows),shift=new Float32Array(rows).fill(NaN),queue=[];
 for(let r=0;r<rows;r++){
  const list=[];let from=-1;for(let i=0;i<nx;i++){const on=d[i*X+r]<0;if(on&&from<0)from=i;if(!on&&from>=0){list.push([from-zero,i-1-zero]);from=-1}}
  runs[r]=list;
  const mid=list.find(([a,b])=>a<=0&&b>=0);
  if(mid){const c=(mid[0]+mid[1])/2;if(Math.abs(c)<=Math.max(1.5,.3*(mid[1]-mid[0]))){shift[r]=c;queue.push(r)}}
 }
 for(let q=0;q<queue.length;q++){
  const r=queue[q],k=r%nz,j=Math.floor(r/nz);
  for(const [ok,m] of [[j>0,r-nz],[j<ny-1,r+nz],[k>0,r-1],[k<nz-1,r+1]])if(ok&&!Number.isFinite(shift[m])){
   let best=null;for(const [a,b] of runs[m]){const c=(a+b)/2;if(best==null||Math.abs(c-shift[r])<Math.abs(best-shift[r]))best=c}
   shift[m]=best!=null&&Math.abs(best-shift[r])<1.7?best:shift[r];queue.push(m);
  }
 }
 // Smoothed, so that the body bends back as a whole.
 let a=shift.map(x=>Number.isFinite(x)?x:0);const weight=Float32Array.from(runs,l=>l.length?1:.05);
 for(let pass=0;pass<14;pass++){const b=new Float32Array(rows);for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){let s=0,w=0;for(const [p,q] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const y=j+p,z=k+q;if(y<0||z<0||y>=ny||z>=nz)continue;const m=y*nz+z;s+=weight[m]*a[m];w+=weight[m]}b[j*nz+k]=s/w}a=b}
 return (y,z)=>{const j=Math.max(0,Math.min(ny-1,Math.round((y-g.o[1])/cell))),k=Math.max(0,Math.min(nz-1,Math.round((z-g.o[2])/cell)));return a[j*nz+k]*cell};
}
// Surface nets: one point in each cell the skin passes through. With `half`,
// only the right side is made; its open edge lies exactly on x = 0.
function gridSkin({d,o,dims:[nx,ny,nz],cell},half){
 const X=ny*nz,at=new Int32Array(d.length).fill(-1),v=[],f=[],first=half?(nx>>1)-1:0,E=[];for(let a=0;a<8;a++)for(const b of [1,2,4])if(!(a&b))E.push([a,a|b]);
 const off=[0,X,nz,X+nz,1,X+1,nz+1,X+nz+1];
 for(let i=first;i<nx-1;i++)for(let j=0;j<ny-1;j++)for(let k=0;k<nz-1;k++){
  const n=i*X+j*nz+k;let low=0;for(const q of off)if(d[n+q]<0)low++;if(!low||low===8)continue;
  let x=0,y=0,z=0,c=0;for(const [a,b] of E){const p=d[n+off[a]],q=d[n+off[b]];if(p<0===q<0)continue;const t=p/(p-q);c++;x+=(a&1)+t*((b&1)-(a&1));y+=(a>>1&1)+t*((b>>1&1)-(a>>1&1));z+=(a>>2&1)+t*((b>>2&1)-(a>>2&1))}
  at[n]=v.length;v.push([half&&i===first?0:o[0]+(i+x/c)*cell,o[1]+(j+y/c)*cell,o[2]+(k+z/c)*cell]);
 }
 const quad=(a,b,c,e,turn)=>{const q=[at[a],at[b],at[c],at[e]];if(q.some(x=>x<0))return;if(turn)q.reverse();if(len(sub(v[q[0]],v[q[2]]))<=len(sub(v[q[1]],v[q[3]])))f.push([q[0],q[1],q[2]],[q[0],q[2],q[3]]);else f.push([q[0],q[1],q[3]],[q[1],q[2],q[3]])};
 for(let i=Math.max(1,first);i<nx-1;i++)for(let j=1;j<ny-1;j++)for(let k=1;k<nz-1;k++){
  const n=i*X+j*nz+k,on=d[n]<0;
  if(on!==d[n+X]<0)quad(n-nz-1,n-1,n,n-nz,!on);
  if(i>first||!half){if(on!==d[n+nz]<0)quad(n-X-1,n-X,n,n-1,!on);if(on!==d[n+1]<0)quad(n-X-nz,n-nz,n,n-X,!on)}
 }
 return {v,f};
}
// Colors further apart than this on the left and right are worth a remark.
function sidesDiffer(paint){let part=0,all=0;for(const [a,b,area] of paint){if(!a||!b)continue;all+=area;if(colorGap(labColor(a),labColor(b))>28)part+=area}return all?part/all:0}
// Prepare a model for planning. Returns the model unchanged when it is made of
// several separate shells, except that it is turned to face the planner.
// Where two bits of skin barely touch, one edge can belong to four triangles.
// Pair them so that each pair encloses its own stuffing, then give every fan of
// triangles its own copy of the point they shared.
function partTouching(s){
 const edges=new Map();s.f.forEach((t,i)=>{for(let j=0;j<3;j++){const k=edgeId(t[j],t[(j+1)%3]);if(!edges.has(k))edges.set(k,[]);edges.get(k).push(i)}});
 const crowded=[...edges].filter(([,l])=>l.length>2);if(!crowded.length)return;
 const mates=new Map(),points=new Set();
 for(const [k,l] of crowded){
  const a=Math.floor(k/EDGE),b=k%EDGE,way=unit3(sub(s.v[b],s.v[a])),x=unit3(cross(way,Math.abs(way[2])<.8?[0,0,1]:[1,0,0])),y=cross(way,x);points.add(a).add(b);
  // Around the edge, stuffing lies between a triangle that runs along it one way and the next that runs the other way.
  const list=l.map(i=>{const t=s.f[i],d=sub(s.v[t.find(q=>q!==a&&q!==b)],s.v[a]);return {i,ahead:t[(t.indexOf(a)+1)%3]===b,at:Math.atan2(dot(d,y),dot(d,x))}}).sort((p,q)=>p.at-q.at),n=list.length,pairs=[];
  for(let q=0;q<n;q++){const p=list[q],next=list[(q+1)%n];if(!p.ahead&&next.ahead)pairs.push([p.i,next.i])}
  mates.set(k,pairs);
 }
 for(const p of points){
  const mine=[];s.f.forEach((t,i)=>{if(t.includes(p))mine.push(i)});
  const root=new Map(mine.map(i=>[i,i])),find=i=>{while(root.get(i)!==i)i=root.get(i);return i};
  for(const i of mine)for(const q of s.f[i])if(q!==p){const k=edgeId(p,q);for(const [a,b] of mates.get(k)||(l=>l?.length===2?[l]:[])(edges.get(k)))if(root.has(a)&&root.has(b))root.set(find(a),find(b))}
  const fans=[...new Set(mine.map(find))];
  s.fans=[...(s.fans||[]),...fans.slice(1).map(r=>({p,faces:mine.filter(i=>find(i)===r)}))];
 }
 // Copy the points last, so that the edges above keep their names.
 for(const {p,faces} of s.fans||[]){const copy=s.v.push(s.v[p].slice())-1;for(const i of faces)s.f[i]=s.f[i].map(k=>k===p?copy:k)}
 delete s.fans;
}
// The open rim of a half skin lies on the mirror plane, and nothing else does.
// An inner edge between two rim points would belong to four triangles once the
// other half is added, so it gets a point of its own beside the plane.
function trueMiddle(s){
 const edges=new Map();s.f.forEach((t,i)=>{for(let j=0;j<3;j++){const k=edgeId(t[j],t[(j+1)%3]);if(!edges.has(k))edges.set(k,[]);edges.get(k).push(i)}});
 const rim=new Set();for(const [k,l] of edges)if(l.length===1)rim.add(Math.floor(k/EDGE)).add(k%EDGE);
 s.v.forEach((p,k)=>{if(rim.has(k))p[0]=0;else if(p[0]<.05)p[0]=.05});
 for(const [k,l] of edges){
  const a=Math.floor(k/EDGE),b=k%EDGE;if(l.length!==2||!rim.has(a)||!rim.has(b))continue;
  const m=s.v.push(s.v[a].map((x,j)=>j?(x+s.v[b][j])/2:.05))-1;
  for(const i of s.f.map((t,i)=>t.includes(a)&&t.includes(b)?i:-1).filter(i=>i>=0)){const t=s.f[i];s.f[i]=t.map(x=>x===b?m:x);s.f.push(t.map(x=>x===a?m:x))}
 }
}
function remoldModel(model,{format=model.format||'',target=MODEL_TARGET,symmetric=true,soften=2,merge=false,memo={}}={}){
 const {lo,size}=boundsOf(model.v),most=Math.max(...size);if(!(Math.min(...size)>.004*most))return model;
 const up=wayUp(model,format);
 // Stand it on z, a hundred units long, facing the way the format says.
 const scale=100/most,stood=standUp(model.v.map(p=>p.map((x,k)=>(x-lo[k])*scale)),up);
 let f=model.f,kept=f.map((_,i)=>i).filter(i=>triangleArea({v:stood,f},i)>1e-9);
 const surfaces=kept.map(i=>model.surfaces?.[i]??null);f=kept.map(i=>f[i]);
 if(insideOut(stood,f)){f=f.map(([a,b,c])=>[a,c,b]);for(let i=0;i<surfaces.length;i++){const s=surfaces[i];if(s?.coords)surfaces[i]={...s,coords:[s.coords[0],s.coords[2],s.coords[1]]}}}
 const groups=facePatches({v:stood,f},f.map(()=>0)).groups,sizes=groups.map(g=>g.reduce((a,i)=>a+triangleArea({v:stood,f},i),0)),largest=groups[sizes.indexOf(Math.max(...sizes))],shells=sizes.slice().sort((a,b)=>b-a),rest=shells.slice(1).reduce((a,b)=>a+b,0)/shells[0];
 const keep=(name,make)=>memo[name]??=make(),grid=keep('grid',()=>distanceGrid(stood,f,2)),plane=keep('plane',()=>{const seek=surfaces.some(Boolean)?surfaceFinder(stood,f,3):null;return findPlane(grid,surfacePoints(stood,f,500),seek&&(p=>{if(p.w)return surfaceColor(surfaces,p.face,p.w);const h=seek(p,8);return h.face<0?null:surfaceColor(surfaces,h.face,[1-h.u-h.w,h.u,h.w])}))}),even=symmetric&&plane.off<3.3&&plane.share>.69;
 // The mirror plane becomes x = 0; of the two ways to face, the nearer one.
 let n=plane.n;if(n[0]<0||Math.abs(n[0])<1e-6&&n[1]<0)n=n.map(x=>-x);
 const across=even?n:[1,0,0],tall=unit3(sub([0,0,1],across.map(x=>x*across[2]))),deep=cross(tall,across),origin=even?dot(n,plane.n)*plane.at:0;
 const turned=stood.map(p=>[dot(p,across)-origin,dot(p,deep),dot(p,tall)]),known=(model.up===1||model.rigged)&&Math.abs(across[0])>.7;
 const base={...model,f,surfaces:model.surfaces?surfaces:undefined,up:2,front:known?-1:undefined,mirrorAxis:even?0:-1,symmetry:plane.share,turned:{v:turned,f,surfaces:model.surfaces?surfaces:undefined}};
 // Clothes, hair and other separate shells keep their own shapes and seams.
 if(rest>.02&&!merge&&!(even&&plane.off<1.6))return {...base,v:turned,mirrorAxis:-1};
 const b=boundsOf(turned),wide=even?Math.max(-b.lo[0],b.hi[0]):0,cell=CELL;
 // Nodes lie half a cell on either side of x = 0, so its points fall on it.
 const nx=even?2*(Math.ceil(wide/cell)+AROUND):Math.ceil(b.size[0]/cell)+2*AROUND,g={cell,o:[even?-(nx-1)/2*cell:b.lo[0]-AROUND*cell,b.lo[1]-AROUND*cell,b.lo[2]-AROUND*cell],dims:[nx,Math.ceil(b.size[1]/cell)+2*AROUND,Math.ceil(b.size[2]/cell)+2*AROUND]};
 const own=keep('own'+merge,()=>distanceGrid(turned,rest>.02&&!merge?largest.map(i=>f[i]):f,cell)),read=gridReader(own),[,ny,nz]=g.dims,X=ny*nz;g.d=new Float32Array(nx*X);
 const sample=(shift=()=>0)=>{for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){const y=g.o[1]+j*cell,z=g.o[2]+k*cell;g.d[i*X+j*nz+k]=read(g.o[0]+i*cell+shift(y,z),y,z)}thick=thickenGrid(g);softenGrid(g,soften);return oneSolid(g)};
 let thick=0;sample();
 let shift=()=>0,side=1;
 if(even){
  shift=middleShift(g,(nx-1)/2);
  // A hat that leans is straightened together with everything on it.
  if(rest>.02&&!merge)return {...base,straightened:true,v:turned.map(([x,y,z])=>[x-shift(y,z),y,z])};
  sample(shift);
  // The side whose limbs reach out further is easier to read and to sew.
  let lean=0;for(let i=0;i<nx/2;i++)for(let r=0;r<X;r++){const w=(nx-1)/2-i;if(g.d[(nx-1-i)*X+r]<0)lean+=w*w;if(g.d[i*X+r]<0)lean-=w*w}
  side=lean<0?-1:1;
  const half=g.d.slice();
  for(let i=nx/2;i<nx;i++)for(let r=0;r<X;r++){const far=(i-(nx-1)/2)*cell,t=Math.min(1,far/7),w=.5+.5*t*t*(3-2*t),p=half[(side>0?i:nx-1-i)*X+r],q=half[(side>0?nx-1-i:i)*X+r],x=w*p+(1-w)*q;g.d[i*X+r]=x;g.d[(nx-1-i)*X+r]=x}
  oneSolid(g);
 }
 const skin=gridSkin(g,even),slim=skin.f.length>(even?target/2:target)?collapseMesh(skin.v,skin.f,even?target/2:target):skin;
 partTouching(slim);if(even)trueMiddle(slim);
 // Every new point knows where it came from on the original.
 const old={v:turned,f,surfaces},unit=1.5*Math.sqrt(shells[0]/f.length),from=q=>slim.v.map(([x,y,z])=>[q*x+shift(y,z),y,z]);
 let warnings=[...(model.warnings||[])],paint=null,v=slim.v,faces=slim.f;
 if(surfaces.some(Boolean)){
  paint=bakeColors(old,{v:from(side),f:slim.f,flip:side<0},unit);
  if(even){
   const find=surfaceFinder(turned,f,1.6*unit),tone=(p)=>{const h=find(p,9);return h.face<0?null:surfaceColor(surfaces,h.face,[1-h.u-h.w,h.u,h.w])};
   const l=from(1),r=from(-1),differ=sidesDiffer(slim.f.map((t,i)=>[tone(average(t.map(k=>l[k]))),tone(average(t.map(k=>r[k]))),triangleArea(slim,i)]));
   if(differ>.03)warnings.push('The colors on the left and right differ on about '+Math.round(100*differ)+'% of the surface. The pattern uses one side for both.');
  }
 }
 if(even){
  const twin=new Map();v=slim.v.slice();slim.v.forEach((p,i)=>{if(p[0]===0)twin.set(i,i);else{twin.set(i,v.length);v.push([-p[0],p[1],p[2]])}});
  faces=slim.f.concat(slim.f.map(([a,b,c])=>[a,c,b].map(k=>twin.get(k))));
  if(paint)paint=paint.concat(paint.map(s=>s?.coords?{...s,coords:[s.coords[0],s.coords[2],s.coords[1]]}:s));
 }
 return {...base,soft:true,v,f:faces,surfaces:paint||undefined,warnings,thickened:thick>4,reduced:{from:model.f.length,to:faces.length}};
}
// How hard the toy may be to sew. `fit` is the stretch a panel may keep before it
// gets another seam, `soft` how strongly the shape may be simplified, in the
// order to try. A clean model keeps its shape; when the pattern comes out fussy,
// a softer copy is planned too and the easier toy is kept. `halves` is the
// stretch at which two flat shapes still make the whole toy, and `lazy` weighs
// the work of one more piece against a closer shape.
const LEVELS={easy:{fit:.22,soft:[5,9],halves:.32,lazy:3.5},medium:{fit:.12,soft:[2,5,3.5,9],halves:.17,lazy:1},detailed:{fit:.055,soft:[2,9],halves:.1,lazy:.3}};
const levelNamed=name=>LEVELS[name]||LEVELS.medium;
// Which softness to plan next, or null when the best attempt so far will do.
// Tried ones are {soften,failed,gap,work,easy,rigid}. When an area could still
// not be laid flat, all loose parts are melted into one skin at the very end.
// Plans changed by hand (`only`) keep the softness of the plan they started from.
function nextSoft(level,tried,only=null){
 const good=tried.filter(t=>!t.failed).sort((a,b)=>a.work-b.work)[0];
 if(only!=null){if(!tried.length)return only;if(good)return null}
 const left=levelNamed(level).soft.filter(x=>!tried.some(t=>t.soften===x)&&!((x===5||x===3.5)&&tried.some(t=>t.rigid)));
 // The softest shape is only for models that leave holes otherwise; the one in
 // between is for plans that are still fussy after two tries. Only a very simple
 // toy, such as a ball or a star, is settled at once.
 const next=left.find(x=>!good||good.gap>=.002||x<9&&good.work>=(x===3.5?Math.max(20,1.15*good.easy):15));
 return next??null;
}
// One attempt, finished down to plain data. `memo` keeps what attempts share.
function tryPlan(model,options,soften,report=()=>{},memo={}){
 const bare=plan=>plan.mesh.piece.filter((p,i)=>p<0&&plan.mesh.trim[i]<0).length/plan.mesh.piece.length;
 report(soften>2?'Trying a simpler shape…':'Cleaning up the shape…');
 const shape=memo['shape'+soften]??=(()=>{try{return remoldModel(model,{symmetric:options.mirror!=='none',soften,merge:soften===9,memo})}catch{return {...model,v:standUp(model.v,wayUp(model)),up:2}}})();
 const rigid=!shape.soft&&!shape.straightened;
 let plan;try{plan=buildPlan(shape,options,report)}catch(error){return {soften,failed:error.message,rigid}}
 const gap=bare(plan),work=sewingWork(plan,clothNamed(options.cloth).fit)+1000*gap;
 plan.gap=gap;plan.soften=soften;plan.work=work;plan.level=options.level||'medium';plan.shape={surfaces:shape.surfaces};plan.turned=shape.turned||{v:model.v,f:model.f,surfaces:model.surfaces};
 for(const text of shape.warnings||[])if(!(model.warnings||[]).includes(text))plan.notes.push({level:'info',text});
 if(shape.thickened)plan.notes.push({level:'info',text:'Some parts were too thin to turn and stuff, so they were made thicker.'});
 if(shape.soft)plan.notes.push({level:'info',text:'Small bumps, folds and loose details were smoothed before cutting, because stuffed cloth cannot hold them.'});
 return {soften,gap,work,easy:easyWork(plan),rigid,plan};
}
const bestPlan=tried=>{const good=tried.filter(t=>!t.failed).sort((a,b)=>a.work-b.work)[0];if(good)return good.plan;throw Error(tried[0]?.failed||'This model could not be planned.')};
// From an opened model to a finished plan: clean the shape, cut it, sew it
// together virtually, and try again softer where that helps.
function planModel(model,options={},report=()=>{}){
 const tried=[],memo={};
 for(let soften;(soften=nextSoft(options.level,tried))!=null;)tried.push(tryPlan(model,options,soften,report,memo));
 return bestPlan(tried);
}
// What a toy with this many parts may take before a simpler shape is worth trying.
const easyWork=plan=>4+5*plan.parts.reduce((n,p)=>n+(p.pair?2:1),0);
// Pieces to cut, seams to sew, cloth that has to stretch, and likeness when sewn.
function sewingWork(plan,give=1){
 const pull=plan.mesh.strain.filter(x=>Math.abs(x)>.15*give).length/plan.mesh.strain.length;
 return plan.seams.length+plan.pieces.reduce((n,p)=>n+p.copies,0)+40*pull+3*(plan.sewn?.mean||0);
}
