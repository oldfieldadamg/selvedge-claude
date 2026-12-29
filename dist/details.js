// What happens to each drawn detail: embroidered, cut out and sewn on, or left
// out. The answer depends on its size in the finished plush, so it is worked out
// again whenever the size changes.
const STITCH={line:3,satin:8,speck:.8}; // widths in mm

// ---- Traits read while planning ------------------------------------------
// Widest circle inside a set of outlines, holes included.
function loopWidth(loops){
 let best=0;
 for(const l of loops)if(l.length>2){const c=clearCircle(l,loops.filter(o=>o!==l));if(c.r>best)best=c.r}
 return 2*best;
}
const loopLength=l=>l.reduce((s,p,i)=>{const q=l[(i+1)%l.length];return s+Math.hypot(q[0]-p[0],q[1]-p[1])},0);
function measureDetails(plan){
 for(const d of plan.details){
  if(!d.used)continue;
  let main=null;
  for(const id of d.pieces){
   const piece=plan.pieces[id];
   for(const m of piece.marks)if(m.detail===d.id){
    // One of a pair is measured, not both together.
    const cx=piece.fold&&d.count>1?0:null,mine=l=>cx==null||average(l)[0]>cx,loops=m.loops.filter(mine),area=loops.reduce((a,l)=>a+Math.abs(loopArea(l)),0);
    if(loops.length&&(!main||area>main.area))main={area,loops,layers:m.layers.map(l=>({color:l.color,loops:l.loops.filter(mine)})).filter(l=>l.loops.length)};
   }
  }
  if(!main){d.used=false;continue}
  const measure=loops=>{const area=Math.abs(loops.reduce((a,l)=>a+loopArea(l),0)),edge=loops.reduce((a,l)=>a+loopLength(l),0);return {area,edge,wide:Math.max(loopWidth(loops),2*area/(edge||1))}},all=measure(main.loops);
  d.wide=all.wide;d.flat=all.area;d.edge=all.edge;
  d.layers=main.layers.map(l=>{const {wide,area}=measure(l.loops);return {color:l.color,wide,area}});
 }
}
// A toy that sits on a broad flat base. Stuffing rounds such a base out, as it
// does in sewn toys, so the guide says how to keep it level.
function restsFlat(plan){
 const s=plan.parts[0].surface,low=Math.min(...plan.parts.flatMap(p=>p.surface.v.map(q=>q[2])));let flat=0,shadow=0;const on=[];
 for(const t of s.f){const [a,b,c]=t.map(k=>s.v[k]),down=-cross(sub(b,a),sub(c,a))[2]/2;if(down<=0)continue;shadow+=down;if(t.every(k=>s.v[k][2]<low+3)){flat+=down;on.push(...t)}}
 if(flat<.4*shadow)return false;
 const wide=k=>{const x=on.map(i=>s.v[i][k]);return Math.max(...x)-Math.min(...x)};
 return Math.min(wide(0),wide(1))>14;
}
// A face reads as a face by layout: a matching pair high up, and marks on the
// center line below it. Names are guesses and only change wording and care.
function nameDetails(plan){
 const points=plan.parts.filter(p=>p.role!=='limb').flatMap(p=>p.surface.v),span=k=>points.reduce(([a,b],p)=>[Math.min(a,p[k]),Math.max(b,p[k])],[Infinity,-Infinity]),[low,high]=span(2),half=Math.max(...span(0).map(Math.abs)),used=plan.details.filter(d=>d.used&&!d.cavity);
 const main=d=>plan.parts[plan.pieces[d.pieces[0]].part].role!=='limb',up=d=>(d.center[2]-low)/(high-low||1),lab=d=>d.colors.map(c=>plan.palette[c].lab);
 const twin=d=>used.find(o=>o!==d&&Math.max(o.area,d.area)<1.7*Math.min(o.area,d.area)&&Math.abs(o.center[2]-d.center[2])<.06*(high-low)&&o.colors.some(c=>d.colors.includes(c))&&len(sub(o.center,d.center))>1.5*Math.sqrt(d.area));
 const paired=d=>d.count>1||!!twin(d),head=used.filter(d=>main(d)&&up(d)>.45);
 const eyes=head.filter(d=>paired(d)&&d.contrast>=44&&d.wide>.6&&d.area<9e2&&lab(d).some(([l])=>l<40));
 const best=eyes.sort((a,b)=>b.contrast*Math.sqrt(b.area)*(b.wide>1?1:.4)-a.contrast*Math.sqrt(a.area)*(a.wide>1?1:.4))[0];
 for(const d of used){d.kind='marking';d.under=main(d)&&up(d)<.06&&d.facing[2]<-.7}
 for(const d of plan.details)if(d.cavity)d.kind=up(d)>.45&&Math.abs(d.center[0])<.3*half+1&&d.facing[2]>-.8?'mouth':'hollow';
 if(!best)return;
 best.kind='eye';const other=best.count>1?null:twin(best);if(other)other.kind='eye';
 const level=best.center[2],reach=Math.max(9,.3*(high-low)),middle=used.filter(d=>main(d)&&d.kind==='marking'&&!paired(d)&&Math.abs(d.center[0])<.3*half+1&&d.center[2]<level+.03*(high-low)&&d.center[2]>level-reach).sort((a,b)=>b.center[2]-a.center[2]);
 // The lowest mark on the center line is the mouth when it is wider than it is
 // thick; a compact one above it, or alone, is the nose.
 for(const d of middle)d.kind=d.wide*d.wide*2.2<d.flat?'mouth':'nose';
 for(const d of used)if(d.kind==='marking'&&paired(d)&&main(d)&&Math.abs(d.center[2]-level)<reach){
  const [,a,b]=lab(d)[0]||[0,0,0],thin=d.wide*d.wide*2.2<d.flat;
  if(d.center[2]>level&&thin)d.kind='eyebrow';else if(d.center[2]<level&&a>14&&a>.6*b)d.kind='cheek';
 }
}

