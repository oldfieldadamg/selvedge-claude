// Sewing plan checks on an invented creature. Run one case with
// node sewing-check.cjs <case>, or all of them side by side without a name.
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
// One plain function around the app's scripts: global lookups in a vm context are slow.
const code=['geometry','shell','viewport','organic','surface','simplify','flatten','cut-lessons','shapes','plan','reduce','pieces','details','sewing','sheet','remold','bulges','twins','sewn'].map(n=>fs.readFileSync(__dirname+'/dist/'+n+'.js','utf8')).join('\n;\n')+`
// Keep the working copy of the last plan so checks can look inside it.
let inner;publishPlan=(old=>plan=>{inner=plan;return old(plan)})(publishPlan);
globalThis.inside=()=>inner;
// Every dart the search proposes on a panel that already has one must leave it whole.
globalThis.tried=[];
dartLines=(old=>(s,faces,context,now)=>{
 const lines=old(s,faces,context,now);
 if(now.piece.slits?.size){
  const base=subSurface(s,faces),index=new Map(base.from.map((k,i)=>[k,i]));
  for(const line of lines){const t={...base,v:base.v.slice(),f:base.f.slice(),from:base.from.slice(),slits:new Set(base.slits)};if(cutDart(t,t.f.map((_,i)=>i),now,line,index))tried.push(isDisc(openSlits(t)))}
 }
 return lines;
})(dartLines);`;
const ctx=new Function('document',code+'\n;return {'+[...new Set([...code.matchAll(/^(?:async )?function\s+(\w+)|^const\s+(\w+)\s*=/gm)].map(m=>m[1]||m[2]))].join(',')+'}')({getElementById:()=>null});
ctx.inside=globalThis.inside;ctx.tried=globalThis.tried;

