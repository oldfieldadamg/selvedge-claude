// Simplification: detail that cloth cannot show is removed before any seam is
// planned. Shades become one fabric, and shapes too small to sew are rounded off.

// ---- Shades ---------------------------------------------------------------
// A drawn edge changes color at once; shading keeps changing on both sides. Each
// border between two color areas is measured across, close by and a few units
// away, and the change found beside it is taken off. Areas without a clear step
// between them become one fabric.
const REACH=3.2,SHADE_LIMIT=12;
function borderSteps(s,patch,near,lab,edges){
 const n=s.f.length,area=new Float64Array(n),center=new Float64Array(3*n),color=new Float64Array(3*n),stamp=new Int32Array(n),list=new Int32Array(420),out=[];let turn=0;
 for(let i=0;i<n;i++){area[i]=triangleArea(s,i);const c=average(s.f[i].map(k=>s.v[k]));for(let k=0;k<3;k++){center[3*i+k]=c[k];color[3*i+k]=lab[i][k]}}
 // Mean colors on one side of a border: up to REACH away from it, and beyond.
 const look=(from,mid,along)=>{
  let x=center[3*from]-mid[0],y=center[3*from+1]-mid[1],z=center[3*from+2]-mid[2],d=x*along[0]+y*along[1]+z*along[2];
  x-=d*along[0];y-=d*along[1];z-=d*along[2];const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
  let size=1;const sum=[0,0,0,0,0,0,0,0];list[0]=from;stamp[from]=++turn;
  for(let q=0;q<size;q++){
   const i=list[q],p0=center[3*i]-mid[0],p1=center[3*i+1]-mid[1],p2=center[3*i+2]-mid[2],far=Math.sqrt(p0*p0+p1*p1+p2*p2);
   if(q&&(far>1.9*REACH||p0*x+p1*y+p2*z<.35*far))continue;
   if(far>.4*REACH){const a=area[i],o=far>REACH?4:0;sum[o]+=a;for(let k=0;k<3;k++)sum[o+1+k]+=a*color[3*i+k]}
   for(const j of near[i])if(stamp[j]!==turn&&size<420){stamp[j]=turn;list[size++]=j}
  }
  const mean=(o,other)=>sum[o]?[sum[o+1]/sum[o],sum[o+2]/sum[o],sum[o+3]/sum[o]]:other,by=mean(0,lab[from]);return [by,mean(4,by)];
 };
 for(const [k,pair] of edges){
  if(pair.length!==2||patch[pair[0]]===patch[pair[1]])continue;
  const [a,b]=pair,p=s.v[Math.floor(k/EDGE)],q=s.v[k%EDGE],mid=mix(p,q,.5),along=unit3(sub(q,p));
  const [u,u2]=look(a,mid,along),[w,w2]=look(b,mid,along);
  out.push({a,b,length:len(sub(p,q)),close:sub(lab[a],lab[b]),wide:sub(u,w),beside:u2.map((x,j)=>x-u[j]+w[j]-w2[j])});
 }
 return out;
}
function mergeShades(s,labels,colors,palette,total,limit=SHADE_LIMIT){
 const {patch,groups,near,edges}=facePatches(s,labels);
 if(groups.length<2)return labels;
 const fill=colors.find(Boolean);if(!fill)return labels;
 const memo=new Map(),known=colors.map(c=>{const k=(c||fill).join();if(!memo.has(k))memo.set(k,labColor(c||fill));return memo.get(k)});
 const area=groups.map(g=>areaOf(s,g)),blank=groups.map(g=>labels[g[0]]<0),parent=groups.map((_,i)=>i),root=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i};
 // Borders per pair of areas, oriented from the first to the second.
 const links=groups.map(()=>new Map());
 const add=(a,b,l,c,w,g,sign)=>{let e=links[a].get(b);if(!e)links[a].set(b,e={l:0,c:[0,0,0],w:[0,0,0],g:[0,0,0]});e.l+=l;for(let k=0;k<3;k++){e.c[k]+=sign*c[k];e.w[k]+=sign*w[k];e.g[k]+=sign*g[k]}};
 for(const e of borderSteps(s,patch,near,known,edges)){
  const a=patch[e.a],b=patch[e.b];if(blank[a]||blank[b])continue;
  const [c,w,g]=[e.close,e.wide,e.beside].map(v=>v.map(x=>x*e.length));add(a,b,e.length,c,w,g,1);add(b,a,e.length,c,w,g,-1);
 }
 // A steady gradient changes as much beside the border as across it.
 const across=(v,g,part)=>{const l=Math.hypot(...v);return l?l-part*Math.max(0,dot(v,g)/l):0},step=e=>Math.max(across(e.c,e.g,.45),across(e.w,e.g,.85))/e.l;
 // The least visible border goes first. Entries made stale by a merge are skipped.
 const heap=[],pop=()=>{
  const top=heap[0],last=heap.pop();if(heap.length){let i=0;while(2*i+1<heap.length){let c=2*i+1;if(c+1<heap.length&&heap[c+1].x<heap[c].x)c++;if(heap[c].x>=last.x)break;heap[i]=heap[c];i=c}heap[i]=last}
  return top;
 },push=(a,b,e)=>{const x=step(e);if(x>=limit)return;const one={a,b,x,l:e.l};let i=heap.length;heap.push(one);while(i){const up=(i-1)>>1;if(heap[up].x<=x)break;heap[i]=heap[up];i=up}heap[i]=one};
 links.forEach((m,a)=>{for(const [b,e] of m)if(a<b)push(a,b,e)});
 while(heap.length){
  const {a,b,l}=pop();
  if(parent[a]!==a||parent[b]!==b||links[a].get(b)?.l!==l)continue;
  const [to,from]=area[a]>=area[b]?[a,b]:[b,a];
  area[to]+=area[from];parent[from]=to;links[to].delete(from);
  for(const [n,e] of links[from]){
   links[n].delete(from);if(n===to)continue;
   add(to,n,e.l,e.c,e.w,e.g,1);add(n,to,e.l,e.c,e.w,e.g,-1);push(to,n,links[to].get(n));
  }
 }
 // Each joined area takes its average color, shared with areas that look alike.
 const sum=new Map();
 groups.forEach((g,n)=>{if(blank[n])return;const r=root(n);if(!sum.has(r))sum.set(r,{rgb:[0,0,0],a:0,parts:0});const e=sum.get(r);e.parts++;for(const i of g)if(colors[i]&&!colors[i].covered){const a=triangleArea(s,i);e.a+=a;for(let k=0;k<3;k++)e.rgb[k]+=a*colors[i][k]}});
 const name=new Map();
 for(const [r,e] of [...sum].sort((p,q)=>q[1].a-p[1].a)){
  if(!e.a||e.parts<2){name.set(r,labels[groups[r][0]]);continue}
  const rgb=e.rgb.map(x=>x/e.a),lab=labColor(rgb),old=labels[groups[r][0]];
  let best=null,gap=e.a>.004*total?7:Infinity;
  for(const p of palette){const d=colorGap(p.lab,lab);if(d<gap){gap=d;best=p}}
  if(!best)palette.push(best={rgb,lab,area:0,id:palette.length});
  name.set(r,best.id);
 }
 const out=labels.map((x,i)=>x<0?x:name.get(root(patch[i]))??x);
 return keepSpots(s,out,known,colors,palette,total,edges);
}
// A soft round spot of another color, such as a rosy cheek, was put there on
// purpose. Shading runs along a shape instead, or differs only in lightness.
function keepSpots(s,labels,known,colors,palette,total,edges){
 const gap=labels.map((x,i)=>x<0||!colors[i]?0:shadeGap(known[i],palette[x].lab)),{patch,groups}=facePatches(s,labels,i=>gap[i]>11),spots=[];
 const rim=new Float64Array(groups.length),mixed=new Uint8Array(groups.length);
 for(const [k,l] of edges){
  const [a,b]=l,u=patch[a],w=b==null?-2:patch[b];if(u===w)continue;
  // The mirror plane is not an edge of the spot.
  const p=s.v[Math.floor(k/EDGE)],q=s.v[k%EDGE],long=b==null&&p[0]===0&&q[0]===0?0:len(sub(p,q));
  for(const [x,y] of [[a,b],[b,a]])if(x!=null&&patch[x]>=0){rim[patch[x]]+=long;if(y!=null&&labels[y]!==labels[x])mixed[patch[x]]=1}
 }
 groups.forEach((g,n)=>{
  const area=areaOf(s,g),peak=Math.max(...g.map(i=>gap[i]));
  if(mixed[n]||peak<24||area<.0008*total||area>.03*total||4*Math.PI*area<.4*rim[n]*rim[n])return;
  spots.push({g,area,peak});
 });
 if(spots.length>6)return labels;
 for(const {g,peak} of spots){
  const core=g.filter(i=>gap[i]>.6*peak),rgb=[0,1,2].map(k=>core.reduce((x,i)=>x+colors[i][k],0)/core.length),p={rgb,lab:labColor(rgb),area:0,id:palette.length};
  palette.push(p);for(const i of g)labels[i]=p.id;
 }
 return labels;
}
// Cloth buried under another part, such as the flesh below an avocado stone, is
// never seen. It takes the main color around it, so it needs no seam of its own.
function coveredFaces(s,shells){
 const hit=new Uint8Array(s.f.length);
 for(const shell of shells){
  const lo=[0,1,2].map(k=>shell.v.reduce((m,p)=>Math.min(m,p[k]),Infinity)-1),hi=[0,1,2].map(k=>shell.v.reduce((m,p)=>Math.max(m,p[k]),-Infinity)+1),tri=shell.f.map(t=>{const [a,b,c]=t.map(k=>shell.v[k]);return [a,sub(b,a),sub(c,a)]});
  const blocked=(p,d)=>tri.some(([a,u,w])=>{
   const hx=d[1]*w[2]-d[2]*w[1],hy=d[2]*w[0]-d[0]*w[2],hz=d[0]*w[1]-d[1]*w[0],e=u[0]*hx+u[1]*hy+u[2]*hz;if(Math.abs(e)<1e-9)return false;
   const qx=p[0]-a[0],qy=p[1]-a[1],qz=p[2]-a[2],x=(qx*hx+qy*hy+qz*hz)/e;if(x<0||x>1)return false;
   const rx=qy*u[2]-qz*u[1],ry=qz*u[0]-qx*u[2],rz=qx*u[1]-qy*u[0],y=(d[0]*rx+d[1]*ry+d[2]*rz)/e;
   return y>=0&&x+y<=1&&(w[0]*rx+w[1]*ry+w[2]*rz)/e>.01;
  });
  s.f.forEach((t,i)=>{
   if(hit[i])return;
   const [a,b,c]=t.map(k=>s.v[k]),p=[0,1,2].map(k=>(a[k]+b[k]+c[k])/3);if(p.some((x,k)=>x<lo[k]||x>hi[k]))return;
   // Hidden means no way out, straight up or to any side.
   const n=unit3(cross(sub(b,a),sub(c,a))),u=unit3(sub(b,a)),w=cross(n,u),from=p.map((x,k)=>x+.02*n[k]);
   if([[0,0],[1,0],[0,1],[-1,0],[0,-1],[2.5,2.5],[-2.5,2.5],[2.5,-2.5],[-2.5,-2.5]].every(([x,y])=>blocked(from,unit3(n.map((z,k)=>z+x*u[k]+y*w[k])))))hit[i]=1;
  });
 }
 return hit;
}
function paintCovered(s,colors,palette,shells){
 if(!shells.length)return;
 const hit=coveredFaces(s,shells);if(!hit.includes(1))return;
 const around=vertexFaces(s);
 for(const g of facePatches(s,s.f.map(()=>0),i=>hit[i]).groups){
  const far=geodesic(s,new Set(g.flatMap(i=>s.f[i])),around),near=new Map();
  s.f.forEach((t,i)=>{if(hit[i]||!colors[i]||Math.min(...t.map(k=>far[k]))>7)return;const k=nearestColor(palette,colors[i]);near.set(k,(near.get(k)||0)+triangleArea(s,i))});
  const main=[...near].sort((a,b)=>b[1]-a[1])[0]?.[0];if(main!=null)for(const i of g)colors[i]=Object.assign(palette[main].rgb.slice(),{covered:true});
 }
}
// Thin lines and small dots fall between the sample points of a coarse surface.
// Triangles crossed by a strong change of color are divided, so none is missed.
const INNER=[[.6,.2,.2],[.2,.6,.2],[.2,.2,.6],[.45,.45,.1],[.45,.1,.45],[.1,.45,.45],[1/3,1/3,1/3]];
function refineInk(s,surfaces,least=1.2){
 const memo=new Map(),lab=c=>{const k=(c[0]>>2)<<12|(c[1]>>2)<<6|c[2]>>2;if(!memo.has(k))memo.set(k,labColor(c));return memo.get(k)};
 for(let pass=0;pass<2;pass++){
  const marks=new Map();let busy=0;
  s.f.forEach((t,i)=>{
   const m=surfaces?.[s.src[i]];if(!m?.image||!m.coords)return;
   const long=t.map((k,j)=>len(sub(s.v[k],s.v[t[(j+1)%3]])));if(Math.max(...long)<least)return;
   const at=INNER.map(w=>lab(surfaceColor(surfaces,s.src[i],[0,1,2].map(k=>w[0]*s.bc[i][0][k]+w[1]*s.bc[i][1][k]+w[2]*s.bc[i][2][k]))));
   if(!at.some(a=>at.some(b=>colorGap(a,b)>40)))return;
   busy++;t.forEach((k,j)=>{if(long[j]>.6*least)marks.set(edgeId(k,t[(j+1)%3]),.5)});
  });
  if(!busy||busy>.3*s.f.length)return s;
  splitEdges(s,marks);
 }
 return s;
}

