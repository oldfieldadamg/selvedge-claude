// Whole sewing plan: a model goes in; parts, pieces, shared seams, marks and a
// sewing order come out. Lengths are relative (longest axis = 100) until a
// finished size is chosen, so resizing never repeats the analysis.
function colorName(rgb){
 const [r,g,b]=rgb.map(x=>x/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),l=(hi+lo)/2,c=hi-lo,s=c/(1-Math.abs(2*l-1)||1);
 if(l<.14)return 'black';
 if(c<.09||s<.12)return l>.86?'white':l>.6?'light gray':l>.3?'gray':'dark gray';
 const h=60*(hi===r?((g-b)/c+6)%6:hi===g?(b-r)/c+2:(r-g)/c+4);
 const base=h<14||h>=345?(l>.68?'pink':'red'):h<46?(l<.42||(s<.5&&l<.62)?'brown':l>.7&&s<.75?'peach':'orange'):h<68?(l>.75?'pale yellow':l<.35?'olive':'yellow'):h<165?'green':h<195?'teal':h<255?'blue':h<290?'purple':'pink';
 return l<.25&&!base.startsWith('b')?'dark '+base:base;
}
const shadeGap=(a,b)=>Math.hypot(.5*(a[0]-b[0]),a[1]-b[1],a[2]-b[2]);
const areaOf=(s,faces)=>faces.reduce((a,i)=>a+triangleArea(s,i),0);
// Give a surface its cloth colors and detail marks, numbered across the model.
function dressSurface(s,plan,total,shells=[]){
 refineInk(s,plan.surfaces);
 const colors=readColors(s,plan.surfaces,plan.palette);
 if(!plan.palette.length)plan.palette.push({rgb:[226,196,150],lab:labColor([226,196,150]),area:1,id:0});
 paintCovered(s,colors,plan.palette,shells);
 const region=colorRegions(s,colors.map((c,i)=>c||(s.src[i]<0?null:plan.palette[0].rgb)),plan.palette,total),first=plan.details.length;
 for(const d of region.details){
  d.id+=first;
  // Shades of one color count once; marks close to the cloth color are shading.
  const cloth=new Map();region.group.forEach((g,i)=>{if(g===d.id-first)cloth.set(region.fabric[i],(cloth.get(region.fabric[i])||0)+1)});
  const base=plan.palette[Math.max(0,[...cloth].sort((a,b)=>b[1]-a[1])[0]?.[0]??0)].lab,kept=[];
  for(const c of d.colors)if((d.cavity||colorGap(plan.palette[c].lab,base)>(d.solid>2?13:19))&&!kept.some(k=>shadeGap(plan.palette[k].lab,plan.palette[c].lab)<21))kept.push(c);
  d.colors=kept;
  // Specks of a photo texture differ less from the cloth than drawn marks do.
  d.contrast=Math.max(0,...kept.map(c=>colorGap(plan.palette[c].lab,base)));
  d.faint=!d.cavity&&(!kept.length||(d.solid<1&&d.contrast<44)||kept.every(c=>shadeGap(plan.palette[c].lab,base)<14));
 }
 plan.details.push(...region.details);
 s.label=region.fabric.map(x=>x<0?0:x);s.ink=region.group.map(x=>x<0?-1:x+first);
 return region.details;
}
// Some effects, such as a flame, store a gray mask instead of their real color.
function maskTexture(s,plan){
 let area=0,gray=0;const levels=[];
 s.f.forEach((_,i)=>{const m=plan.surfaces?.[s.src[i]],c=m?.image&&surfaceColor(plan.surfaces,s.src[i],middle(s.bc[i])),a=triangleArea(s,i);area+=a;if(c&&Math.max(...c)-Math.min(...c)<9){gray+=a;levels.push(c[0])}});
 return gray>.97*area&&Math.max(...levels)-Math.min(...levels)>120;
}
function plainSurface(s,plan){
 let p=plan.palette.find(q=>q.unknown);
 if(!p)plan.palette.push(p={rgb:[158,158,158],lab:[1e4,0,0],area:0,id:plan.palette.length,unknown:true});
 s.label=s.f.map(()=>p.id);s.ink=s.f.map(()=>-1);return [];
}
function closeHoles(s,mirrored){
 const ids=new Set(openChains(s,mirrored).flatMap(c=>c.ids));
 if(ids.size)closeOpenings(s,mirrored,ids,0);
}
// A thin plate is two matching silhouettes, not a solid to be wrapped.
function plateFaces(s){
 const m=[[0,0,0],[0,0,0],[0,0,0]],normal=s.f.map(t=>{const [a,b,c]=t.map(k=>s.v[k]),n=cross(sub(b,a),sub(c,a)),l=len(n)||1;for(let i=0;i<3;i++)for(let j=0;j<3;j++)m[i][j]+=n[i]*n[j]/l;return n.map(x=>x/l)});
 let d=[.36,.48,.8];for(let i=0;i<60;i++)d=unit3(m.map(r=>dot(r,d)));
 if(d[d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs)))]<0)d=d.map(x=>-x);
 const at=s.v.map(p=>dot(p,d)),thick=Math.max(...at)-Math.min(...at),area=areaOf(s,[...s.f.keys()]);
 if(thick>.12*Math.sqrt(area))return null;
 const faces=facePatches(s,s.f.map(()=>0),i=>dot(normal[i],d)>.5).groups.sort((a,b)=>areaOf(s,b)-areaOf(s,a))[0];
 return faces&&{faces,axis:d,thick};
}
function boundaryEdges(s){const out=[];for(const [k,l] of edgeFaces(s))if(l.length===1)out.push([Math.floor(k/EDGE),k%EDGE]);return out}