// ---- The decision ---------------------------------------------------------
const FACE=new Set(['eye','mouth','nose','eyebrow','cheek']);
function judgeDetail(plan,id,size){
 const d=plan.details[id],mm=size/100,wide=(d.wide||0)*mm,area=(d.flat||0)*mm*mm,edge=(d.edge||0)*mm,face=FACE.has(d.kind),show=x=>x<9.5?x.toFixed(1).replace(/\.0$/,''):Math.round(x);
 if(d.cavity)return {use:'applique',why:(d.kind==='hollow'?'A hollow in the shape':'Open mouth')+'. Sew a flat lining over the opening.'};
 if(d.under)return {use:'skip',why:'It sits underneath and will not show.'};
 if(wide<STITCH.speck&&!face)return {use:'skip',why:'Under '+STITCH.speck+' mm wide at this size.'};
 if(wide<STITCH.line)return {use:'embroider',why:show(Math.max(wide,.5))+' mm wide. '+(edge*edge<28*area?'A few satin stitches.':'A line of backstitch.')};
 if(wide<STITCH.satin)return {use:'embroider',why:show(wide)+' mm wide. Too small to cut out, so fill it with satin stitch.'};
 // A ragged outline is hard to cut and turn; stitching follows it easily.
 if(edge*edge/(4*Math.PI*area)>5&&wide<2*STITCH.satin)return {use:'embroider',why:'Its outline is too intricate to cut at this size.'};
 const small=(d.layers||[]).filter(l=>l.color!==d.colors?.[0]&&l.wide*mm<STITCH.satin&&l.area*mm*mm>.5).length;
 return {use:'applique',why:show(wide)+' mm wide. Big enough to cut out and sew on'+(small?', with the small parts embroidered on top':'')+'.'};
}
const detailUse=(plan,settings,id)=>settings.details?.[id]??judgeDetail(plan,id,settings.size||200).use;
// Inside an appliqué, parts too small to cut are embroidered on top.
function layerUse(plan,settings,id,color){
 const d=plan.details[id],l=d.layers?.find(l=>l.color===color);
 return color===d.colors[0]||l&&l.wide*(settings.size||200)/100>=STITCH.satin?'applique':'embroider';
}
// Details are numbered as they are listed, without gaps for unused ones.
const detailTag=(plan,id)=>'D'+(plan.details.filter(d=>d.used&&d.id<id).length+1);
// ---- Wording ---------------------------------------------------------------
const USE_WORDS={applique:'appliqué',embroider:'embroider',skip:'leave out'};
const detailName=d=>d.kind[0].toUpperCase()+d.kind.slice(1);
function detailReason(plan,settings,id){
 const d=plan.details[id],use=detailUse(plan,settings,id),{why}=judgeDetail(plan,id,settings.size||200),mine=settings.details?.[id]!=null;
 return (mine?'Your choice.':why)+(use!=='skip'&&d.pieces.length>1?' It crosses a seam, so add it after that seam is sewn.':'');
}
function detailWork(plan,settings){
 const lists={applique:[],embroider:[],skip:[]};
 for(const d of plan.details)if(d.used)lists[detailUse(plan,settings,d.id)].push(detailTag(plan,d.id)+' '+d.kind+(d.count>1?' ×'+d.count:''));
 return [lists.applique.length?'Cut out and sew on: '+lists.applique.join(', ')+'.':'',lists.embroider.length?'Embroider: '+lists.embroider.join(', ')+'.':'',plan.trims.length?'Cut the felt trims now and keep them for later.':''].filter(Boolean);
}

