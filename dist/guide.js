// The guide for one plan in plain words: what to buy, which size suits it, and
// every step with a picture. The printed pages and the phone view share this.
const capital=t=>t[0].toUpperCase()+t.slice(1),listed=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a[a.length-1]:a[0]||'';
const inCm=mm=>(mm<100?Math.round(mm)/10:Math.round(mm/10))+' cm';
function inInches(mm){const q=Math.max(1,Math.round(mm/25.4*4)),n=Math.floor(q/4);return (n||'')+['','¼','½','¾'][q%4]+' in'}
function plushName(name){
 const t=String(name||'').replace(/\.(glb|gltf|obj|stl)$/i,'').replace(/[_\-.\s]+/g,' ').trim().slice(0,40);
 return t&&[...t].every(canPrint)&&/[a-z\d]/i.test(t.normalize('NFD'))?capital(t):'My';
}

// ---- Size ------------------------------------------------------------------
const PAGE={w:190,h:246}; // printable on both Letter and A4
const spanOf=p=>[0,1].map(k=>{const a=p.shape.outline.map(q=>q[k]);return Math.max(...a)-Math.min(...a)});
const onePage=(w,h)=>w<=PAGE.w&&h<=PAGE.h||h<=PAGE.w&&w<=PAGE.h;
const tooLarge=(plan,size,gap)=>paperPieces(plan).filter(p=>{const [w,h]=spanOf(p).map(x=>x*size/100+2*gap+.6);return !onePage(w,h)}).map(p=>p.letter);
// The largest whole centimetre at which no page has to be taped to another.
function largestOnePage(plan,gap){let s=1000;while(s>50&&tooLarge(plan,s,gap).length)s-=10;return s}
function startSize(plan,gap=6){
 const page=Math.max(150,Math.min(300,largestOnePage(plan,gap))),want=sizeAdvice(plan,page).suggested;
 // A model with tiny parts stays tiny at any size; then paper decides.
 return want>400?page:Math.max(page,want);
}
const cutCount=plan=>plan.pieces.reduce((n,p)=>n+p.copies,0);
const levelOf=plan=>capital(plan.level||'medium');
const sewCount=plan=>plan.steps.reduce((n,s)=>n+(s.work||[]).reduce((m,w)=>m+(w.do==='turn'?0:w.do==='darts'?w.pieces.length:1),0),0);

// ---- Shopping --------------------------------------------------------------
function filledVolume(plan,size){
 let v=0;for(const t of plan.mesh.f){const [a,b,c]=t.map(k=>plan.mesh.v[k]);v+=dot(a,cross(b,c))/6}
 return Math.abs(v)*(size/100)**3/1e6;
}
function shoppingList(plan,settings){
 const fabrics=plan.fabrics.map((f,i)=>{
  const items=[];for(const p of paperPieces(plan))if(p.fabric===i)for(let c=0;c<cutTimes(plan,p);c++)items.push(drawTemplate(plan,p,settings,c%2===1));
  // The cloth size with the least waste, not too long and thin, with room to cut.
  const waste=([w,h])=>w*h*(1+.15*Math.max(0,Math.max(w/h,h/w)-1.6));
  let best=null;for(let w=150;w<=1400;w+=50){const s=shelve(items,w,8,6),now=[s.reach+4,s.used+16];if(s.wide<=w&&(!best||waste(now)<waste(best)))best=now}
  best||=[Math.max(...items.map(x=>x.w))+16,items.reduce((a,x)=>a+x.h+6,16)];
  const [w,h]=best.map(x=>Math.ceil(x/10)*10);
  return {word:capital((clothWord(plan,settings,i)||'fabric '+(i+1))+(settings.cloth?' '+clothNamed(settings.cloth).word.toLowerCase():'')),hex:fabricHex(plan,settings,i),w,h,letters:paperPieces(plan).filter(p=>p.fabric===i).map(p=>p.letter)};
 });
 const cards=detailCards(plan,settings),colors=use=>[...new Set(cards.filter(d=>d.use===use).map(d=>d.color))],litres=filledVolume(plan,settings.size),five=x=>Math.max(5,Math.round(x/5)*5);
 const low=five(litres*25),high=Math.max(low+5,five(litres*50));
 return {fabrics,felt:[...new Set([...colors('applique'),...plan.trims.map(t=>t.word)])],thread:colors('embroider'),stuffing:low+'–'+high+' g',cloth:clothNamed(settings.cloth)};
}