function collectParts(model,plan,options,report){
 const mirror=findMirror(model,options.mirror??'auto'),mirrored=mirror.axis>=0,sorted=sortComponents(model,mirror),parts=[],trims=[];
 plan.mirror={axis:mirror.axis,match:mirror.match};
 plan.frame={order:sorted.order,parity:sorted.parity,scale:sorted.scale,center:mirror.center};
 const host=sorted.list[0];if(host.flip)flipSurface(host.s);
 let body=mirrored?halveSurface(host.s):subSurface(host.s,[...host.s.f.keys()]);
 refineSurface(body,PITCH);
 report('Reading fabric colors…');
 const others=c=>sorted.list.filter(o=>o!==c&&o.role!=='buried'&&o.role!=='trim').map(o=>o.s);
 const details=dressSurface(body,plan,areaOf(body,[...body.f.keys()]),others(host));
 closeHoles(body,mirrored);
 report('Finding limbs and neck…');
 const split=splitParts(body,mirrored,details);
 parts.push({role:'body',surface:split.body,mirrored,neck:!!split.neck});
 for(const p of split.parts)parts.push({role:'limb',surface:p,mirrored:p.limb.middle,pair:mirrored&&!p.limb.middle,socket:p.socket});
 for(const c of sorted.list.slice(1)){
  if(c.role==='buried'){plan.hidden=(plan.hidden||0)+1;continue}
  if(c.flip)flipSurface(c.s);
  const xs=c.s.v.map(p=>p[0]),low=Math.min(...xs),high=Math.max(...xs),middle=mirrored&&low<-.1*(high-low)&&high>.1*(high-low)&&Math.abs(low+high)<.25*(high-low);
  if(mirrored&&!middle&&low+high<0)continue;
  if(c.role==='trim'){trims.push({s:c.s,middle});continue}
  let s=c.s;const plate=plateFaces(s),rim=boundaryEdges(s).map(e=>e.map(k=>s.v[k]));
  const across=plate&&middle&&Math.abs(plate.axis[0])>.9,part={role:'shell',mirrored:middle,pair:mirrored&&!middle};
  if(plate){
   s=subSurface(s,plate.faces);
   Object.assign(part,{flat:true,rim,thick:plate.thick,axis:plate.axis,mirrored:across,copies:across?1:2});
  }else if(middle)s=halveSurface(s);
  refineSurface(s,plate?1.6:PITCH);
  const mask=maskTexture(s,plan);
  const marks=mask?plainSurface(s,plan):dressSurface(s,plan,areaOf(s,[...s.f.keys()]),others(c));
  part.mask=mask;
  if(!plate){closeHoles(s,middle);s=closeCavities(s,marks,middle);roundSurface(s,1.4,middle)}
  parts.push({...part,surface:s});
 }
 return {parts,trims};
}
function nameParts(plan,front){
 const count=new Map(),used=n=>{count.set(n,(count.get(n)||0)+1);return count.get(n)>1?n+' '+count.get(n):n};
 const body=plan.parts[0].surface,middle=average(body.v);
 for(const p of plan.parts){
  const c=average(p.surface.v),side=!p.mirrored&&(!p.flat||p.pair);
  if(p.role==='body'){p.name='Body';continue}
  const behind=(c[1]-middle[1])*front<0;
  if(p.mirrored||(p.flat&&!p.pair)){p.name=behind?(count.has('Tail')?used('Tail end'):used('Tail')):used('Front part');continue}
  if(!side){p.name=used('Part');continue}
  const edge=average(boundaryEdges(p.surface).flat().map(k=>p.surface.v[k]).concat(p.surface.limb?[]:p.surface.v));
  p.name=used(p.role!=='limb'?'Add-on':plan.parts[0].neck&&headed(body,body.f.map((_,i)=>i).filter(i=>body.tag[i]===p.socket))?'Ear':edge[2]<middle[2]-.2*(Math.max(...body.v.map(q=>q[2]))-Math.min(...body.v.map(q=>q[2])))?'Leg':'Arm');
 }
}
const headed=(s,faces)=>!!s.zone&&faces.length>0&&areaOf(s,faces.filter(i=>s.zone[i]))>.5*areaOf(s,faces);
function namePiece(part,faces,front){
 const s=part.surface,n=[0,0,0];let area=0;
 for(const i of faces){const [a,b,c]=s.f[i].map(k=>s.v[k]),x=cross(sub(b,a),sub(c,a));area+=len(x);for(let k=0;k<3;k++)n[k]+=x[k]}
 const base=part.role==='body'?(part.neck?(headed(s,faces)?'Head':'Body'):'Body'):part.name;
 if(part.flat)return base+' side';
 const center=part.mirrored&&faces.some(i=>s.f[i].some(k=>s.v[k][0]===0));
 if(center)n[0]=0;
 const m=n.map(x=>Math.abs(x)/area),k=m.indexOf(Math.max(...m));
 if(m[k]<.1)return base+' wrap';
 return base+' '+(k===0?(n[0]>0===true?'side':'inside'):k===1?(n[1]*front>0?'front':'back'):n[2]>0?'top':part.role==='limb'&&/Leg/.test(part.name)?'sole':'underside');
}