const oneOrMore=(word,list)=>word+(list.length>1?'s ':' ')+list.join(', ');
// A part without a better name is called after its cloth.
function partName(plan,settings,i){
 const p=plan.parts[i];if(p.twin!=null)return partName(plan,settings,p.twin);if(!/^Add-on/.test(p.name))return p.name;
 const word=k=>{const q=plan.pieces.filter(q=>q.part===k).sort((a,b)=>b.area*b.copies-a.area*a.copies)[0];return q&&clothWord(plan,settings,q.fabric)||'small'},mine=word(i),same=plan.parts.map((_,k)=>k).filter(k=>plan.parts[k].twin==null&&/^Add-on/.test(plan.parts[k].name)&&word(k)===mine);
 return mine[0].toUpperCase()+mine.slice(1)+' part'+(same.length>1?' '+(same.indexOf(i)+1):'');
}
const pieceName=(plan,settings,piece)=>piece.name.replace(/^Add-on( \d+)?(?= |$)/,()=>partName(plan,settings,piece.part));
// Turning needs a hand-width at most, however long the seam is.
const OPENING=70;
function openSpan(line,scale){
 const [a,b]=line.gap,want=OPENING/(line.length*scale);
 if(line.central)return a===0?[0,Math.min(b,want/2)]:[Math.max(a,1-want/2),1];
 const m=(a+b)/2,h=Math.min((b-a)/2,want/2);return [m-h,m+h];
}
// Finished length of the opening in one seam, in mm.
function openLength(plan,settings,id){
 const scale=(settings.size||200)/100,seam=plan.seams.find(s=>s.id===id);if(!seam)return 0;
 return plan.pieces[seam.sides[0].piece].shape.lines.filter(l=>l.seam===id&&l.gap).slice(0,2).reduce((t,l)=>{const [a,b]=openSpan(l,scale);return l.central||!t?t+(b-a)*l.length*scale:t},0);
}
const roughly=mm=>mm<100?(Math.round(mm/5)/2)+' cm':Math.round(mm/10)+' cm';
function stepTitle(plan,settings,step){return (step.part?partName(plan,settings,step.part):step.title)+(step.pair?' (make '+plan.parts[step.part].make+(plan.parts[step.part].even?'':plan.parts[step.part].make>2?', half of them mirrored':', mirrored')+')':'')}
// Legs made from the same paper are attached in one go.
const attachOnce=(plan,list)=>list.filter(a=>plan.parts[a.part].twin==null).map(a=>{const all=list.filter(b=>b.part===a.part||plan.parts[b.part].twin===a.part);return {...a,all,outlined:all.every(b=>b.outlined),host:all.every(b=>b.host===a.host)?a.host:null}});
function stepLines(plan,settings,step){
 if(step.details)return detailWork(plan,settings).concat(plan.details.some(d=>d.used)||plan.trims.length?[]:['Nothing to add at this size.']);
 if(step.text)return [step.text];
 const L=i=>plan.pieces[i].letter,low=i=>partName(plan,settings,i).toLowerCase();
 if(step.attach)return attachOnce(plan,step.attach).map(a=>{
  const p=plan.parts[a.part],each=p.pair?'each ':'the ',on=a.host!=null?'piece '+L(a.host):'the body';
  return p.role==='limb'?'Fold in the open edge of '+each+low(a.part)+' and ladder stitch it on '+(a.outlined?'over its dotted outline':'at its cross mark')+'.':'Ladder stitch '+each+low(a.part)+' to '+on+(a.outlined?', over its dotted outline.':', at its cross mark.');
 });
 return step.work.map(w=>{
  if(w.do==='darts')return 'Close the '+(w.pieces.length>1?'darts':'dart')+' in '+w.pieces.map(L).join(', ')+'.';
  if(w.do==='turn')return {base:'Leave the base open. Turn right side out and stuff.',baseLight:'Leave the base open. Turn right side out and stuff lightly.',light:'Turn right side out through the opening, stuff lightly and close it with ladder stitch.',firm:'Turn right side out through the opening, stuff firmly and close it with ladder stitch.'}[w.how];
  const along=oneOrMore('seam',w.seams),alike=w.do==='sew'&&L(w.a)===L(w.b),say=alike?'Take two '+L(w.a)+' pieces that mirror each other and sew them together, right sides facing, along '+along:w.do==='sew'?'Sew '+L(w.a)+' to '+L(w.b)+' along '+along:w.do==='close'?'Close '+along+' on the center line of '+L(w.a):'Sew the two '+L(w.a)+' pieces together, right sides facing, along '+along;
  return (w.open?'Leave '+roughly(openLength(plan,settings,w.open))+' open in this one, where '+(w.seams.length>1?'seam '+w.open:'the seam')+' is marked in gold. ':'')+say+'.'+(w.twice?' Do it twice, once as a mirror image.':'');
 });
}