// ---- Shape ----------------------------------------------------------------
// Stuffed cloth cannot hold wrinkles, carving or shallow dents. Every place is
// rounded as strongly as it can be without moving the surface further than the
// allowed distance, so small relief goes while a nose, ear or leg keeps its size.
const ROUNDING=[1.5,2.25,3.2];
function simplerRadius(s,radius,mirrored,allowed){
 const base=gentleRadius(s,radius,mirrored);
 if(!(allowed>0))return base;
 const n=s.v.length,least=Array.isArray(base)?base:new Array(n).fill(base),near=neighborLists(s),out=least.slice(),open=new Uint8Array(n).fill(1);
 for(const factor of ROUNDING){
  const t=copySurface(s);roundSurface(t,least.map(r=>r<radius?r:r*factor),mirrored);
  const moved=t.v.map((p,i)=>len(sub(p,s.v[i])));
  // One vertex too far keeps its surroundings as they are.
  let far=moved.map((d,i)=>d>allowed||least[i]<radius?1:0);
  for(let ring=0;ring<3;ring++){const next=far.slice();far.forEach((x,i)=>{if(x)for(const k of near[i])next[k]=1});far=next}
  let any=false;for(let i=0;i<n;i++){if(far[i])open[i]=0;if(open[i]){out[i]=least[i]*factor;any=true}}
  if(!any)break;
 }
 return Array.from(diffuse(s,out,6,near));
}