// ---- Details ----------------------------------------------------------------
const runsOf=list=>{const out=[];for(const n of list){const last=out[out.length-1];if(last&&n===last[1]+1)last[1]=n;else out.push([n,n])}return out.map(([a,b])=>b===a?'D'+a:b===a+1?'D'+a+', D'+b:'D'+a+'–D'+b).join(', ')};
function detailCards(plan,settings){
 const cards=[];
 for(const c of oneByOne(plan,settings)){
  // Many small marks in one color and stitch are one job.
  const same=!c.face&&cards.find(o=>!o.face&&o.name===c.name&&o.text===c.text&&(o.size<15)===(c.size<15));
  if(!same){cards.push({...c,ids:[c.id],numbers:[+c.tag.slice(1)]});continue}
  same.ids.push(c.id);same.numbers.push(+c.tag.slice(1));same.count+=c.count;same.tag=runsOf(same.numbers);same.on=[...new Set([...same.on,...c.on])].sort();same.size=Math.max(same.size,c.size);
 }
 return cards;
}
function oneByOne(plan,settings){
 return plan.details.filter(d=>d.used).map(d=>{
  const color=plan.palette[d.colors[0]]?.word||'matching',use=detailUse(plan,settings,d.id),wide=d.wide*settings.size/100,name=d.kind==='marking'||d.kind==='hollow'?capital(color)+' patch':capital(d.kind),more=[...new Set(d.colors.slice(1).map(k=>plan.palette[k].word))].filter(c=>c!==color);
  const text=use==='applique'?'Cut '+(d.count>1?d.count+' ':'')+'from '+color+' felt and sew around the edge.'+(more.length?' Stitch the '+listed(more)+' parts on top.':''):use==='embroider'?(wide<STITCH.line?'A line or a few stitches in '+color+' thread.':'Fill it with satin stitch in '+color+' thread.'):'Left out.';
  return {id:d.id,tag:detailTag(plan,d.id),name,color,count:d.count,use,on:[...new Set(d.pieces.map(i=>plan.pieces[i].letter))],text:text+(use!=='skip'&&d.pieces.length>1?' It crosses a seam, so add it after that seam.':''),icon:detailIcon(plan,d),size:wide,face:d.kind!=='marking'&&d.kind!=='hollow'};
 });
}