// ---- Pieces and seams -----------------------------------------------------
function draftPart(plan,index,front){
 const part=plan.parts[index],s=part.surface,edges=edgeFaces(s),labels=[...new Set(s.panel)],context=part.context,drafts=[];
 if(part.flat){
  // Only the edge beside the plate's original opening stays open.
  part.open=new Set();
  const near=(p,[a,b])=>{const d=sub(b,a),t=Math.max(0,Math.min(1,dot(sub(p,a),d)/(dot(d,d)||1)));return len(sub(p,a.map((x,k)=>x+t*d[k])))};
  const loop=boundaryLoops(s)[0]||[],hit=loop.map((a,i)=>part.rim.some(e=>near(mix(s.v[a],s.v[loop[(i+1)%loop.length]],.5),e)<1.1*part.thick+.2)),n=loop.length;
  // The base is one stretch: from the first to the last hit, over the shorter way round.
  let widest=0,after=-1;const list=hit.map((h,i)=>h?i:-1).filter(i=>i>=0);
  list.forEach((i,q)=>{const gap=(list[(q+1)%list.length]-i+n)%n||n;if(gap>widest){widest=gap;after=list[(q+1)%list.length]}});
  if(list.length)for(let q=0;q<=n-widest;q++){const i=(after+q)%n;part.open.add(edgeId(loop[i],loop[(i+1)%n]))}
 }
 for(const label of labels){
  const faces=[];s.panel.forEach((x,i)=>{if(x===label)faces.push(i)});
  const a=assessPanel(s,faces,context,{rounds:70});
  if(!a){plan.notes.push({level:'warn',text:part.name+' has an area that could not be laid flat. Simplify that part of the model.'});continue}
  a.flat=untangle(a.piece,a.flat,a.fold);
  drafts.push({label,faces,assessed:a,roles:edgeRoles(part,label,a,edges)});
 }
 // Corners found on either side of a seam divide both sides at the same place.
 const sharp=new Set();
 for(const d of drafts){
  const loop=d.assessed.flat.loop,corner=findCorners(part,d.assessed,d.roles);
  if(!corner.some(Boolean))corner[loop.indexOf(Math.min(...loop))]=true;
  corner.forEach((c,i)=>{if(c)sharp.add(d.assessed.piece.from[loop[i]])});
 }
 matchLengths(part,drafts,sharp);
 const group=joinRuns(drafts);
 for(const d of drafts){
  const {assessed,runs}=d,{piece,flat,fold}=assessed,id=plan.pieces.length;
  const direction=part.role==='body'||!s.limb?(part.flat&&part.open.size?sub(average(s.v),average([...part.open].flatMap(k=>[s.v[Math.floor(k/EDGE)],s.v[k%EDGE]]))):[0,0,-1]):sub(s.limb.point,average(boundaryEdges(s).flat().map(k=>s.v[k])));
  let nap=napAngle(piece,flat,direction);if(fold)nap=Math.sin(nap)>0?Math.PI/2:-Math.PI/2;
  const {marks,sockets}=readMarks(part,assessed,plan);
  for(const r of runs){
   if(r.type!=='seam')continue;
   const name=index+':'+group(seamName(r));let seam=plan.seams.find(x=>x.name===name);
   if(!seam)plan.seams.push(seam={name,part:index,sides:[],center:[0,0,0],sum:0});
   let side=seam.sides.find(x=>x.piece===id);if(!side)seam.sides.push(side={piece:id,length:0,solid:0});
   const m=average([...new Set(r.ids)].map(k=>piece.v[k]));
   seam.center=seam.center.map((x,k)=>(x*seam.sum+m[k]*r.solid)/(seam.sum+r.solid));seam.sum+=r.solid;
   side.length+=r.length;side.solid+=r.solid;seam.solid=side.solid;r.seam=seam;
  }
  plan.pieces.push({id,part:index,panel:d.label,faces:d.faces,fabric:s.label[d.faces.find(i=>s.tag[i]<=0)??d.faces[0]],fold:!!fold,runs,nap,marks,sockets,assessed,
   name:namePiece(part,d.faces,front),width:assessed.width,peak:flat.p95,rms:flat.rms,area:areaOf(s,d.faces),
   zone:headed(s,d.faces)?1:0,copies:(fold?1:part.mirrored||part.pair?2:1)*(part.copies||1),both:!fold||part.copies>1});
 }
}
const seamName=r=>Math.min(...r.keys);
// Both sides of every seam are pulled to one shared length before drawing.
function matchLengths(part,drafts,sharp){
 for(const d of drafts){d.scale=new Map();d.own=d.assessed.flat}
 for(let pass=0;pass<6;pass++){
  const sides=new Map();let worst=0;
  for(const d of drafts){
   d.runs=traceRuns(part,d.assessed,d.roles,sharp);
   for(const r of d.runs)if(r.type==='seam'&&r.other!==d.label){const k=seamName(r);if(!sides.has(k))sides.set(k,[]);sides.get(k).push(r.length)}
  }
  for(const l of sides.values())if(l.length===2)worst=Math.max(worst,Math.abs(l[0]-l[1])/Math.max(4,l[0]));
  if(worst<.004||pass===5)break;
  for(const d of drafts){
   const {piece,fold,flat}=d.assessed,index=new Map();
   flat.loop.forEach((k,i)=>index.set(d.roles[i].k,edgeId(k,flat.loop[(i+1)%flat.loop.length])));
   for(const r of d.runs){
    const l=r.type==='seam'&&sides.get(seamName(r));if(!l||l.length<2)continue;
    const pull=Math.max(.85,Math.min(1.18,(l[0]+l[1])/2/r.length));
    for(const k of r.keys){const e=index.get(k);d.scale.set(e,(d.scale.get(e)??1)*pull)}
   }
   // The edge keeps its own shape while it grows or shrinks. Without these ties
   // it would take up the difference in small ripples nobody can sew.
   const L=flat.loop,links=[];
   for(const span of [3,6])for(let i=0;i<L.length;i++){
    const a=L[i],b=L[(i+span)%L.length];let grow=0;
    for(let j=0;j<span;j++)grow+=d.scale.get(edgeId(L[(i+j)%L.length],L[(i+j+1)%L.length]))??1;
    links.push([a,b,Math.hypot(d.own.u[a]-d.own.u[b],d.own.v[a]-d.own.v[b])*grow/span,8]);
   }
   const next=flattenPanel(piece,{rounds:18,stiff:16,fold,start:flat,scale:d.scale,links});
   if(next&&next.flips<=flat.flips+.002)d.assessed.flat=next;
  }
 }
 for(const d of drafts)d.runs=traceRuns(part,d.assessed,d.roles,sharp,true);
}
// Neighbouring runs shared by the same two pieces are one seam with a corner in it.
function joinRuns(drafts){
 const up=new Map(),find=k=>{while(up.has(k)&&up.get(k)!==k)k=up.get(k);return k},pairs=new Map();
 for(const d of drafts){
  const list=d.runs,seen=new Set();
  list.forEach((r,i)=>{
   const w=list[(i+1)%list.length];if(r===w||r.type!=='seam'||w.type!=='seam'||r.other!==w.other)return;
   const k=[seamName(r),seamName(w)].sort((a,b)=>a-b).join('/');if(seen.has(k))return;seen.add(k);
   pairs.set(k,(pairs.get(k)||0)+(r.other===d.label?2:1));
  });
 }
 for(const [k,n] of pairs)if(n>=2){const [a,b]=k.split('/').map(Number).map(find);if(a!==b)up.set(b,a)}
 return find;
}
// Evenly placed match marks, measured from the same end on both sides.
function addNotches(run){
 const fractions=run.length>34?[.3,.62]:run.length>9?[.5]:[],flip=run.from>run.to;
 run.notches=fractions.map(f=>{
  const goal=run.length*(flip?1-f:f);let walked=0;
  for(let i=1;i<run.points.length;i++){
   const a=run.points[i-1],b=run.points[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(walked+l>=goal||i===run.points.length-1){const p=mix(a,b,l?Math.min(1,(goal-walked)/l):0);return {p,out:[(b[1]-a[1])/(l||1),-(b[0]-a[0])/(l||1)]}}
   walked+=l;
  }
 });
}
function gapRange(r){
 const g=r.seam?.gap;
 if(!g||seamName(r)!==g.name)return null;
 return g.central?(r.from===g.at?[0,.62]:[.38,1]):[.2,.8];
}
// Turn a half or whole panel into its full outline: nap down the page, right side up.
function drawPiece(piece){
 const turn=-Math.PI/2-piece.nap,c=Math.cos(turn),s=Math.sin(turn),place=([x,y])=>[x*c-y*s,-(x*s+y*c)],aim=([x,y])=>[x*c-y*s,-(x*s+y*c)];
 const lines=piece.runs.filter(r=>r.type!=='fold').map(r=>({type:r.type,seam:r.seam?.id,points:piece.fold?r.points.map(p=>p[0]<0?[0,p[1]]:p):r.points,length:r.length,leg:r.leg,open:r.open,side:1,gap:gapRange(r),central:r.seam?.gap?.central,notches:r.notches||[]}));
 const flip=p=>[-p[0],p[1]];
 // Smoothing near the fold may stray over it by a hair; the mirrored half must not cross.
 const back=piece.fold?lines.slice().reverse().map(l=>({...l,side:-1,gap:l.gap&&l.central?[1-l.gap[1],1-l.gap[0]]:null,leg:l.leg&&3-l.leg,points:l.points.slice().reverse().map(flip),notches:l.notches.map(n=>({p:flip(n.p),out:flip(n.out)}))})):[];
 const all=[...lines,...back].map(l=>({...l,points:l.points.map(place),notches:l.notches.map(n=>({p:place(n.p),out:aim(n.out)}))}));
 const outline=[];
 for(const l of all)for(const p of l.points.slice(0,-1))outline.push(p);
 const loops=list=>list.map(l=>l.map(place)),sides=piece.fold?[1,-1]:[1];
 return {lines:all,outline,center:piece.fold?[place([0,Math.min(...piece.runs.filter(r=>r.type==='fold').flatMap(r=>r.points.map(p=>p[1])))]),place([0,Math.max(...piece.runs.filter(r=>r.type==='fold').flatMap(r=>r.points.map(p=>p[1])))])]:null,
  marks:piece.marks.map(m=>({detail:m.detail,loops:loops(m.loops),layers:m.layers.map(l=>({color:l.color,loops:loops(l.loops)}))})),
  sockets:piece.sockets.map(k=>({part:k.part,loops:loops(k.loops)})),
  spots:(piece.spots||[]).flatMap(k=>sides.map(q=>({...k,p:place([q*k.p[0],k.p[1]])})))};
}

// ---- Small trims and add-on placement -------------------------------------
function nearestSpot(plan,points,skip){
 let best=null,gap=Infinity;
 plan.pieces.forEach(q=>{
  if(q.part===skip)return;
  const {piece,flat}=q.assessed;
  piece.v.forEach((p,i)=>{for(const r of points){const d=(p[0]-r[0])**2+(p[1]-r[1])**2+(p[2]-r[2])**2;if(d<gap){gap=d;best={piece:q,p:[flat.u[i],flat.v[i]],gap}}}});
 });
 return best;
}
function convexLoop(points){
 const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),turn=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=list=>{const h=[];for(const q of list){while(h.length>1&&turn(h[h.length-2],h[h.length-1],q)<=0)h.pop();h.push(q)}return h.slice(0,-1)};
 return [...half(p),...half(p.reverse())];
}
function placeTrims(plan,trims){
 const groups=[];
 for(const {s,middle} of trims){
  const sum=[0,0,0];let area=0;
  s.f.forEach((_,i)=>{const rgb=surfaceColor(plan.surfaces,s.src[i],[1/3,1/3,1/3])||[230,230,230],a=triangleArea(s,i);area+=a;for(let k=0;k<3;k++)sum[k]+=a*rgb[k]});
  const rgb=sum.map(x=>x/area),spot=nearestSpot(plan,s.v);if(!spot)continue;
  // Broadest view of the trim, as a felt template.
  const {axis,center}=principalAxis(s.v),side=unit3(cross(axis,Math.abs(axis[2])<.8?[0,0,1]:[1,0,0])),up=cross(axis,side);let shape=null;
  for(let q=0;q<6;q++){const t=Math.PI*q/6,b=side.map((x,k)=>x*Math.cos(t)+up[k]*Math.sin(t)),h=convexLoop(s.v.map(p=>[dot(sub(p,center),b),dot(sub(p,center),axis)]));if(!shape||loopArea(h)>loopArea(shape))shape=h}
  let g=groups.find(g=>g.part===spot.piece.part&&colorGap(labColor(g.rgb),labColor(rgb))<12&&area<1.7*g.area&&g.area<1.7*area);
  if(!g)groups.push(g={part:spot.piece.part,rgb,area,shape,count:0,pieces:new Set()});
  g.count+=middle?1:plan.mirror.axis<0?1:2;g.pieces.add(spot.piece.id);
  (spot.piece.spots||=[]).push({p:spot.p,trim:groups.indexOf(g)});
  (plan.trimMeshes||=[]).push({s,middle,group:groups.indexOf(g),part:g.part});
 }
 plan.trims=groups.map((g,i)=>({id:i,color:hexColor(g.rgb),word:colorName(g.rgb),count:g.count,shape:g.shape,part:g.part,pieces:[...g.pieces]}));
}
function placeShells(plan){
 plan.parts.forEach((part,i)=>{
  if(part.role!=='shell')return;
  const open=part.open?.size?[...part.open].flatMap(k=>[part.surface.v[Math.floor(k/EDGE)],part.surface.v[k%EDGE]]):part.surface.v;
  const spot=nearestSpot(plan,part.open?.size?[average(open)]:open,i);
  if(spot){(spot.piece.spots||=[]).push({p:spot.p,attach:i});part.host=spot.piece.part;part.hostPiece=spot.piece.id}
 });
}