// ---- An invented creature -------------------------------------------------
const ball=(c,r)=>p=>{const q=p.map((x,k)=>(x-c[k])/r[k]),d=Math.hypot(...q);return (d-1)*Math.min(...r)};
const limb=(a,b,r)=>p=>{const d=b.map((x,k)=>x-a[k]),q=p.map((x,k)=>x-a[k]),t=Math.max(0,Math.min(1,q.reduce((s,x,k)=>s+x*d[k],0)/d.reduce((s,x)=>s+x*x,0)));return Math.hypot(...q.map((x,k)=>x-t*d[k]))-r};
const join=(list,k=3)=>p=>list.map(f=>f(p)).reduce((a,b)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k/4});
// Marching tetrahedra over a grid that is symmetric in x.
function mesh(f,low,high,step){
 const n=low.map((a,k)=>Math.round((high[k]-a)/step)),at=(i,j,k)=>[low[0]+i*step,low[1]+j*step,low[2]+k*step],v=[],tri=[],made=new Map(),value=new Map();
 const id=(i,j,k)=>(i*(n[1]+1)+j)*(n[2]+1)+k,g=c=>{const q=id(...c);if(!value.has(q))value.set(q,f(at(...c))||1e-9);return value.get(q)};
 const cross=(a,b)=>{const p=id(...a),q=id(...b),key=p<q?p+'/'+q:q+'/'+p;if(!made.has(key)){const x=g(a),y=g(b),t=Math.max(.12,Math.min(.88,x/(x-y))),P=at(...a),Q=at(...b);made.set(key,v.push(P.map((c,m)=>c+t*(Q[m]-c)))-1)}return made.get(key)};
 for(let i=0;i<n[0];i++)for(let j=0;j<n[1];j++)for(let k=0;k<n[2];k++){
  const s=i<n[0]/2,X=s?0:1,Y=s?1:0,c=[[X,0,0],[Y,0,0],[Y,1,0],[X,1,0],[X,0,1],[Y,0,1],[Y,1,1],[X,1,1]].map(o=>[i+o[0],j+o[1],k+o[2]]);
  for(const t of [[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]]){
   const q=t.map(m=>c[m]),a=q.filter(x=>g(x)<0),b=q.filter(x=>g(x)>=0);
   if(!a.length||!b.length)continue;
   const faces=a.length===2?(([p,r,s,t])=>[[p,r,s],[s,r,t]])([cross(a[0],b[0]),cross(a[0],b[1]),cross(a[1],b[0]),cross(a[1],b[1])]):[(a.length===1?b.map(x=>cross(a[0],x)):a.map(x=>cross(x,b[0])))];
   const out=[0,1,2].map(m=>b.reduce((z,x)=>z+x[m]/b.length,0)-a.reduce((z,x)=>z+x[m]/a.length,0));
   for(const h of faces){
    const [A,B,C]=h.map(m=>v[m]),N=[0,1,2].map(m=>(B[(m+1)%3]-A[(m+1)%3])*(C[(m+2)%3]-A[(m+2)%3])-(B[(m+2)%3]-A[(m+2)%3])*(C[(m+1)%3]-A[(m+1)%3]));
    tri.push(N.reduce((z,x,m)=>z+x*out[m],0)<0?[h[0],h[2],h[1]]:h);
   }
  }
 }
 return {v,f:tri};
}
// Front and back views share one picture, so the belly edge ignores the triangles.
const W=512,H=256,BLUE=[86,140,200],CREAM=[240,225,180],DARK=[30,30,36];
const belly=(x,z)=>(x/10.5)**2+((z+9)/15)**2<1,patch=(x,z)=>(x/5)**2+((z+9)/7)**2<1,eye=(x,z)=>(Math.abs(x)-6)**2+(z-23)**2<4.4;
function picture(){
 const data=new Uint8ClampedArray(W*H*4);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const front=x<256,px=((x%256)+.5)/256*80-40,pz=40-(y+.5)/256*80,c=front&&belly(px,pz)?CREAM:front&&eye(px,pz)?DARK:BLUE;
  data.set([...c,255],4*(y*W+x));
 }
 return {width:W,height:H,data};
}
// A drawn face on a body that is painted lighter above and darker below.
const smile=(x,z)=>Math.abs(x)<4&&Math.abs(z-(12.5+.12*x*x))<.55,white=(x,z)=>(Math.abs(x)-6)**2+(z-23)**2<9,pupil=(x,z)=>(Math.abs(x)-6)**2+(z-23)**2<3;
function facePicture(){
 const image=picture();
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const front=x<256,px=((x%256)+.5)/256*80-40,pz=40-(y+.5)/256*80,light=.72+.5*(pz+40)/80;
  image.data.set([...(front&&pupil(px,pz)?DARK:front&&white(px,pz)?[250,250,250]:front&&smile(px,pz)?[110,30,40]:front&&patch(px,pz)?CREAM:BLUE.map(c=>c*light)),255],4*(y*W+x));
 }
 return image;
}
function dress(m,image){
 return m.f.map(t=>{
  const [a,b,c]=t.map(k=>m.v[k]),ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),shift=ny<0?0:.5;
  return {image,color:[255,255,255],coords:[a,b,c].map(p=>[shift+(p[0]+40)/160,(40-p[2])/80])};
 });
}
const zigzag=[[14,-14],[24,-6],[20,-2],[32,8],[28,12],[40,30],[24,16],[28,10],[16,0],[20,-5]];
function plate(){
 // A flat zigzag tail in the mirror plane, as a separate closed shell.
 const v=[],f=[],n=zigzag.length;
 for(const x of [-1,1])for(const [y,z] of zigzag)v.push([x,y,z]);
 const ears=ring=>{const left=ring.slice(),out=[],turn=(a,b,c)=>(zigzag[b][0]-zigzag[a][0])*(zigzag[c][1]-zigzag[a][1])-(zigzag[b][1]-zigzag[a][1])*(zigzag[c][0]-zigzag[a][0]);
  const sign=Math.sign(ring.reduce((s,a,i)=>{const b=ring[(i+1)%ring.length];return s+zigzag[a][0]*zigzag[b][1]-zigzag[b][0]*zigzag[a][1]},0));
  while(left.length>3){const i=left.findIndex((b,i)=>{const a=left[(i+left.length-1)%left.length],c=left[(i+1)%left.length];return sign*turn(a,b,c)>0&&!left.some(p=>p!==a&&p!==b&&p!==c&&sign*turn(a,b,p)>=0&&sign*turn(b,c,p)>=0&&sign*turn(c,a,p)>=0)});if(i<0)throw Error('tail fixture');out.push([left[(i+left.length-1)%left.length],left[i],left[(i+1)%left.length]]);left.splice(i,1)}
  return {out:[...out,left],sign}};
 const {out,sign}=ears([...zigzag.keys()]);
 for(const [a,b,c] of out)f.push(sign>0?[a,c,b]:[a,b,c],sign>0?[a+n,b+n,c+n]:[a+n,c+n,b+n]);
 for(let i=0;i<n;i++){const j=(i+1)%n;f.push(...(sign>0?[[i,j,j+n],[i,j+n,i+n]]:[[i,j+n,j],[i,i+n,j+n]]))}
 return {v,f};
}
const solids=[ball([0,0,-10],[13,11,18]),ball([0,-1,19],[14,12,12]),limb([9,0,0],[27,-2,4],4.5),limb([-9,0,0],[-27,-2,4],4.5),limb([8,-2,-22],[11,-5,-35],4.8),limb([-8,-2,-22],[-11,-5,-35],4.8)];
function creature({painted=true,tail=true,shape=solids,step=2.1,image=picture()}={}){
 const m=mesh(join(shape),[-33.6,-21,-42],[33.6,21,42],step),surfaces=painted?dress(m,image):m.f.map(()=>null);
 if(tail){const p=plate(),base=m.v.length;m.v.push(...p.v);m.f.push(...p.f.map(t=>t.map(k=>k+base)));surfaces.push(...p.f.map(()=>painted?{color:[86,140,200]}:null))}
 return {...m,surfaces};
}