// ---- Words to know ----------------------------------------------------------
const INK='#173f35',RED='#d2331f',CLOTH='#a9c98f',BACK='#e4ecd8';
const sketch=body=>'<svg viewBox="0 0 100 56" fill="none" stroke="'+INK+'" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>';
const sketchText=(x,y,t)=>'<text x="'+x+'" y="'+y+'" font-size="6.2" text-anchor="middle" fill="'+INK+'" stroke="none" font-family="Helvetica,Arial,sans-serif">'+t+'</text>';
const WORDS={
 sides:['Right side and wrong side','The right side is the nice one you’ll see at the end. The wrong side is the back.',sketch('<path d="M8 10H78V48H8Z" fill="'+CLOTH+'"/><path d="M78 10V48H40Q62 40 78 10Z" fill="'+BACK+'"/>'+sketchText(28,26,'right side')+sketchText(67,43.5,'wrong'))],
 lines:['Cut line and sewing line','Cut on the solid line. Sew on the dashed line. The strip between them is the seam allowance.',sketch('<path d="M6 50Q10 12 50 10T94 50" fill="'+BACK+'"/><path d="M15 50Q18 21 50 19T85 50" stroke-dasharray="4 3"/>'+sketchText(50,33,'sew on the')+sketchText(50,41,'dashed line')+'<path d="M88 13L78 21M80 17L78 21L83 21"/>'+sketchText(90,10,'cut'))],
 notch:['Notches','Short marks at the edge. Line them up on both pieces and the seam will fit.',sketch('<path d="M6 8H94V24H6Z" fill="'+CLOTH+'"/><path d="M6 32H94V48H6Z" fill="'+BACK+'"/><path d="M34 17V24M66 17V24M34 32V39M66 32V39" stroke="'+RED+'" stroke-width="2.2"/><path d="M34 25.5V30.5M66 25.5V30.5" stroke-dasharray="1.2 2"/>')],
 nap:['Arrow','Fabric has a direction. The arrow shows it, so point it the same way on every piece.',sketch('<path d="M20 6H80V50H20Z" fill="'+CLOTH+'"/><path d="M50 12V42M45 36L50 43L55 36" stroke-width="2"/><path d="M28 14l-1 6M36 22l-1 6M28 32l-1 6M66 14l-1 6M74 24l-1 6M66 34l-1 6" stroke-width=".9"/>')],
 backstitch:['Backstitch','The strongest stitch by hand. On a machine, sew a few stitches back at each end so the seam can’t open.',sketch('<path d="M4 12H96V38H4Z" fill="'+CLOTH+'"/><path d="M12 25H26M29 25H43M46 25H60M63 25H70" stroke="'+RED+'" stroke-width="2"/><path d="M70 25Q76 33 82 25" stroke-dasharray="2 2"/><path d="M82 25L94 17" stroke-width="1.8"/>'+sketchText(50,49,'one stitch back, two forward'))],
 clip:['Clip the curves','Make small cuts in the seam allowance on curves, close to the stitches but not through them.',sketch('<path d="M6 50Q10 8 50 8T94 50" fill="'+BACK+'"/><path d="M18 50Q21 21 50 21T82 50" stroke-dasharray="4 3"/><path d="M14 25l8 5M27 13l5 8M43 8.5l2 9M59 8.8l-2 9M74 14l-5 8M87 26l-8 5" stroke="'+RED+'" stroke-width="1.8"/>')],
 satin:['Satin stitch','Straight stitches side by side that fill a small shape.',sketch('<path d="M20 28Q50 -4 80 28Q50 60 20 28Z"/>'+Array.from({length:19},(_,i)=>{const x=24+i*3,h=15.2*(1-((x-50)/31)**2);return '<path d="M'+x+' '+(28-h).toFixed(2)+'V'+(28+h).toFixed(2)+'" stroke="'+RED+'" stroke-width="1.7"/>'}).join(''))],
 ladder:['Ladder stitch','Closes an opening from the outside. Pull gently and the thread disappears.',sketch('<path d="M4 6H96V20Q50 24 4 20Z" fill="'+CLOTH+'"/><path d="M4 50H96V36Q50 32 4 36Z" fill="'+CLOTH+'"/><path d="M14 20.5V35.5H24V21.5H34V34.5H44V22H54V34H64V22H74V35" stroke="'+RED+'" stroke-width="1.7"/><path d="M74 35L88 29" stroke-width="1.8"/>')]
};
const CHECKS=['Count your pins. None should be left inside.','Pull gently on every seam. Sew over any that open.'];
const FIXES=[['The edges don’t line up','Pin the notches first, then spread the extra evenly between them.'],['The seam looks puckered','Clip the curve a little more, then roll the seam between your fingers.'],['A seam has a hole','Close it from the outside with ladder stitch.']];

