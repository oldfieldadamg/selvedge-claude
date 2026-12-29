// Full-scale pattern sheets in millimetres, one section per fabric.
const num=x=>+x.toFixed(2),pathOf=(loops)=>loops.map(l=>'M'+l.map(p=>num(p[0])+' '+num(p[1])).join('L')+'Z').join('');
const escapeText=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const textAt=(x,y,size,t,more='')=>'<text x="'+num(x)+'" y="'+num(y)+'" font-size="'+num(size)+'" text-anchor="middle" '+more+'>'+escapeText(t)+'</text>';
const lineAt=(a,b,style)=>'<path d="M'+num(a[0])+' '+num(a[1])+'L'+num(b[0])+' '+num(b[1])+'" '+style+'/>';
function mapShape(shape,f){
 const list=l=>l.map(f),aim=v=>{const o=f([0,0]),p=f(v);const d=[p[0]-o[0],p[1]-o[1]],l=Math.hypot(...d)||1;return [d[0]/l,d[1]/l]};
 return {...shape,outline:list(shape.outline),center:shape.center&&list(shape.center),label:shape.label&&{r:shape.label.r*Math.hypot(...sub(f([1,0]),f([0,0]))),at:f([shape.label.x,shape.label.y])},
  lines:shape.lines.map(l=>({...l,points:list(l.points),length:l.length*Math.hypot(...sub(f([1,0]),f([0,0]))),notches:l.notches.map(n=>({p:f(n.p),out:aim(n.out)}))})),
  marks:shape.marks.map(m=>({...m,loops:m.loops.map(list),layers:m.layers.map(l=>({...l,loops:l.loops.map(list)}))})),
  sockets:shape.sockets.map(s=>({...s,loops:s.loops.map(list)})),spots:shape.spots.map(s=>({...s,p:f(s.p)}))};
}
function pointAlong(points,fraction){
 let left=lengthOf(points)*fraction;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(left<=l||i===points.length-1)return {p:mix(a,b,l?Math.min(1,left/l):0),dir:[(b[0]-a[0])/(l||1),(b[1]-a[1])/(l||1)],i};
  left-=l;
 }
}
const cutCache=new Map();
function cutLine(piece,scale,gap){
 const k=[piece.key,scale,gap].join();
 if(!cutCache.has(k)){if(cutCache.size>300)cutCache.clear();cutCache.set(k,allowanceLine(piece.shape.outline.map(p=>p.map(x=>x*scale)),gap))}
 return cutCache.get(k);
}
const fabricHex=(plan,settings,i)=>settings.colors?.[i]??plan.fabrics[i].hex;
// Everything drawn on one pattern piece, relative to its own corner.
// Shapes are laid flat as seen from outside. Fabric is marked on its wrong side,
// so the drawing shows them from inside; felt templates keep the outside view.
function drawTemplate(plan,piece,settings,mirrored){
 const scale=settings.size/100,flip=mirrored?1:-1,shape=mapShape(piece.shape,([x,y])=>[flip*x*scale,y*scale]),cut=cutLine(piece,scale,settings.gap).map(([x,y])=>[flip*x,y]);
 const xs=cut.map(p=>p[0]),ys=cut.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,h=Math.max(...ys)-y0,out=[],gap=settings.gap,tick=Math.max(gap,2.5);
 out.push('<path class="cut" d="'+pathOf([cut])+'" fill="'+fabricHex(plan,settings,piece.fabric)+'" fill-opacity=".16" stroke="#173f35" stroke-width=".5"/>');
 for(const s of shape.sockets){
  const c=average(s.loops.flat());
  out.push('<path d="'+pathOf(s.loops)+'" fill="none" stroke="#00796b" stroke-width=".4" stroke-dasharray=".8 1.4"/>');
  // A folded piece has the same outline on both halves.
  for(const l of s.loops){const m=average(l),r=Math.sqrt(Math.abs(loopArea(l))/Math.PI),size=Math.min(3.4,r*.55),top=Math.min(...l.map(p=>p[1]));if(r>2)out.push(textAt(m[0],r>9?top+size*2.2:m[1]+1,size,plan.parts[s.part]?partName(plan,settings,s.part):'','fill="#00796b"'))}
 }
 for(const m of shape.marks){
  const use=detailUse(plan,settings,m.detail);if(use==='skip')continue;
  const dash=use==='embroider'?' stroke-dasharray=".9 .7"':'',ink=plan.palette[plan.details[m.detail].colors[0]]?.hex||'#5b4a3a';
  out.push('<path d="'+pathOf(m.loops)+'" fill="'+ink+'" fill-opacity="'+(m.layers.length?.12:.55)+'" fill-rule="evenodd" stroke="#7a3d1d" stroke-width=".3"'+dash+'/>');
  for(const l of m.layers)out.push('<path d="'+pathOf(l.loops)+'" fill="'+plan.palette[l.color].hex+'" fill-opacity=".5" fill-rule="evenodd" stroke="#7a3d1d" stroke-width=".15"'+(use==='embroider'||layerUse(plan,settings,m.detail,l.color)==='embroider'?' stroke-dasharray=".9 .7"':'')+'/>');
  // The number used in the list of details, just above the drawing.
  if(settings.numbers!==false){const top=m.loops.flat().reduce((a,p)=>p[1]<a[1]?p:a);out.push(textAt(top[0],top[1]-1,2.6,detailTag(plan,m.detail),'fill="#7a3d1d"'))}
 }
 out.push('<path d="'+pathOf([shape.outline])+'" fill="none" stroke="#173f35" stroke-width=".3" stroke-dasharray="1.8 1.1"/>');
 if(shape.center){
  // The fold line stops around the label.
  const [a,b]=shape.center[0][1]<shape.center[1][1]?shape.center:[shape.center[1],shape.center[0]],{r,at}=shape.label,over=r>=10.5&&Math.abs(at[0]-a[0])<r,style='stroke="#173f35" stroke-width=".2" stroke-dasharray="5 1 1 1" fill="none"',y=over?[Math.max(a[1],at[1]-Math.min(12,r*.62)),Math.min(b[1],at[1]+Math.min(24,r*1.05))]:[];
  if(!over)out.push(lineAt(a,b,style));
  else{if(y[0]>a[1])out.push(lineAt(a,[a[0],y[0]],style));if(y[1]<b[1])out.push(lineAt([b[0],y[1]],b,style))}
 }
 const around=Math.sign(loopArea(shape.outline))||1;
 shape.lines.forEach((l,q)=>{
  const inward=d=>[-d[1]*around,d[0]*around];
  for(const n of l.notches)out.push(lineAt(n.p,[n.p[0]+n.out[0]*tick,n.p[1]+n.out[1]*tick],'stroke="#173f35" stroke-width=".45" fill="none"'));
  if(l.seam&&l.length>4.5){
   const m=pointAlong(l.points,l.notches.length===1?.36:.5),d=inward(m.dir),size=Math.min(4,Math.max(2.2,l.length*.16));
   out.push(textAt(m.p[0]+d[0]*size*.95,m.p[1]+d[1]*size*.95+size*.35,size,l.seam,'font-weight="700" fill="#a34020"'));
  }
  // One side of the body is enough; each of a pair of parts needs its own opening.
  if(l.gap&&(!mirrored||plan.parts[piece.part].pair||plan.seams.find(x=>x.id===l.seam)?.sides.length<2)){
   const [from,to]=openSpan(l,1),a=pointAlong(l.points,from),b=pointAlong(l.points,to),part=[a.p,...l.points.slice(a.i,b.i),b.p];
   out.push('<path d="M'+part.map(p=>num(p[0])+' '+num(p[1])).join('L')+'" fill="none" stroke="#d49a00" stroke-width="1.1" stroke-opacity=".75"/>');
  }
  // Clip into inner corners so the seam can turn.
  const next=shape.lines[(q+1)%shape.lines.length],p=l.points[l.points.length-1],a=pointAlong(l.points,1-Math.min(.4,2/l.length)).p,b=pointAlong(next.points,Math.min(.4,2/next.length)).p,joined=Math.hypot(p[0]-next.points[0][0],p[1]-next.points[0][1])<.01;
  if(joined&&gap>1.5&&l.type!=='dart'&&next.type!=='dart'&&turnAt(a,p,b)*around<-32){
   const m=mix(a,b,.5),d=[m[0]-p[0],m[1]-p[1]],s=Math.hypot(...d)||1;
   out.push(lineAt([p[0]+d[0]/s*.6,p[1]+d[1]/s*.6],[p[0]+d[0]/s*gap*.8,p[1]+d[1]/s*gap*.8],'stroke="#c0392b" stroke-width=".4" fill="none"'));
  }
 });
 for(const s of shape.spots){
  const [x,y]=s.p,r=Math.max(1,Math.min(2.2,scale*1.2)),name=s.attach!=null?partName(plan,settings,s.attach):plan.trims[s.trim].word+' trim';
  out.push('<path d="M'+num(x-r)+' '+num(y)+'h'+num(2*r)+'M'+num(x)+' '+num(y-r)+'v'+num(2*r)+'" stroke="#00796b" stroke-width=".4" fill="none"/>');
  if(s.attach!=null)out.push(textAt(x,y-r-.8,2.6,name,'fill="#00796b"'));
 }
 const halo='paint-order="stroke" stroke="#fff" stroke-width=".9" stroke-opacity=".85" fill="#173f35"',{r,at}=shape.label,copies=cutTimes(plan,piece.like!=null?plan.pieces[piece.like]:piece),both=settings.pairs===false&&copies>1,shared=copies>piece.copies,role=settings.each?'Cut '+settings.each+' like this':shared&&settings.pairs!==false?'Cut 1 of '+copies:'Cut '+(both||settings.pairs===false?copies:1)+(both?', half of them mirrored':'')+(copies>1&&!both?(mirrored?' (right)':' (left)'):''),color=clothWord(plan,settings,piece.fabric)||'fabric '+(piece.fabric+1);
 let caption='';
 if(r>=10.5){
  // Long names take two lines, so they stay clear of the seam numbers.
  const title=pieceName(plan,settings,piece),big=Math.min(10,r*.5);let f=Math.min(4,r*.22),lines=[title];
  if(title.length*f*.5>1.3*r&&title.includes(' ')){
   const cut=[...title.matchAll(/ /g)].map(m=>m.index).sort((p,q)=>Math.abs(p-title.length/2)-Math.abs(q-title.length/2))[0];
   lines=[title.slice(0,cut),title.slice(cut+1)];f=Math.min(f,2.6*r/Math.max(...lines.map(l=>l.length)));
  }
  const last=at[1]+f*(.75+1.1*(lines.length-1));
  out.push(textAt(at[0],at[1]-f*.6,big,piece.letter,'font-weight="700" '+halo),...lines.map((l,i)=>textAt(at[0],at[1]+f*(.75+1.1*i),f,l,halo)),textAt(at[0],last+f*1.1,f*.82,role+(r>16?' · '+color:''),halo));
  const t=Math.min(12,r*.42);
  out.push('<path d="M'+num(at[0])+' '+num(last+f*1.55)+'v'+num(t)+'m-1.3 -2.2l1.3 2.2l1.3 -2.2" stroke="#173f35" stroke-width=".35" fill="none"/>');
 }else{
  out.push(textAt(at[0],at[1]+Math.min(4,r*.9)*.35,Math.max(1.6,Math.min(4,r*.9)),piece.letter,'font-weight="700" fill="#173f35"'));
  caption=piece.letter+' '+pieceName(plan,settings,piece)+' · '+role.toLowerCase();
 }
 const need=caption?Math.max(w,caption.length*1.25):w;
 return {w:need,h:h+(caption?4:0),piece:piece.id,edge:cut.map(([x,y])=>[x-x0+(need-w)/2,y-y0]),body:(x,y)=>'<g data-piece="'+piece.id+'" transform="translate('+num(x-x0+(need-w)/2)+' '+num(y-y0)+')">'+out.join('')+(caption?textAt(x0+w/2,y0+h+3.3,2.4,caption,'fill="#173f35"'):'')+'</g>'};
}
// Decorations cut without allowance, traced from the texture.
function drawDecorations(plan,settings){
 const scale=settings.size/100,items=[];
 const add=(loops,layers,label,count,ink)=>{
  const all=loops.flat(),x0=Math.min(...all.map(p=>p[0])),y0=Math.min(...all.map(p=>p[1])),w=Math.max(...all.map(p=>p[0]))-x0,h=Math.max(...all.map(p=>p[1]))-y0;
  if(w<1.2&&h<1.2)return;
  for(let i=0;i<count;i++){
   const flip=i%2?-1:1,map=l=>l.map(([x,y])=>[flip*(x-x0-w/2)+w/2,y-y0]),need=Math.max(w,label.length*1.2);
   items.push({w:need,h:h+4,body:(x,y)=>'<g transform="translate('+num(x+(need-w)/2)+' '+num(y)+')"><path d="'+pathOf(loops.map(map))+'" fill="'+ink+'" fill-opacity="'+(layers.length?.18:.55)+'" fill-rule="evenodd" stroke="#173f35" stroke-width=".4"/>'+layers.map(l=>'<path d="'+pathOf(l.loops.map(map))+'" fill="'+plan.palette[l.color].hex+'" fill-opacity=".45" fill-rule="evenodd" stroke="#173f35" stroke-width=".2"'+(l.stitched?' stroke-dasharray=".9 .7"':'')+'/>').join('')+textAt(w/2,h+3,2.2,label,'fill="#173f35"')+'</g>'});
  }
 };
 for(const d of plan.details){
  if(!d.used||detailUse(plan,settings,d.id)!=='applique')continue;
  let best=null;
  for(const id of d.pieces)for(const m of plan.pieces[id].shape.marks)if(m.detail===d.id){const area=m.loops.reduce((a,l)=>a+Math.abs(loopArea(l)),0);if(!best||area>best.area)best={area,m,piece:plan.pieces[id]}}
  if(!best)continue;
  const pair=best.piece.fold&&d.count>1,cx=best.piece.shape.center?.[0][0]??0,mine=l=>!pair||average(l)[0]>cx,mm=l=>l.map(p=>p.map(x=>x*scale));
  const loops=best.m.loops.filter(mine).map(mm);if(!loops.length)continue;
  add(loops,best.m.layers.map(l=>({color:l.color,stitched:layerUse(plan,settings,d.id,l.color)==='embroider',loops:l.loops.filter(mine).map(mm)})),detailTag(plan,d.id)+' '+(d.kind||'marking')+' for '+best.piece.letter,settings.pairs===false?1:d.count,plan.palette[d.colors[0]]?.hex||'#8a7a6a');
 }
 if(settings.trims!=='skip')for(const t of plan.trims)add([t.shape.map(p=>p.map(x=>x*scale))],[],t.word+' trim',settings.pairs===false?1:t.count,t.color);
 return items;
}
// Name of the cloth as chosen on the page, or empty while it is unknown.
function clothWord(plan,settings,i){
 const f=plan.fabrics[i],hex=settings.colors?.[i];
 return hex&&hex!==f.hex?colorName(hex.match(/[\da-f]{2}/gi).map(x=>parseInt(x,16))):f.unknown?'':f.word;
}
function shelve(items,width,margin,space){
 const order=items.map((it,i)=>({...it,i})).sort((a,b)=>b.h-a.h),placed=[];let x=margin,y=0,row=0;
 for(const it of order){
  if(x>margin&&x+it.w>width-margin){x=margin;y+=row+space;row=0}
  placed.push({it,x,y});x+=it.w+space;row=Math.max(row,it.h);
 }
 return {placed,reach:Math.max(0,...placed.map(p=>p.x+p.it.w))+margin,used:order.length?y+row:0,wide:Math.max(0,...items.map(i=>i.w))+2*margin};
}
function draftSheet(plan,settings){
 const {width,height}=settings,margin=7,space=5,body=[],sections=[];let y=0;
 const section=(title,items,limit)=>{
  if(!items.length)return;
  const pack=shelve(items,width,margin,space),head=y===0?36:13;
  body.push('<text x="'+margin+'" y="'+num(y+7.5)+'" font-size="5" font-weight="700" fill="#173f35">'+escapeText(title)+'</text>');
  if(y===0){
   body.push('<path d="M'+margin+' 10h25v25h-25z" fill="none" stroke="#173f35" stroke-width=".4"/>'+textAt(margin+12.5,24,3.6,'25 mm','fill="#173f35"'));
   body.push('<text x="'+(margin+29)+'" y="15" font-size="3.4" fill="#173f35">'+['Print at 100%. The square must measure 25 mm. Use on the wrong side of the fabric.','Solid line: cut. Dashed line: stitch. Nap runs down the page.','Red numbers: matching seams. Green dots: attachments. Gold: leave open.'].map((t,i)=>'<tspan x="'+(margin+29)+'" dy="'+(i?5:0)+'">'+escapeText(t)+'</tspan>').join('')+'</text>');
  }
  for(const p of pack.placed)body.push(p.it.body(p.x,y+head+p.y));
  const used=Math.ceil(head+pack.used+margin);
  sections.push({title,used,wide:Math.ceil(pack.wide),reach:Math.ceil(pack.reach),fits:used<=height&&pack.wide<=width,limit});
  y+=used;
  body.push('<path d="M0 '+num(y)+'H'+width+'" stroke="#b9c6bd" stroke-width=".3" stroke-dasharray="4 3"/>');
 };
 let count=0;
 plan.fabrics.forEach((f,i)=>{
  if(settings.fabric!=null&&settings.fabric!=='all'&&+settings.fabric!==i)return;
  const items=[];
  for(const p of paperPieces(plan)){
   if(p.fabric!==i)continue;
   const times=cutTimes(plan,p);
   if(settings.pairs===false)items.push(drawTemplate(plan,p,settings,false));
   else for(let c=0;c<times;c++)items.push(drawTemplate(plan,p,settings,c%2===1));
   count+=times;
  }
  section('Fabric '+(i+1)+' · '+(clothWord(plan,settings,i)||'choose a color')+' '+(settings.colors?.[i]||(f.unknown?'':f.hex)),items);
 });
 if(settings.fabric==null||settings.fabric==='all'||settings.fabric==='trim')section('Appliqué and felt · no seam allowance',drawDecorations(plan,settings));
 const box='0 0 '+width+' '+Math.max(40,num(y)),inner='<g font-family="system-ui,Arial,sans-serif" stroke-linejoin="round" stroke-linecap="round">'+body.join('')+'</g>';
 return {box,body:inner,sections,count,used:y,fits:sections.every(s=>s.fits),
  source:'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+Math.max(40,num(y))+'mm" viewBox="'+box+'"><rect width="100%" height="100%" fill="#fff"/>'+inner+'</svg>'};
}
// Sizes at which pieces become workable on a machine.
function sizeAdvice(plan,size,least=12){
 const thin=paperPieces(plan).map(p=>({p,units:Math.min(p.width??Infinity,2*p.shape.clear.r)})).sort((a,b)=>a.units-b.units);
 const small=thin.filter(t=>t.units*size/100<least).map(t=>t.p.letter),pick=thin[Math.min(thin.length-1,Math.floor(.2*thin.length))];
 return {small,suggested:Math.ceil(least/pick.units*10)*10};
}