// ---- Order of work --------------------------------------------------------
function orderWork(plan,front){
 const letter=i=>plan.pieces[i].letter,steps=[];let number=0;
 const groupsOf=index=>{
  const map=new Map();
  for(const seam of plan.seams){
   if(seam.part!==index||seam.solid<1.2)continue;
   const [a,b]=[seam.sides[0].piece,(seam.sides[1]||seam.sides[0]).piece].sort((x,y)=>x-y),k=a+'/'+b;
   if(!map.has(k))map.set(k,{a,b,seams:[],length:0,cross:plan.pieces[a].zone!==plan.pieces[b].zone});
   const g=map.get(k);g.seams.push(seam);g.length+=seam.solid;
  }
  return [...map.values()];
 };
 const listing=seams=>{const ids=seams.map(s=>s.id);return (ids.length>1?'seams ':'seam ')+ids.join(', ')};
 const describe=g=>{
  const p=plan.pieces[g.a];
  if(g.a!==g.b)return 'Sew '+letter(g.a)+' to '+letter(g.b)+' along '+listing(g.seams)+'.';
  return p.fold&&!plan.parts[p.part].flat?'Close '+listing(g.seams)+' on the center line of '+letter(g.a)+'.':'Sew the two '+letter(g.a)+' pieces together, right sides facing, along '+listing(g.seams)+'.';
 };
 const darts=index=>plan.pieces.filter(p=>p.part===index&&p.runs.some(r=>r.type==='dart')).map(p=>p.letter);
 steps.push({title:'Cut and mark',text:'Trace every piece on the wrong side of its fabric with the nap arrow running the same way. Copy the notches, seam numbers and placement outlines.'});
 if(plan.details.some(d=>d.used)||plan.trims.length)steps.push({title:'Add the details while pieces are flat',text:'Embroider or appliqué the marked details before any seam is sewn.',details:true});
 const order=plan.parts.map((_,i)=>i).filter(i=>i),build=index=>{
  const part=plan.parts[index],groups=groupsOf(index),d=darts(index),lines=[];
  if(d.length)lines.push('Close the darts in '+d.join(', ')+'.');
  // Colors within one half are joined first, then the halves.
  groups.sort((a,b)=>(a.a===a.b)-(b.a===b.b)||a.cross-b.cross||a.length-b.length);
  if(part.role==='body'){
   // Stuffing goes in where the closing stitches show least: the back.
   let best=null;const ys=part.surface.v.map(p=>p[1]),low=Math.min(...ys),deep=(Math.max(...ys)-low)/2;
   for(const g of groups)for(const seam of g.seams){
    const run=plan.pieces[seam.sides[0].piece].runs.filter(r=>r.seam===seam).sort((a,b)=>b.length-a.length)[0],ends=[run.from,run.to].map(k=>part.surface.v[k][0]===0);
    // A seam crossing the center line opens on both sides of it.
    const central=part.mirrored&&ends[0]!==ends[1]&&seam.sides.every(x=>plan.pieces[x.piece].fold),length=run.length*(central?2:1),back=-(seam.center[1]-low-deep)*front/deep;
    const score=Math.min(length,36)*(1+Math.max(-.8,Math.min(1,1.3*back)));
    if(length>12&&(!best||score>best.score))best={score,seam,g,name:seamName(run),central,at:central?(ends[0]?run.from:run.to):null};
   }
   if(best){best.seam.gap=best;part.gap=best.seam}
   groups.sort((a,b)=>(a===best?.g)-(b===best?.g)||a.cross-b.cross||b.length-a.length);
  }
  for(const g of groups)g.seams.sort((x,y)=>y.solid-x.solid).forEach(seam=>{seam.id=++number});
  for(const g of groups)lines.push(describe(g));
  return lines;
 };
 for(const i of order){
  const part=plan.parts[i],lines=build(i),many=part.pair?' (make 2, mirrored)':'';
  const closed=part.role==='shell'&&!part.flat;
  lines.push(closed?'Leave a gap in the last seam, turn, stuff lightly and close it.':'Leave the base open. Turn right side out'+(part.flat?' and stuff lightly.':' and stuff.'));
  steps.push({title:part.name+many,part:i,lines});
 }
 const lines=build(0);
 if(plan.parts[0].gap)lines.push('Leave the marked gap in seam '+plan.parts[0].gap.id+' open for turning and stuffing.');
 lines.push('Turn right side out, stuff firmly and ladder stitch the gap closed.');
 steps.push({title:plan.parts[0].neck?'Head and body':'Body',part:0,lines});
 const attach=plan.parts.filter(p=>p.role!=='body');
 if(attach.length)steps.push({title:'Attach',lines:attach.map(p=>p.role==='limb'?'Fold in the open edge of '+(p.pair?'each ':'the ')+p.name.toLowerCase()+' and ladder stitch it over its outline on the body.':'Ladder stitch the '+p.name.toLowerCase()+' to '+(p.hostPiece!=null?'piece '+letter(p.hostPiece)+' at its cross mark.':'the body.'))});
 plan.steps=steps;
}
// Both sides of the model, for the picture.
function displayMesh(plan){
 const out={v:[],f:[],piece:[],side:[],part:[],src:[],bc:[],fabric:[],detail:[],strain:[],trim:[],centers:[],folds:[],darts:[]};
 plan.parts.forEach((part,index)=>{
  const s=part.surface,piece=new Int32Array(s.f.length).fill(-1),strain=new Float32Array(s.f.length);
  for(const q of plan.pieces)if(q.part===index)q.faces.forEach((i,n)=>{piece[i]=q.id;strain[i]=q.assessed.flat.strain[n]});
  const c=average(s.v),folds=[],darts=[...(s.slits||[])].map(k=>[Math.floor(k/EDGE),k%EDGE]);
  for(const q of plan.pieces)if(q.part===index)for(const r of q.runs)if(r.type==='fold')r.keys.forEach(k=>folds.push([Math.floor(k/EDGE),k%EDGE]));
  for(const m of part.mirrored||part.pair?[1,-1]:[1]){
   const base=out.v.length,group=out.centers.length;
   out.centers.push({part:index,center:part.pair?[m*c[0],c[1],c[2]]:[part.mirrored?0:c[0],c[1],c[2]]});
   for(const p of s.v)out.v.push([m*p[0],p[1],p[2]]);
   for(const e of folds)out.folds.push(e.map(k=>k+base));
   for(const e of darts)out.darts.push(e.map(k=>k+base));
   s.f.forEach((t,i)=>{
    const order=m>0?[0,1,2]:[0,2,1];
    out.f.push(order.map(k=>t[k]+base));out.bc.push(order.map(k=>s.bc[i][k]));
    out.piece.push(piece[i]);out.side.push(m);out.part.push(group);out.src.push(s.src[i]);out.fabric.push(s.label[i]);out.detail.push(s.ink[i]);out.strain.push(strain[i]);out.trim.push(-1);
   });
  }
 });
 // Claws, teeth and other small solids ride along with the part that holds them.
 for(const {s,middle,group,part} of plan.trimMeshes||[])for(const m of middle||plan.mirror.axis<0?[1]:[1,-1]){
  const base=out.v.length,side=out.centers.findIndex((c,i)=>c.part===part&&(!plan.parts[part].pair||(m>0?i:i-1)===out.centers.findIndex(c=>c.part===part)));
  for(const p of s.v)out.v.push([m*p[0],p[1],p[2]]);
  s.f.forEach((t,i)=>{
   const order=m>0?[0,1,2]:[0,2,1];
   out.f.push(order.map(k=>t[k]+base));out.bc.push(order.map(k=>s.bc[i][k]));
   out.piece.push(-1);out.side.push(m);out.part.push(side);out.src.push(s.src[i]);out.fabric.push(-1);out.detail.push(-1);out.strain.push(0);out.trim.push(group);
  });
 }
 return out;
}
let plannedPieces=0;
function buildPlan(model,options={},report=()=>{}){
 const plan={surfaces:model.surfaces,palette:[],details:[],parts:[],pieces:[],seams:[],trims:[],notes:[],fit:options.tolerance??.12};
 const {parts,trims}=collectParts(model,plan,options,report);
 plan.parts=parts;
 // The face marks show which way the figure looks; glTF figures look along -y here.
 const body=parts[0].surface,faceMarks=plan.details.filter(d=>!d.line);let lean=0;
 for(const d of faceMarks.slice(0,40))lean+=d.area*(d.center[1]-average(body.v)[1])*(parts[0].neck?1:.5);
 const front=lean>0&&!model.rigged&&!model.up?1:-1;
 plan.front=front;
 nameParts(plan,front);
 parts.forEach((part,i)=>{
  report('Shaping panels: '+part.name.toLowerCase()+' ('+(i+1)+' of '+parts.length+')…');
  part.context=panelPart(part.surface,part.role==='shell'?false:part.mirrored,part.role==='shell'?Math.max(.2,plan.fit):plan.fit,id=>!plan.details[id].line&&!plan.details[id].faint,id=>!plan.details[id].faint);
 });
 report('Drawing pieces and matching seams…');
 parts.forEach((_,i)=>draftPart(plan,i,front));
 if(!plan.pieces.length)throw Error('No sewable panels were found in this model.');
 // Letters follow the body first, then the limbs, largest first.
 plan.pieces.sort((a,b)=>a.part-b.part||b.area-a.area);
 const moved=new Map(plan.pieces.map((p,i)=>[p.id,i]));
 const names=new Map();
 plan.pieces.forEach((p,i)=>{p.id=i;p.letter=letters(i);names.set(p.name,(names.get(p.name)||0)+1)});
 const seen=new Map();
 for(const p of plan.pieces)if(names.get(p.name)>1){seen.set(p.name,(seen.get(p.name)||0)+1);p.name+=' '+seen.get(p.name)}
 for(const s of plan.seams)for(const x of s.sides)x.piece=moved.get(x.piece);
 for(const p of plan.pieces)for(const k of p.sockets)k.part=parts.findIndex(q=>q.socket===k.tag);
 placeTrims(plan,trims);placeShells(plan);
 for(const p of plan.pieces)for(const m of p.marks){
  const d=plan.details[m.detail],spans=p.fold&&p.assessed.piece.f.some((t,i)=>parts[p.part].surface.ink[p.faces[i]]===m.detail&&t.some(k=>p.assessed.piece.v[k][0]===0));
  d.used=true;(d.pieces||=[]).push(p.id);d.count=Math.max(d.count||0,spans?1:p.fold?2:p.copies);
 }
 measureDetails(plan);nameDetails(plan);
 orderWork(plan,front);
 for(const p of plan.pieces)for(const r of p.runs)if(r.type==='seam')addNotches(r);
 for(const p of plan.pieces){p.shape=drawPiece(p);p.shape.clear=clearCircle(p.shape.outline);p.shape.label=clearCircle(p.shape.outline,p.shape.marks.flatMap(m=>m.loops));if(p.shape.label.r<.55*p.shape.clear.r)p.shape.label=p.shape.clear;p.key='p'+(++plannedPieces)}
 return publishPlan(plan);
}
// Plain data only, so a worker can hand it to the page.
function publishPlan(plan){
 const fabrics=new Map();
 for(const p of plan.pieces){if(!fabrics.has(p.fabric))fabrics.set(p.fabric,{color:p.fabric,area:0});fabrics.get(p.fabric).area+=p.area*p.copies*(p.fold?2:1)}
 const fabricList=[...fabrics.values()].sort((a,b)=>b.area-a.area).map((f,i)=>{const c=plan.palette[f.color];return {id:i,color:f.color,hex:hexColor(c.rgb),word:c.unknown?'color not in file':colorName(c.rgb),unknown:!!c.unknown,area:f.area}});
 const fabricOf=c=>fabricList.findIndex(f=>f.color===c);
 for(const part of plan.parts)if(part.mask)plan.notes.push({level:'check',text:part.name+': the file holds only a gray mask here, not the real color. Choose its fabric color.'});
 if(plan.mirror.axis<0)plan.notes.push({level:'info',text:'The model is not symmetric, so left and right pieces are drafted separately.'});
 if(plan.hidden)plan.notes.push({level:'info',text:plan.hidden+' hidden inner '+(plan.hidden>1?'meshes were':'mesh was')+' left out.'});
 return {
  fit:plan.fit,mirror:plan.mirror,frame:plan.frame,front:plan.front,notes:plan.notes,steps:plan.steps,trims:plan.trims,fabrics:fabricList,
  palette:plan.palette.map(p=>({hex:hexColor(p.rgb),word:colorName(p.rgb)})),
  parts:plan.parts.map(p=>({name:p.name,role:p.role,pair:!!p.pair,flat:!!p.flat,mirrored:!!p.mirrored})),
  details:plan.details.map(d=>({id:d.id,used:!!d.used,line:d.line,cavity:d.cavity,kind:d.kind||'marking',under:!!d.under,wide:d.wide||0,flat:d.flat||0,edge:d.edge||0,layers:d.layers||[],colors:d.colors,area:d.area,count:d.count||0,pieces:[...new Set(d.pieces||[])]})),
  seams:plan.seams.filter(s=>s.id).map(s=>({id:s.id,part:s.part,sides:s.sides,solid:s.solid,gap:!!s.gap})).sort((a,b)=>a.id-b.id),
  pieces:plan.pieces.map(p=>({id:p.id,letter:p.letter,name:p.name,part:p.part,fabric:fabricOf(p.fabric),copies:p.copies,fold:p.fold,both:p.both,key:p.key,width:Number.isFinite(p.width)?p.width:null,peak:p.peak,rms:p.rms,area:p.area*(p.fold?2:1),shape:p.shape})),
  mesh:displayMesh(plan)
 };
}