// ---- Flat pictures ----------------------------------------------------------
// Two flat pieces, turned so the edges to join face each other in red.
function flatPicture(plan,settings,w){
 const place=(i,dir,mirror)=>{
  const s=plan.pieces[i].shape,at=mirror?p=>p:p=>[-p[0],p[1]],red=s.lines.filter(l=>w.do==='darts'?l.type==='dart':w.seams.includes(l.seam)),center=average(s.outline.map(at)),edge=average(red.flatMap(l=>l.points.map(at)));
  // Edges all around the piece have no side to turn to.
  const single=w.do==='darts'||w.do==='close'||Math.hypot(edge[0]-center[0],edge[1]-center[1])<3,turn=single?0:(dir>0?0:Math.PI)-Math.atan2(edge[1]-center[1],edge[0]-center[0]),c=Math.cos(turn),n=Math.sin(turn);
  const go=q=>{const p=at(q),x=p[0]-center[0],y=p[1]-center[1];return [c*x-n*y,n*x+c*y]},outline=s.outline.map(go),xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  return {i,outline,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys),label:go([s.label.x,s.label.y]),
   red:red.map(l=>({points:l.points.map(go),gap:l.gap&&!mirror&&w.open===l.seam?openSpan(l,settings.size/100):null,notches:l.notches.map(q=>{const a=go(q.p),b=go([q.p[0]+q.out[0],q.p[1]+q.out[1]]);return [a,[b[0]-a[0],b[1]-a[1]]]})}))};
 };
 const A=place(w.a,1),B=w.do==='sew'?place(w.b,-1):w.do==='pair'?place(w.a,-1,true):null,wa=A.x1-A.x0,wb=B?B.x1-B.x0:0,high=Math.max(A.y1-A.y0,B?B.y1-B.y0:0),space=B?.16*Math.max(wa,high):0,k=Math.max(high/70,(wa+wb)/135),pad=4*k;
 const draw=(P,left)=>{
  const at=p=>[p[0]-P.x0+left,p[1]+high/2-(P.y0+P.y1)/2],line=pts=>'M'+pts.map(at).map(p=>num(p[0])+' '+num(p[1])).join('L'),t=at(P.label);
  return '<path d="'+line(P.outline)+'Z" fill="'+fabricHex(plan,settings,plan.pieces[P.i].fabric)+'" fill-opacity=".28" stroke="'+INK+'" stroke-width="'+num(.7*k)+'"/>'+P.red.map(l=>'<path d="'+line(l.points)+'" fill="none" stroke="'+RED+'" stroke-width="'+num(2.4*k)+'" stroke-linecap="round"/>'+
   l.notches.map(([p,d])=>{const q=at(p);return '<path d="M'+num(q[0]-d[0]*3*k)+' '+num(q[1]-d[1]*3*k)+'L'+num(q[0]+d[0]*3.4*k)+' '+num(q[1]+d[1]*3.4*k)+'" fill="none" stroke="'+INK+'" stroke-width="'+num(1.1*k)+'"/>'}).join('')+
   (l.gap?(()=>{const a=pointAlong(l.points,l.gap[0]),b=pointAlong(l.points,l.gap[1]);return '<path d="'+line([a.p,...l.points.slice(a.i,b.i),b.p])+'" fill="none" stroke="#ffffff" stroke-width="'+num(1.5*k)+'" stroke-dasharray="'+num(2.5*k)+' '+num(2*k)+'"/>'})():'')).join('')+
   '<circle cx="'+num(t[0])+'" cy="'+num(t[1])+'" r="'+num(6.4*k)+'" fill="#fffef8" stroke="'+INK+'" stroke-width="'+num(.5*k)+'"/><text x="'+num(t[0])+'" y="'+num(t[1]+3*k)+'" font-size="'+num(8.4*k)+'" font-weight="700" text-anchor="middle" fill="'+INK+'">'+plan.pieces[P.i].letter+'</text>';
 };
 return '<svg viewBox="'+num(-pad)+' '+num(-pad)+' '+num(wa+space+wb+2*pad)+' '+num(high+2*pad)+'" font-family="Helvetica,Arial,sans-serif">'+draw(A,0)+(B?draw(B,wa+space):'')+'</svg>';
}
function thumbPicture(plan,settings,p){
 const l=p.shape.outline.map(([x,y])=>[-x,y]),xs=l.map(a=>a[0]),ys=l.map(a=>a[1]),x=Math.min(...xs)-2,y=Math.min(...ys)-2;
 return '<svg viewBox="'+[x,y,Math.max(...xs)-x+2,Math.max(...ys)-y+2].map(num).join(' ')+'"><path d="'+pathOf([l])+'" fill="'+fabricHex(plan,settings,p.fabric)+'" fill-opacity=".35" stroke="'+INK+'" stroke-width="1"/></svg>';
}