// ---- Promises every plan must keep ----------------------------------------
function promises(plan,model){
 assert(plan.pieces.length>1);
 if(process.env.VERBOSE)for(const p of ctx.inside().pieces)console.log(p.letter,p.name,'x'+p.copies,p.fold?'fold':'','peak '+(100*p.peak).toFixed(0)+'%','flips '+(100*p.assessed.flat.flips).toFixed(3)+'%','width '+(p.width||0).toFixed(1),'area '+p.area.toFixed(0));
 for(const p of ctx.inside().pieces){
  // Slivers along a cut may turn over. A visible patch of cloth may not.
  assert(p.assessed.flat.flips<.003,p.name+' has folded-over cloth: '+(100*p.assessed.flat.flips).toFixed(2)+'%');
  for(const line of [p.shape.outline,ctx.allowanceLine(p.shape.outline,3)])assert(!crossing(line),p.name+' has an outline that crosses itself');
 }
 for(const s of plan.seams){
  if(s.sides.length<2)continue;
  const [a,b]=s.sides;
  assert(Math.abs(a.length-b.length)<=Math.max(.35,.015*s.solid),'Seam '+s.id+' sides differ: '+a.length.toFixed(2)+' / '+b.length.toFixed(2));
 }
 // Every edge of every piece is a numbered seam, a dart, a fold or a marked opening.
 for(const p of plan.pieces)for(const l of p.shape.lines)assert(l.seam||l.length<1.5||['fold','dart','open'].includes(l.type),p.name+' has an unexplained edge');
 // The search drops darts that split a panel, but most proposals should be usable.
 const usable=ctx.tried.filter(Boolean).length;
 assert(usable>=.5*ctx.tried.length,'Only '+usable+' of '+ctx.tried.length+' further darts keep their panel whole');
 const settings={size:200,gap:6,width:900,height:3000},sheet=ctx.draftSheet(plan,settings);
 assert.doesNotMatch(sheet.source,/NaN|Infinity|undefined/);
 assert.match(sheet.source,/width="900mm"/);
 assert.equal(sheet.count,plan.pieces.reduce((n,p)=>n+p.copies,0));
 assert(sheet.sections.every(s=>s.fits));
 // Plain data only: it has to survive the trip out of the worker.
 structuredClone(plan);
 return sheet;
}
function crossing(l){
 const n=l.length,turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  if(!i&&j===n-1)continue;
  const a=l[i],b=l[i+1],c=l[j],d=l[(j+1)%n];
  if(turn(a,b,c)*turn(a,b,d)<-1e-9&&turn(c,d,a)*turn(c,d,b)<-1e-9)return true;
 }
 return false;
}
const outlineArea=l=>Math.abs(l.reduce((s,p,i)=>{const q=l[(i+1)%l.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2);
const cases={
 creature(){
  const model=creature(),plan=ctx.buildPlan(model);promises(plan,model);
  assert.equal(plan.mirror.axis,0);
  // Left and right come from one drafted side: folded pieces or mirrored pairs.
  for(const p of plan.pieces)assert(p.fold||p.copies===2,p.name+' has no mirrored partner');
  const names=plan.parts.map(p=>p.name).join();
  assert.equal(plan.parts.filter(p=>p.pair).length,2,'Expected one pair of arms and one of legs, got '+names);
  // The belly is its own cloth, close to its painted size, and its edge ignores the mesh.
  assert.equal(plan.fabrics.length,2);
  const cream=plan.pieces.filter(p=>plan.fabrics[p.fabric].hex!==plan.fabrics[0].hex);
  assert.equal(cream.length,1);assert(cream[0].fold);
  const painted=Math.PI*10.5*15*plan.frame.scale**2;
  const used=plan.mesh,split=new Map();
  used.src.forEach((s,i)=>{if(s>=0&&used.piece[i]>=0){if(!split.has(s))split.set(s,new Set());split.get(s).add(used.fabric[i])}});
  assert([...split.values()].filter(s=>s.size>1).length>10,'The color seam should cross triangles');
  assert(cream[0].area>.85*painted&&cream[0].area<1.25*painted,'Belly area '+cream[0].area.toFixed(0)+' against '+painted.toFixed(0));
  // Eyes stay whole, as a matching pair on one face piece.
  const eyes=plan.details.filter(d=>d.used);
  assert.equal(eyes.length,1);assert.equal(eyes[0].count,2);assert.equal(eyes[0].pieces.length,1);
  // The zigzag tail keeps its corners.
  const tail=plan.pieces.filter(p=>plan.parts[p.part].flat);
  assert(tail.length);
  for(const p of tail){const loop=p.shape.outline,hull=ctx.convexLoop(loop.map(q=>[...q]));assert(outlineArea(loop)<.8*outlineArea(hull),'The tail lost its concave corners')}
  // Order of work: limbs before the body, attachment last, one place to stuff.
  assert.match(plan.steps.at(-1).title,/Attach/);
  assert(plan.seams.some(s=>s.gap));
 },
 plain(){
  const model=creature({painted:false}),plan=ctx.buildPlan(model);promises(plan,model);
  assert.equal(plan.fabrics.length,1);
  assert.equal(plan.mirror.axis,0);
 },
 touching(){
  // Legs that merge between the feet leave a tight notch in the body panels.
  const model=creature({painted:false,shape:[...solids.slice(0,4),limb([6,-2,-24],[7,-5,-34],5),limb([-6,-2,-24],[-7,-5,-34],5)]});
  promises(ctx.buildPlan(model),model);
 },
 lopsided(){
  const model=creature({tail:false,shape:[...solids.slice(0,3),limb([-9,0,0],[-14,-2,16],4.5),...solids.slice(4)]}),plan=ctx.buildPlan(model);promises(plan,model);
  assert.equal(plan.mirror.axis,-1);
  assert(plan.pieces.every(p=>!p.fold&&p.copies===1));
  assert(plan.notes.some(n=>/not symmetric/.test(n.text)));
 },
 open(){
  // A hole in the bottom and turned faces, as exported by many sculpting tools.
  const model=creature({tail:false}),keep=model.f.map((t,i)=>i).filter(i=>model.f[i].some(k=>model.v[k][2]>-37.5));
  const plan=ctx.buildPlan({v:model.v,f:keep.map(i=>model.f[i]),surfaces:keep.map(i=>model.surfaces[i])});promises(plan,model);
 },
 shells(){
  // Limbs as separate closed solids pushed into the body, and no connection at all.
  const parts=solids.map(s=>mesh(s,[-33.6,-21,-42],[33.6,21,42],2.8)),model={v:[],f:[],surfaces:[]};
  for(const m of parts){const b=model.v.length;model.v.push(...m.v);model.f.push(...m.f.map(t=>t.map(k=>k+b)));model.surfaces.push(...m.f.map(()=>({color:BLUE})))}
  const plan=ctx.buildPlan(model);promises(plan,model);
  assert(plan.parts.filter(p=>p.pair).length>=2,'Separate limbs should pair up');
 },
 drawn(){
  // Painted shading is one cloth, and a drawn face is sewn on, never cut into the panels.
  const model=creature({tail:false,image:facePicture()}),plan=ctx.buildPlan(model),sheet=promises(plan,model);
  assert.equal(plan.fabrics.length,1,'Shading became '+plan.fabrics.length+' fabrics');
  const used=plan.details.filter(d=>d.used),kind=k=>used.filter(d=>d.kind===k);
  assert.equal(kind('eye').reduce((n,d)=>n+d.count,0),2,'Expected two eyes, got '+used.map(d=>d.kind+' x'+d.count));
  assert.equal(kind('mouth').length,1,'Expected a mouth, got '+used.map(d=>d.kind));
  for(const d of used)assert.equal(d.pieces.length,1,'A seam crosses the '+d.kind);
  const eye=kind('eye')[0],mouth=kind('mouth')[0],at=(d,size)=>ctx.judgeDetail(plan,d.id,size).use;
  assert.equal(at(eye,60),'embroider');assert.equal(at(eye,400),'applique');
  for(const size of [100,200])assert.equal(at(mouth,size),'embroider');
  // A small patch on one cloth is sewn on top, so no seam runs around a hole.
  const spot=kind('marking');assert.equal(spot.length,1);assert.equal(at(spot[0],200),'applique');
  // A choice made by hand wins at any size, and the sheet follows it.
  const by=use=>ctx.draftSheet(plan,{size:200,gap:6,width:900,height:3000,details:Object.fromEntries(used.map(d=>[d.id,use]))}).source;
  assert.match(by('applique'),/D\d+ eye for/);assert.doesNotMatch(by('embroider'),/D\d+ eye for/);
  assert(by('skip').length<by('embroider').length);
  assert.match(ctx.detailWork(plan,{size:200}).join(' '),/Embroider: .*mouth/);
 },
 covered(){
  // Paint under an attached part is never seen, so it must not become a fabric or a mark.
  const base=mesh(ball([0,0,0],[16,16,16]),[-20,-20,-20],[20,20,20],2.5),cap=mesh(ball([0,-15,0],[8,6,8]),[-10,-24,-10],[10,-6,10],1.5),n=base.v.length;
  const paint=base.f.map(t=>{const [x,y,z]=[0,1,2].map(k=>t.reduce((s,i)=>s+base.v[i][k]/3,0));return {color:y<0&&Math.hypot(x,z)<5.5?CREAM:BLUE}});
  const read=model=>{
   const plan={surfaces:model.surfaces,palette:[],details:[],parts:[],pieces:[],seams:[],trims:[],notes:[],fit:.12},{parts}=ctx.collectParts(model,plan,{},()=>{});
   return {cloth:new Set(parts.flatMap(p=>p.surface.label)).size,marks:plan.details.filter(d=>!d.faint).length};
  };
  const both=read({v:[...base.v,...cap.v],f:[...base.f,...cap.f.map(t=>t.map(k=>k+n))],surfaces:[...paint,...cap.f.map(()=>({color:DARK}))]});
  assert.equal(both.cloth,2,'Expected the ball and the part on it');assert.equal(both.marks,0);
  // Without the part on top the same paint counts.
  const bare=read({...base,surfaces:paint});assert(bare.cloth+bare.marks>1);
 },
 judge(){
  // Widths are in hundredths of the finished size.
  const one=(d,size=200)=>ctx.judgeDetail({details:[{kind:'marking',wide:5,flat:20,edge:16,layers:[],...d}]},0,size).use;
  assert.equal(one({}),'applique');assert.equal(one({},100),'embroider');
  assert.equal(one({wide:.3,flat:2,edge:14}),'skip');assert.equal(one({kind:'mouth',wide:.3,flat:2,edge:14}),'embroider');
  assert.equal(one({cavity:true}),'applique');assert.equal(one({under:true}),'skip');
  assert.equal(one({wide:5,flat:40,edge:90}),'embroider','An intricate outline is stitched');
 },
 detailed(){
  // A model with too many triangles is reduced: same size, same colors, still closed.
  const model=creature({tail:false,step:.95}),small=ctx.reduceModel(model),span=m=>[0,1,2].flatMap(k=>[Math.min(...m.v.map(p=>p[k])),Math.max(...m.v.map(p=>p[k]))]);
  assert(model.f.length>9000,'Only '+model.f.length+' triangles to start with');
  assert(small.f.length<=5000&&small.f.length>4000);assert.equal(small.mirrorAxis,0);
  ctx.meshData(small);const uses=new Map();for(const t of small.f)t.forEach((a,j)=>{const b=t[(j+1)%3],k=Math.min(a,b)+'-'+Math.max(a,b);uses.set(k,(uses.get(k)||0)+1)});
  assert([...uses.values()].every(n=>n===2),'The reduced model has open edges');
  span(model).forEach((x,k)=>assert(Math.abs(x-span(small)[k])<.5,'The size changed'));
  let wrong=0,seen=0;
  small.f.forEach((t,i)=>{
   const [a,b,c]=t.map(k=>small.v[k]),ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),p=[0,1,2].map(k=>(a[k]+b[k]+c[k])/3),rgb=ctx.surfaceColor(small.surfaces,i,[1/3,1/3,1/3]);
   const want=ny<0&&belly(p[0],p[2])?CREAM:ny<0&&eye(p[0],p[2])?DARK:BLUE;seen++;if(Math.hypot(...want.map((x,k)=>x-rgb[k]))>60)wrong++;
  });
  assert(wrong<.02*seen,wrong+' of '+seen+' triangles changed color');
  const plan=ctx.buildPlan(small);promises(plan,small);
  assert.equal(plan.mirror.axis,0);assert.equal(plan.fabrics.length,2);
 },
 parting(){
  // Two blocks that share one edge come apart into two closed solids.
  const s={v:[],f:[]},ids=new Map(),at=p=>{const k=p.join();if(!ids.has(k))ids.set(k,s.v.push(p)-1);return ids.get(k)},uses=()=>{const m=new Map();for(const t of s.f)t.forEach((a,j)=>{const b=t[(j+1)%3],k=Math.min(a,b)+'-'+Math.max(a,b);m.set(k,(m.get(k)||0)+1)});return [...m.values()]};
  const sides=[[[0,0,0],[0,1,0],[1,1,0],[1,0,0]],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]],[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]];
  for(const o of [[0,0,0],[1,1,0]])for(const q of sides){const [a,b,c,d]=q.map(p=>at(p.map((x,k)=>x+o[k])));s.f.push([a,b,c],[a,c,d])}
  assert(uses().some(n=>n===4));ctx.partTouching(s);assert(uses().every(n=>n===2));assert.deepEqual(ctx.facePatches(s,s.f.map(()=>0)).groups.map(g=>g.length),[12,12]);
  // An inner edge between two rim points of a half skin gets a point of its own.
  const half={v:[[0,0,0],[0,0,1],[3,1,.5],[3,-1,.5]],f:[[0,1,2],[1,0,3]]};ctx.trueMiddle(half);
  assert(half.f.length===4&&half.v.length===5&&half.v[4][0]>0);
 },
 cuts(){
  // The lessons name real cut sets, and ranking them never loses or repeats one.
  const names=ctx.CUT_NAMES,sets=ctx.CUT_SETS,lessons=ctx.CUT_LESSONS;
  for(const kind of ['single','center']){
   const all=names.filter(n=>sets[n].kind===kind);
   assert(lessons[kind].length>200);
   for(const [shape,best] of lessons[kind]){assert.equal(shape.length,10);assert(shape.every(Number.isFinite));assert(best.length&&best.every(([k,loss])=>all[k]&&loss>=0))}
   const ranked=ctx.suggestCuts(kind,lessons[kind][0][0]);
   assert.equal(ranked.length,all.length);assert.equal(new Set(ranked).size,all.length);
  }
  // A trunk open at both ends has no pattern until a seam opens it.
  const rim=16,rows=12,tube={v:[],f:[]};
  for(let r=0;r<=rows;r++)for(let k=0;k<rim;k++)tube.v.push([5*Math.cos(2*Math.PI*k/rim),5*Math.sin(2*Math.PI*k/rim),30*r/rows]);
  for(let r=0;r<rows;r++)for(let k=0;k<rim;k++){const a=r*rim+k,b=r*rim+(k+1)%rim;tube.f.push([a,b,b+rim],[a,b+rim,a+rim])}
  const blank=x=>tube.f.map(()=>x),s={...tube,src:blank(0),bc:tube.f.map(()=>[[1,0,0],[0,1,0],[0,0,1]]),tag:blank(-1),label:blank(0),ink:blank(-1),zone:blank(0)},labels=blank(0);
  const context={mirrored:false,standard:true,up:[0,0,1],smallest:1,detail:()=>false,mark:()=>false,spine:()=>[],carry:o=>{for(const n of ['label','ink','zone'])s[n]=o.map(i=>s[n][i])}};
  assert.equal(ctx.assessPanel(s,s.f.map((_,i)=>i),context),null);
  ctx.shapePanels(s,labels,context,.12);ctx.joinPanels(s,labels,context,.12);
  const pieces=[...new Set(labels)];
  assert(pieces.length>=1&&pieces.length<=3,'A plain tube took '+pieces.length+' pieces');
  for(const l of pieces){const r=ctx.assessPanel(s,labels.map((x,i)=>x===l?i:-1).filter(i=>i>=0),context);assert(r&&r.flat.p95<.12,'The tube does not lie flat')}
 }
};
const [only]=process.argv.slice(2);
if(only){
 const t=Date.now();cases[only]();console.log('PASS '+only+' '+((Date.now()-t)/1000).toFixed(1)+' s');
}else Promise.all(Object.keys(cases).map(name=>new Promise(done=>{
 const run=spawn(process.execPath,[__filename,name],{stdio:'inherit'});run.on('exit',code=>{if(code){console.log('FAIL '+name);process.exitCode=1}done()});
})));