// A long animal is easier to recognize from the side than from its nose.
function viewTurn(mesh){
 const side=[0,1,2].map(k=>{let a=Infinity,b=-Infinity;for(const p of mesh.v){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k]}return b-a});
 return side[1]>1.25*Math.max(side[0],side[2])?55:-15;
}
// ---- Pictures of the model ---------------------------------------------------
// Returns shot(options): a JPEG of some triangles, with the edges being sewn in red.
function pictureMaker(plan,settings,view){
 const {mesh}=plan,aside=viewTurn(mesh),faded=(h,t)=>'#'+[1,3,5].map(k=>Math.round(parseInt(h.slice(k,k+2),16)*(1-t)+245*t).toString(16).padStart(2,'0')).join('');
 const cloth=mesh.piece.map((q,i)=>mesh.trim[i]>=0?plan.trims[mesh.trim[i]].color:q<0?'#777777':fabricHex(plan,settings,plan.pieces[q].fabric));
 const marked=mesh.detail.map(d=>d>=0&&plan.details[d].used&&detailUse(plan,settings,d)!=='skip'),look=cloth.map((c,i)=>marked[i]?plan.palette[plan.details[mesh.detail[i]].colors[0]]?.hex||c:c);
 const facing=mesh.f.map(t=>{const [a,b,c]=t.map(k=>mesh.v[k]);return unit3(cross(sub(b,a),sub(c,a)))});
 const lines=[...view.joined].map(k=>k.split('-').map(Number)),front=plan.front>0?0:180;
 const shot=({keep=()=>true,edges=[],turn=null,pitch=0,wide=420,tall=wide,tags=false,plain=false,fade=null,fit=false})=>{
  const ids=[],map=new Map(),v=[];mesh.f.forEach((_,i)=>{if(keep(i))ids.push(i)});if(!ids.length)return null;
  const f=ids.map(i=>mesh.f[i].map(k=>{if(!map.has(k)){map.set(k,v.length);v.push(mesh.v[k])}return map.get(k)}));
  const mid=[0,1,2].map(k=>{let a=Infinity,b=-Infinity;for(const p of v){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k]}return (a+b)/2}),at=v.map(p=>sub(p,mid)),red=edges.filter(e=>map.has(e.a)&&map.has(e.b));
  let yaw=front+(turn??0);
  if(turn==null&&red.length){
   // Turn the model until most of the seam faces the reader.
   let best=-1;for(let y=0;y<360;y+=15)for(const p of [-20,0,20]){const z=initialView(front+y,p)[2],s=(1-.004*Math.abs(p))*red.reduce((sum,e)=>sum+Math.max(0,dot(facing[e.face],z)-.15)*e.length,0);if(s>best+1e-6){best=s;yaw=front+y;pitch=p}}
  }
  const basis=initialView(yaw,pitch),joined=new Set(),toward=i=>dot(facing[i],basis[2]);
  // Fill the picture with what is seen, not with the longest diagonal.
  const flat=at.map(p=>[dot(basis[0],p),dot(basis[1],p)]),seen=[0,1].map(k=>{let a=Infinity,b=-Infinity;for(const p of flat){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k]}return [a,b]}),span=seen.map(([a,b])=>b-a||1),shift=seen.map(([a,b])=>(a+b)/2);
  if(fit)tall=Math.round(wide*Math.max(.55,Math.min(1.15,span[1]/span[0])));
  for(let i=0;i<at.length;i++)at[i]=at[i].map((x,k)=>x-shift[0]*basis[0][k]-shift[1]*basis[1][k]);
  const extent=Math.max(...at.map(len))/Math.min(wide,tall),pixels=.93*Math.min(wide/span[0],tall/span[1]),zoom=pixels*extent/.46;
  for(const [a,b] of lines)if(map.has(a)&&map.has(b))joined.add(key(map.get(a),map.get(b)));
  const canvas=document.createElement('canvas'),colors=ids.map(i=>{const c=(plain?cloth:look)[i];return toward(i)<-.02?faded(cloth[i],.62):fade?.(i)?faded(c,.7):c});
  paintModel(canvas,{v:at,f},colors,{joined,yaw,pitch,zoom,wide,tall,sharp:1,surfaces:plain?null:ids.map(i=>marked[i]&&toward(i)>0&&!fade?.(i)?view.surfaces[i]:null)});
  const w=canvas.width,h=canvas.height,on=p=>{const q=sub(p,mid);return [w/2+(dot(basis[0],q)-shift[0])*pixels,h/2+(dot(basis[1],q)-shift[1])*pixels]};
  const page=document.createElement('canvas');page.width=w;page.height=h;const g=page.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(canvas,0,0);g.lineCap='round';
  for(const [color,thick] of [['#ffffff',.022],['#d2331f',.013]]){g.strokeStyle=color;g.lineWidth=thick*w;g.beginPath();for(const e of red){if(Math.max(toward(e.face),toward(e.other))<-.05)continue;g.moveTo(...on(mesh.v[e.a]));g.lineTo(...on(mesh.v[e.b]))}g.stroke()}
  return {url:page.toDataURL('image/jpeg',.88),ratio:w/h,tags:tags?letterTags(ids,toward,on,w,h):[]};
 };
 // One letter per visible piece, moved apart where they would touch.
 const letterTags=(ids,toward,on,w,h)=>{
  const sums=new Map();
  for(const i of ids){
   const q=mesh.piece[i],face=toward(i);if(q<0||face<.25)continue;
   const [a,b,c]=mesh.f[i].map(k=>mesh.v[k]),size=len(cross(sub(b,a),sub(c,a)))*face,p=on([0,1,2].map(k=>(a[k]+b[k]+c[k])/3)),id=q+'/'+(plan.pieces[q].copies>1?mesh.side[i]:0),s=sums.get(id)||{q,size:0,x:0,y:0};
   s.size+=size;s.x+=p[0]*size;s.y+=p[1]*size;sums.set(id,s);
  }
  const top=Math.max(0,...[...sums.values()].map(s=>s.size)),tags=[...sums.values()].filter(s=>s.size>.07*top).map(s=>({letter:plan.pieces[s.q].letter,x:s.x/s.size/w,y:s.y/s.size/h}));
  for(let n=0;n<80;n++)for(const p of tags)for(const q of tags)if(p!==q){const dx=q.x-p.x||.001,dy=q.y-p.y||.001,l=Math.hypot(dx,dy);if(l<.14){const k=(.14-l)/4/l;q.x+=dx*k;q.y+=dy*k;p.x-=dx*k;p.y-=dy*k}}
  return tags;
 };
 // Mesh edges by the two pieces they join, and the free edges of each piece.
 const seen=new Map(),between=new Map(),free=new Map(),folds=new Set(mesh.folds.map(e=>key(...e))),darts=new Set(mesh.darts.map(e=>key(...e))),edge=(a,b,face,other)=>({a,b,face,other,length:len(sub(mesh.v[a],mesh.v[b]))}),push=(m,k,e)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(e)};
 mesh.f.forEach((t,i)=>t.forEach((a,j)=>{const b=t[(j+1)%3],k=key(a,b),o=seen.get(k);if(!o){seen.set(k,{a,b,i});return}o.done=true;const p=mesh.piece[o.i],q=mesh.piece[i];if(p>=0&&q>=0&&p!==q)push(between,Math.min(p,q)+'/'+Math.max(p,q),edge(a,b,o.i,i));else if(p===q&&p>=0&&darts.has(k))push(free,'dart/'+p,edge(a,b,o.i,i))}));
 for(const [k,o] of seen)if(!o.done&&mesh.piece[o.i]>=0&&!folds.has(k))push(free,mesh.piece[o.i],edge(o.a,o.b,o.i,o.i));
 const edgesOf=w=>{
  if(w.do==='darts')return free.get('dart/'+w.a)||[];
  if(w.do==='sew')return between.get(Math.min(w.a,w.b)+'/'+Math.max(w.a,w.b))||[];
  const all=free.get(w.a)||[],middle=all.filter(e=>Math.abs(mesh.v[e.a][0])+Math.abs(mesh.v[e.b][0])<1e-6);return middle.length?middle:all;
 };
 const partAt=i=>mesh.piece[i]>=0?plan.pieces[mesh.piece[i]].part:mesh.centers[mesh.part[i]].part,firstSide=mesh.centers.reduce((m,c,i)=>m.has(c.part)?m:m.set(c.part,mesh.side[mesh.part.indexOf(i)]),new Map());
 const onePart=k=>i=>partAt(i)===k&&(!plan.parts[k].pair||mesh.side[i]===firstSide.get(k));
 return {shot,edgesOf,partAt,onePart,cloth,aside};
}

// ---- Steps -------------------------------------------------------------------
const plural=t=>t.replace(/( \d+)?$/,'s$1');
// draw is a pictureMaker, or null for words only. pause lets the page breathe.
async function guideSteps(plan,settings,draw=null,pause=async()=>{}){
 const cloth=clothNamed(settings.cloth),steps=[],scale=settings.size/100,L=i=>plan.pieces[i].letter,low=k=>partName(plan,settings,k).toLowerCase(),take=async o=>{if(!draw)return null;await pause();return draw.shot(o)};
 const add=s=>steps.push({number:steps.length+1,section:'',text:[],words:[],...s});
 add({kind:'cut',section:'Get ready',title:'Cut your pieces',text:['Cut the paper pieces out along the **solid line**.','Lay the fabric **wrong side up**. Pin the paper on top, all arrows pointing the same way.',cloth.cut,'Cut around the paper. Copy the letter, the notches and the dashed line onto the fabric.',...(paperPieces(plan).some(p=>cutTimes(plan,p)>2)?['Some papers are used more than once. They say how many to cut.']:[])],words:['sides','lines','nap'],
  pieces:paperPieces(plan).map(p=>({letter:p.letter,copies:cutTimes(plan,p),cloth:clothWord(plan,settings,p.fabric)||'fabric '+(p.fabric+1),svg:thumbPicture(plan,settings,p)}))});
 const cards=detailCards(plan,settings).filter(d=>d.use!=='skip'),attach=plan.steps.find(s=>s.attach)?.attach||[];
 if(cards.length||plan.trims.length||attach.length)add({kind:'details',section:'Add the details first',title:cards.length||plan.trims.length?'Sew on and stitch the small parts':'Mark where the parts go',
  text:['Do this while the pieces are still flat. It’s much harder later.',...(attach.length?['Mark the dotted outlines and crosses on the **right side** now too, with a few loose stitches.']:[]),'Your marks are on the back of the fabric. Push pins straight through to find the same spot on the right side.'],
  details:cards,trims:plan.trims.map(t=>({hex:t.color,text:capital(t.word)+' felt ×'+t.count+' for '+listed([...new Set(plan.pieces.filter(p=>t.pieces.includes(p.id)).map(p=>p.letter))])+'. Cut it now, and sew it on at its cross mark when the plush is finished.'})),words:cards.some(d=>d.use==='embroider')?['satin']:[]});
 let taught=false;
 for(const s of plan.steps){
  if(!s.work)continue;
  const part=plan.parts[s.part],body=part.role==='body',pair=part.pair,section=body?'Sew the '+(plan.parts.length>1?'main ':'')+'body':'Make the '+(pair?plural(low(s.part)):low(s.part)),group=plan.pieces.map((_,i)=>i),root=i=>{while(group[i]!==i)i=group[i];return i};
  let lead={section,note:part.make>2?'Make '+countWord(part.make)+' from the same paper pieces'+(part.even?', all alike.':', half of them mirrored.')+' Follow the steps once for each.':pair?'Make two. Follow the steps once for each side.':''};
  for(const w of s.work.flatMap(w=>w.do==='darts'?w.pieces.map(a=>({do:'darts',a,seams:[]})):[w])){
   if(w.do==='turn')continue;
   const p=plan.pieces[w.a],q=w.do==='sew'?plan.pieces[w.b]:p,both=!pair&&p.copies>1&&q.copies>1&&w.do==='sew',each=!pair&&!both&&w.do==='sew'&&(p.copies>1||q.copies>1)?(p.copies>1?p:q):null,text=[];
   if(w.do==='sew')group[root(w.b)]=root(w.a);
   if(w.twice){const [a,b]=[w.a,w.b].map(i=>plan.pieces.findIndex(o=>o.like===i&&o.part===s.part));if(a>=0&&b>=0)group[root(b)]=root(a)}
   if(w.do==='darts')text.push('Fold the piece so the two sides of each V meet, right sides together. Sew from the edge to the point.',...(p.copies>1&&!pair||plan.pieces.some(o=>o.like===w.a&&o.part===s.part)?['Do this on both '+p.letter+' pieces.']:[]));
   else{
    // Lengths and notches as they lie on one real piece.
    const lines=(each||p).shape.lines.filter(l=>w.seams.includes(l.seam)),half=w.do==='close'?.5:1,long=lines.reduce((t,l)=>t+l.length,0)*scale*half,marks=Math.round(lines.reduce((t,l)=>t+l.notches.length,0)*half);
    text.push(capital(w.seams.length>1?'seams ':'seam ')+listed(w.seams.map(String))+' · '+inCm(long)+(marks?' · '+marks+(marks>1?' notches':' notch')+' to match':''));
    if(w.do==='close')text.push('Fold '+p.letter+' in half with the right sides together, so the ^^red edges^^ meet.');
    if(w.do==='sew'&&p.letter===q.letter)text.push('Take two that mirror each other, like your left and right hand.');
    if(w.twice)text.push('Do it twice'+(pair?' for each one':'')+'. You need two that mirror each other.');
    if(both)text.push('Do it twice: once for the left side, once for the right.');
    if(each)text.push('Sew one '+each.letter+' to each side of '+(each===p?q:p).letter+'.');
   }
   const edges=draw?draw.edgesOf(w):[],side=pair||both||w.do==='darts'&&p.copies>1,first=draw?plan.mesh.side[plan.mesh.piece.indexOf(w.a)]:0,center=draw&&w.do!=='sew'&&w.do!=='darts';
   const pic=await take({edges,keep:i=>{const k=plan.mesh.piece[i];return k>=0&&root(k)===root(w.a)&&(!side||center&&!pair||plan.mesh.side[i]===first)}});
   add({...lead,kind:'sew',title:w.do==='darts'?'Sew the dart'+(p.shape.lines.filter(l=>l.type==='dart').length>2?'s':'')+' in '+p.letter:w.do==='sew'&&p.letter!==q.letter?'Sew '+p.letter+' to '+q.letter:w.do==='pair'||w.do==='sew'?'Sew the two '+p.letter+' pieces together':'Fold '+p.letter+' and sew it closed',
    text,stop:w.open?'Leave '+roughly(openLength(plan,settings,w.open))+' open, where the pattern has a gold line'+(both||each?', on one side only':'')+'. You’ll turn and stuff it through there.':'',tip:taught?'':cloth.sew,teach:!taught,flat:flatPicture(plan,settings,w),pic,words:w.do==='darts'?['backstitch']:['sides','notch','backstitch']});
   taught=true;lead={section:'',note:''};
  }
  const turn=s.work.find(w=>w.do==='turn'),through=turn.how==='firm'||turn.how==='light',done=draw&&await take({keep:body?i=>draw.partAt(i)===0:draw.onePart(s.part),turn:body?0:-15});
  add({...lead,kind:'turn',title:(through?'Turn, stuff and close':'Turn and stuff')+(part.make>2?' all '+countWord(part.make):pair?' both':''),art:through?'ladder':'clip',pic:done,words:through?['clip','ladder']:['clip'],
   text:through?['Clip the curves. Turn it right side out through the opening.',turn.how==='firm'?'Stuff the far ends first with small pieces, then fill the middle until it feels firm.':'Stuff it lightly.',...(body&&plan.flatBase?['To sit level, lay a disc of thick felt or plastic canvas inside the base before the last handful. Stuffing alone rounds it out.']:[]),'Close the opening with ladder stitch.']:['Clip the curves. Turn it right side out through the open end and push out the tip with a chopstick.',turn.how==='base'?'Stuff it. Leave the last 1 cm empty.':'Stuff it lightly.']});
 }
 for(const [n,a] of attachOnce(plan,attach).entries()){
  const p=plan.parts[a.part],on=a.host!=null&&p.role!=='limb'?'piece **'+L(a.host)+'**':'the body';
  add({section:n?'':'Put it together',kind:'attach',title:'Attach the '+(p.pair?plural(low(a.part)):low(a.part)),text:[p.role==='limb'||p.flat?'Fold the open edge inward.':'','Pin '+(p.pair?'each one':'it')+' '+(a.outlined?'over its dotted outline':'on its cross mark')+' on '+on+', then ladder stitch all the way round, twice.'].filter(Boolean),words:['ladder'],
   pic:await take({turn:p.name.startsWith('Tail')?150:draw?.aside,pitch:8,plain:true,fade:i=>!a.all.some(b=>b.part===draw.partAt(i))})});
 }
 return steps;
}
// Everything the pages and the phone view need.
async function buildGuide(plan,settings,name,view=null,pause=async()=>{}){
 const draw=view&&pictureMaker(plan,settings,view),title=plushName(name),take=async o=>{if(!draw)return null;await pause();return draw.shot(o)};
 const hero=await take({turn:draw?.aside,pitch:8,wide:760,fit:true}),maps=[];
 for(const [k,p] of plan.parts.entries())if(p.twin==null)maps.push({word:partName(plan,settings,k),body:p.role==='body',pair:p.pair,make:p.make,views:draw?[await take({keep:draw.onePart(k),turn:0,tags:true,plain:true}),await take({keep:draw.onePart(k),turn:180,tags:true,plain:true})]:[]});
 const steps=await guideSteps(plan,settings,draw,pause);
 return {title,size:settings.size,gap:settings.gap,level:levelOf(plan),cuts:cutCount(plan),seams:sewCount(plan),shopping:shoppingList(plan,settings),hero,maps,steps};
}
