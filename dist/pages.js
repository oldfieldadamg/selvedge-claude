// The printed guide: every page is one SVG in millimetres, used for the preview
// on screen and for the PDF. Lines are broken with the PDF font widths, so both
// look the same.
const PAPERS={letter:{w:215.9,h:279.4,word:'Letter'},a4:{w:210,h:297,word:'A4'}};
const COLUMN=190,TALL=256,HEAD=10,PATTERN=TALL-HEAD; // the part of a page used on both papers
const DARK='#193c33',SOFT='#4d6a60',GREEN='#194d40',RULE='#b9c6bd';

// ---- Blocks: {h, at(x,y)} -------------------------------------------------
const box=(x,y,w,h,r,fill,more='')=>'<rect x="'+num(x)+'" y="'+num(y)+'" width="'+num(w)+'" height="'+num(h)+'" rx="'+r+'" fill="'+fill+'" '+more+'/>';
const ruleAt=(x,y,w,color=RULE,thick=.2)=>'<path d="M'+num(x)+' '+num(y)+'H'+num(x+w)+'" stroke="'+color+'" stroke-width="'+thick+'" fill="none"/>';
const tickAt=(x,y)=>box(x,y,4.2,4.2,.8,'#ffffff','stroke="'+GREEN+'" stroke-width=".4"');
const wordsAt=(x,y,t,size,face='sans',fill=DARK,anchor='start')=>'<text x="'+num(x)+'" y="'+num(y)+'" font-size="'+num(size)+'"'+(anchor==='start'?'':' text-anchor="'+anchor+'"')+(face==='bold'?' font-weight="700"':face==='serif'?' font-family="Georgia,Times,serif"':'')+' fill="'+fill+'">'+escapeText(t)+'</text>';
// **bold** and ^^red^^ marks, broken into lines of the given width.
function breakLines(text,width,size,face='sans'){
 const lines=[[]];let x=0,mode={face,fill:null},glue=false;const space=textWidth(' ',size,face);
 for(const part of text.split(/(\*\*|\^\^|\s+)/)){
  if(!part)continue;
  if(part==='**'){mode={...mode,face:mode.face==='bold'?face:'bold'};continue}
  if(part==='^^'){mode=mode.fill?{face,fill:null}:{face:'bold',fill:'#c22a18'};continue}
  if(/^\s+$/.test(part)){glue=false;continue}
  const w=textWidth(part,size,mode.face),gap=lines[lines.length-1].length&&!glue?space:0;
  if(gap&&x+gap+w>width){lines.push([]);x=0}else x+=gap;
  lines[lines.length-1].push({x,t:part,...mode});x+=w;glue=true;
 }
 return lines;
}
function para(text,width,{size=4,lead=1.42,face='sans',fill=DARK}={}){
 const lines=breakLines(text,width,size,face),step=size*lead;
 return {h:lines.length*step,at:(x,y)=>lines.map((l,i)=>{
  // Words with one look are written as one run, so text can be copied from the PDF.
  const runs=[];for(const w of l){const last=runs[runs.length-1];if(last&&last.face===w.face&&last.fill===w.fill){const gap=w.x-last.x-textWidth(last.t,size,last.face);last.t+=(gap>.01?' ':'')+w.t}else runs.push({...w})}
  return runs.map(r=>wordsAt(x+r.x,y+i*step+size*(lead/2+.35),r.t,size,r.face,r.fill||fill)).join('');
 }).join('')};
}
const gapOf=h=>({h,at:()=>''});
const stack=list=>({h:list.reduce((a,b)=>a+b.h,0),at:(x,y)=>{let t=y;return list.map(b=>{const s=b.at(x,t);t+=b.h;return s}).join('')}});
const padded=(b,{l=0,t=0,r=0,b:foot=0,w=0,fill='',round=3})=>({h:b.h+t+foot,at:(x,y)=>(fill?box(x,y,w,b.h+t+foot,round,fill):'')+b.at(x+l,y+t)});
const heading=t=>({h:13.5,at:(x,y)=>wordsAt(x,y+8.6,t,8.5,'serif')});
const smallHead=t=>({h:9.5,at:(x,y)=>wordsAt(x,y+6.6,t,5.4,'serif')});
const note=(text,w)=>{const p=para(text,w-10);return padded(p,{l:5,t:3.5,b:3.5,w,fill:'#e6eee3'})};
const ticked=(text,w,size=4)=>{const p=para(text,w-7,{size});return {h:p.h+1.6,at:(x,y)=>tickAt(x,y+.8+size*.71-2.1)+p.at(x+7,y+.8)}};
// Side by side; every column starts at the top.
const columns=(list,offsets)=>({h:Math.max(0,...list.map(b=>b.h)),at:(x,y)=>list.map((b,i)=>b.at(x+offsets[i],y)).join('')});
// Drawings and pictures scaled into a box.
const fitSvg=(svg,x,y,w,h)=>svg?svg.replace(/ class="[^"]*"/,'').replace('<svg','<svg x="'+num(x)+'" y="'+num(y)+'" width="'+num(w)+'" height="'+num(h)+'"'):'';
function photoAt(p,x,y,w,h){
 if(!p)return '';
 const k=Math.min(w/p.ratio,h),W=k*p.ratio,X=x+(w-W)/2,Y=y+(h-k)/2,r=Math.min(3.7,.05*W+1);
 return '<image href="'+p.url+'" x="'+num(X)+'" y="'+num(Y)+'" width="'+num(W)+'" height="'+num(k)+'"/>'+p.tags.map(t=>'<circle cx="'+num(X+t.x*W)+'" cy="'+num(Y+t.y*k)+'" r="'+num(r)+'" fill="#fffef8" stroke="#173f35" stroke-width=".3"/>'+wordsAt(X+t.x*W,Y+t.y*k+r*.48,t.letter,r*1.35,'bold',DARK,'middle')).join('');
}

// ---- Pages before the steps -------------------------------------------------
function coverPage(g){
 const facts=[['Finished size',inCm(g.size),inInches(g.size)],['Level',g.level],['Pieces to cut',g.cuts],['Seams to sew',g.seams]],w=COLUMN;
 const title=para(g.title+' plush',w,{size:14,lead:1.1,face:'serif'});
 return stack([gapOf(4),para('Sewing guide',w,{size:4.4,fill:SOFT}),title,gapOf(3),{h:148-title.h,at:(x,y)=>photoAt(g.hero,x,y,w,146-title.h)},gapOf(4),
  {h:25,at:(x,y)=>ruleAt(x,y,w,GREEN,.4)+ruleAt(x,y+21,w,GREEN,.4)+facts.map(([k,v,more],i)=>{const X=x+i*w/4+(i?4:0);return (i?'<path d="M'+num(X-4)+' '+num(y+4)+'v13" stroke="'+RULE+'" stroke-width=".2" fill="none"/>':'')+wordsAt(X,y+7,k,3.4,'sans',SOFT)+wordsAt(X,y+15,v,6.4,'serif')+(more?wordsAt(X+textWidth(v,6.4,'serif')+2,y+15,more,4.2,'sans',SOFT):'')}).join('')},gapOf(5),
  note('**Print at 100% or “Actual size”**, never “Fit to page”. Then measure the square on the first pattern page. It must be 5 cm wide.',w)]);
}
function shoppingPages(g){
 const s=g.shopping,half=(COLUMN-6)/2,cell=f=>{const t=stack([para('**'+f.word+'**',half-15),para('at least '+f.w/10+' × '+f.h/10+' cm ('+inInches(f.w).replace(' in','')+' × '+inInches(f.h)+')',half-15,{size:3.7,lead:1.35}),para('for '+listed(f.letters),half-15,{size:3.5,lead:1.35,fill:SOFT})]);return {h:Math.max(14,t.h)+3,at:(x,y)=>box(x,y+.6,11,11,2,f.hex,'stroke="#173f35" stroke-width=".3"')+t.at(x+15,y)}};
 const cells=s.fabrics.map(cell),rows=[];for(let i=0;i<cells.length;i+=2)rows.push(columns(cells.slice(i,i+2),[0,half+6]));
 const ticks=(list,two)=>{if(!two)return stack(list.map(t=>ticked(t,COLUMN)));const n=Math.ceil(list.length/2);return columns([stack(list.slice(0,n).map(t=>ticked(t,half))),stack(list.slice(n).map(t=>ticked(t,half)))],[0,half+6])};
 return [heading('What you need'),smallHead('Fabric'),...rows,para('First plush? Choose **fleece**. It doesn’t fray, and small mistakes hardly show. Short minky is softer but slides around, so use more pins.',COLUMN),gapOf(3),
  smallHead('Filling and thread'),ticks(['Polyester stuffing, about '+s.stuffing,'Sewing thread close to your fabric colors','Strong thread for closing openings by hand',...(s.thread.length?['Embroidery thread: '+listed(s.thread)]:[]),...(s.felt.length?['Small pieces of felt: '+listed(s.felt)]:[])]),gapOf(3),
  smallHead('Tools'),ticks(['Sewing machine (or backstitch by hand)','Hand-sewing needle','Pins or sewing clips','Fabric scissors','Paper scissors','Washable fabric pen','Chopstick or blunt pencil for turning','Ruler'],true),gapOf(4),
  note('**For a baby or small child:** embroider the eyes or use felt. Don’t use buttons or beads, because they can come off and be swallowed.',COLUMN)];
}
function wordsPage(g){
 const half=(COLUMN-8)/2,cells=Object.values(WORDS).map(([name,text,svg])=>{const p=para('**'+name+'**',half),q=para(text.replace('The strip',g.gap?'The '+num(g.gap)+' mm strip':'The strip'),half,{size:3.8,lead:1.38});return {h:36+p.h+q.h+5,at:(x,y)=>box(x,y,half,34,3,'#f6f5ee')+fitSvg(svg,x+3,y+2,half-6,30)+p.at(x,y+35.5)+q.at(x,y+35.5+p.h)}}),rows=[];
 for(let i=0;i<cells.length;i+=2)rows.push(columns(cells.slice(i,i+2),[0,half+8]));
 return [heading('Eight things to know first'),...rows];
}
function cutPages(g,step){
 const caption=m=>'**'+capital(m.word)+(m.pair?'** (make '+m.make+')':'**')+', front and back',view=(m,size,w)=>({h:size+8,at:(x,y)=>{const left=x+(w-2*size-3)/2;return photoAt(m.views[0],left,y,size,size)+photoAt(m.views[1],left+size+3,y,size,size)+(()=>{const t=caption(m).replace(/\*\*/g,'');return wordsAt(x+w/2,y+size+5,t,3.7,'sans',DARK,'middle')})()}});
 const main=g.maps.filter(m=>m.body),others=g.maps.filter(m=>!m.body),many=step.pieces.length>8,n=many?5:4,w=(COLUMN-(n-1)*3)/n,h=many?16:23,inset=many?17:21;
 const thumb=p=>({h:h+2,at:(x,y)=>tickAt(x,y+h/2-2.1)+fitSvg(p.svg,x+5.5,y,many?10:14,h)+wordsAt(x+inset,y+h/2-2.4,p.letter,4.2,'bold')+wordsAt(x+inset,y+h/2+1.6,'cut '+p.copies+(p.copies===2&&!many?' (left, right)':''),3.2)+wordsAt(x+inset,y+h/2+5.4,p.cloth,3.2,'sans',SOFT)}),cells=[];
 for(let i=0;i<step.pieces.length;i+=n)cells.push(columns(step.pieces.slice(i,i+n).map(thumb),[0,1,2,3,4].slice(0,n).map(k=>k*(w+3))));
 // The pictures shrink until the page holds everything.
 let blocks;
 for(const [big,small] of [[78,38],[64,34],[52,30],[44,26]]){
  const rows=main.map(m=>view(m,big,COLUMN)),each=others.length>4?3:2,cell=(COLUMN-(each-1)*4)/each,size=Math.min(small,(cell-3)/2);
  for(let i=0;i<others.length;i+=each)rows.push(columns(others.slice(i,i+each).map(m=>view(m,size,cell)),[0,cell+4,2*cell+8]));
  blocks=[heading(step.title),para('This is where each piece ends up. The letters match the pattern pages.',COLUMN),gapOf(2),...rows,gapOf(1),...step.text.map(t=>ticked(t,COLUMN)),gapOf(3),{h:4,at:(x,y)=>ruleAt(x,y,COLUMN)},...cells];
  if(stack(blocks).h<=TALL)break;
 }
 return blocks;
}

// ---- Steps --------------------------------------------------------------------
const numberDot=(n,x,y)=>'<circle cx="'+num(x+3.6)+'" cy="'+num(y+3.6)+'" r="3.6" fill="'+GREEN+'"/>'+wordsAt(x+3.6,y+4.95,n,3.8,'bold','#ffffff','middle');
function stepHead(s,width){
 const t=para('**'+s.title+'**',width-17,{size:4.5,lead:1.3});
 return {h:Math.max(9,t.h+2.6),at:(x,y)=>tickAt(x,y+1.5)+numberDot(s.number,x+6.5,y)+t.at(x+16.5,y+.65)};
}
function stepCard(s){
 const text=w=>s.text.flatMap(t=>[para(t,w,{size:3.8}),gapOf(1.1)]);
 let body,h;
 if(s.kind==='details'){
  const items=[...s.details.map(d=>({icon:d.icon,text:'**'+d.tag+' '+d.name+(d.count>1?' ×'+d.count:'')+'**'+(!d.face&&d.size<15?' (optional)':'')+' on '+listed(d.on)+': '+d.text[0].toLowerCase()+d.text.slice(1)})),...s.trims.map(t=>({hex:t.hex,text:t.text}))].map(i=>{const p=para(i.text,COLUMN-20,{size:3.8});return {h:Math.max(12,p.h)+2,at:(x,y)=>(i.icon?fitSvg(i.icon,x+1,y+.5,14,11):'<circle cx="'+num(x+8)+'" cy="'+num(y+6)+'" r="4.4" fill="'+i.hex+'" stroke="#5b4a3a" stroke-width=".3"/>')+p.at(x+19,y+Math.max(0,(12-p.h)/2))}});
  return [stack([{h:3.5,at:(x,y)=>ruleAt(x,y,COLUMN)},stepHead(s,COLUMN),...text(COLUMN)]),...items,gapOf(3)];
 }
 const wide=s.kind==='attach',tw=wide?112:64,pics=wide?[[s.pic,120,68]]:[[s.kind==='turn'?WORDS[s.art][2]:s.flat,68,64],[s.pic,136,54]],stop=s.stop&&(()=>{const p=para('**Stop!** '+s.stop,tw-6,{size:3.8});return padded(p,{l:3,t:2,b:2,w:tw,fill:'#fbe9c6',round:2})})();
 body=stack([stepHead(s,tw),...text(tw),...(stop?[gapOf(1),stop]:[])]);h=Math.max(46,body.h)+5;
 return [{h,at:(x,y)=>ruleAt(x,y,COLUMN)+body.at(x,y+2.5+Math.max(0,(h-5-body.h)/2))+pics.map(([p,X,w])=>typeof p==='string'?(s.kind==='turn'?fitSvg(p,x+X+6,y+h/2-16,w-12,32):fitSvg(p,x+X,y+h/2-21.5,w,43)):photoAt(p,x+X,y+h/2-23,w,46)).join('')}];
}
function stepBlocks(g){
 const out=[];
 for(const s of g.steps){
  if(s.kind==='cut')continue;
  // Headings stay on the page of the step they introduce.
  const lead=[...(s.section?[gapOf(out.length?4:0),heading(s.section)]:[]),...(s.note?[para(s.note,COLUMN),gapOf(2)]:[])];
  if(s.teach){
   const w=COLUMN,list=['1. Put the two pieces together with their **right sides touching**.','2. Match the ^^red edges^^ in the picture, then the notches. Pin.','3. Sew along the dashed line, with a few stitches back at each end.'].map(t=>para(t,w-10,{size:3.8}));
   lead.push(padded(stack([para('**Every seam works the same way**',w-10),...list]),{l:5,t:3,b:3,w,fill:'#e6eee3'}),gapOf(3));
  }
  const [first,...rest]=stepCard(s);
  out.push(lead.length?stack([...lead,first]):first,...rest);
 }
 const half=(COLUMN-6)/2;
 out.push(stack([gapOf(5),padded(stack([para('**Before you give it a hug**',COLUMN-10),...CHECKS.map(t=>ticked(t,COLUMN-10,3.8))]),{l:5,t:3,b:3,w:COLUMN,fill:'#e6eee3'}),gapOf(3),smallHead('If something goes wrong'),columns(FIXES.map(([t,x])=>stack([para('**'+t+'**',half*2/3-3,{size:3.8}),para(x,half*2/3-3,{size:3.8})])),[0,half*2/3+4,half*4/3+8])]));
 return out;
}

// ---- Pattern pages --------------------------------------------------------------
const turned=t=>({w:t.h,h:t.w,letter:t.letter,body:(x,y)=>'<g transform="translate('+num(x+t.h)+' '+num(y)+') rotate(90)">'+t.body(0,0)+'</g>'});
// Fills pages from the top left; every piece goes to the first shelf with room.
function fillPages(items,space=4){
 const pages=[],put=(page,row,it)=>{page.items.push({...it,x:row.x,y:row.y});row.x+=it.w+space};
 for(const it of items.map(t=>t.w<=COLUMN&&t.h<=PATTERN?t:turned(t)).sort((a,b)=>b.h-a.h)){
  let done=false;
  for(const page of pages){
   const row=page.rows.find(r=>r.x+it.w<=COLUMN&&it.h<=r.h);
   if(row){put(page,row,it);done=true;break}
   if(page.used+it.h<=PATTERN){const r={x:0,y:page.used,h:it.h};page.rows.push(r);page.used+=it.h+space;put(page,r,it);done=true;break}
  }
  if(!done){const r={x:0,y:0,h:it.h},page={rows:[r],used:it.h+space,items:[]};pages.push(page);put(page,r,it)}
 }
 return pages;
}
// A piece larger than the page is printed in parts that share a taping line.
const SHARE=10;
function tilePiece(t){
 const X=COLUMN-SHARE,Y=PATTERN-SHARE,touches=(e,x,y)=>e.some(([a,b])=>a>x+1&&a<x+COLUMN-1&&b>y+1&&b<y+PATTERN-1)||insideLoop(x+COLUMN/2,y+PATTERN/2,e);let best=null;
 // Try both directions and slide the sheets to use as few as possible.
 for(const [it,edge] of [[t,t.edge],[turned(t),t.edge.map(([a,b])=>[t.h-b,a])]]){
  const nx=Math.max(1,Math.ceil((it.w-SHARE)/X)),ny=Math.max(1,Math.ceil((it.h-SHARE)/Y)),spare=[nx*X+SHARE-it.w,ny*Y+SHARE-it.h];
  for(const a of [0,.25,.5,.75,1])for(const b of [0,.25,.5,.75,1]){
   const x0=-a*spare[0],y0=-b*spare[1],cells=[];
   for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(touches(edge,x0+i*X,y0+j*Y))cells.push([i,j]);
   if(!best||cells.length<best.cells.length)best={it,x0,y0,cells};
  }
 }
 const {it,x0,y0,cells}=best,name=(i,j)=>{const k=cells.findIndex(c=>c[0]===i&&c[1]===j);return k<0?'':t.letter+(k+1)};
 return cells.map(([i,j])=>{
  const marks=[],m=SHARE/2,line=(x1,y1,x2,y2,other)=>{
   if(!other)return;
   marks.push('<path d="M'+num(x1)+' '+num(y1)+'L'+num(x2)+' '+num(y2)+'" stroke="#5a6fb0" stroke-width=".4" stroke-dasharray="6 2 1 2" fill="none"/>');
   for(const k of [.25,.75]){const x=x1+(x2-x1)*k,y=y1+(y2-y1)*k;marks.push('<path d="M'+num(x-2.5)+' '+num(y)+'l2.5 -2.5l2.5 2.5l-2.5 2.5Z" stroke="#5a6fb0" stroke-width=".4" fill="none"/>')}
   marks.push('<g transform="translate('+num((x1+x2)/2)+' '+num((y1+y2)/2)+')'+(x1===x2?' rotate(90)':'')+'">'+textAt(0,-1.2,3,'Tape to '+other+' on this line','fill="#40508a" stroke="#ffffff" stroke-width=".8" paint-order="stroke"')+'</g>');
  };
  line(m,0,m,PATTERN,name(i-1,j));line(COLUMN-m,0,COLUMN-m,PATTERN,name(i+1,j));line(0,m,COLUMN,m,name(i,j-1));line(0,PATTERN-m,COLUMN,PATTERN-m,name(i,j+1));
  return {tag:name(i,j),of:cells.length,body:'<svg x="0" y="0" width="'+COLUMN+'" height="'+PATTERN+'" viewBox="'+[x0+i*X,y0+j*Y,COLUMN,PATTERN].map(num).join(' ')+'">'+it.body(0,0)+'</svg>'+marks.join('')};
 });
}
const measureSquare={w:50.6,h:50.6,letter:'',body:(x,y)=>'<g transform="translate('+num(x+.3)+' '+num(y+.3)+')"><path d="M0 0h50v50h-50Z" fill="#ffffff" stroke="#173f35" stroke-width=".5"/>'+textAt(25,23,4.6,'Measure me','font-weight="700" fill="#173f35"')+textAt(25,29.5,4,'5 cm on each side','fill="#173f35"')+'</g>'};
function patternSheets(plan,settings){
 const sheets=[],square={...measureSquare};let first=true;
 plan.fabrics.forEach((f,i)=>{
  const items=[],big=[];
  for(const p of paperPieces(plan))if(p.fabric===i)for(let c=0,times=cutTimes(plan,p),each=times>2?times/2:0;c<(each?2:times);c++){
   // Paper for many copies is printed once each way and used again.
   const t={...drawTemplate(plan,p,{...settings,each},c%2===1),letter:p.letter};
   if(t.w<=COLUMN&&t.h<=PATTERN||t.h<=COLUMN&&t.w<=PATTERN)items.push(t);else big.push({...t,tag:c});
  }
  const word=capital(clothWord(plan,settings,i)||'fabric '+(i+1))+' fabric',hex=fabricHex(plan,settings,i),pages=fillPages(items);
  // The square to measure goes where it adds no page, or first on a page of its own.
  if(first){
   const spot=pages.find(p=>p.rows.some(r=>r.x+square.w<=COLUMN&&square.h<=r.h)||p.used+square.h<=PATTERN);
   const page=spot||{rows:[],used:0,items:[]},row=page.rows.find(r=>r.x+square.w<=COLUMN&&square.h<=r.h);
   page.items.push({...square,x:COLUMN-square.w,y:row?row.y:page.used});if(!row)page.used+=square.h+4;
   pages.splice(0,pages.length,page,...pages.filter(p=>p!==page));first=false;
  }
  for(const p of pages)sheets.push({word,hex,text:'',used:p.used,body:p.items.map(q=>q.body(q.x,q.y)).join('')});
  for(const t of big){const tiles=tilePiece(t);for(const q of tiles)sheets.push({word,hex,tiled:true,text:'Part '+q.tag+' of '+q.of+' · tape before cutting',body:q.body})}
 });
 const felt=drawDecorations(plan,settings);
 const pages=fillPages(felt),draw=(p,y)=>p.items.map(q=>q.body(q.x,y+q.y)).join(''),room=pages.length===1&&sheets.find(s=>!s.tiled&&s.used+10+pages[0].used<=PATTERN);
 if(room)room.body+=ruleAt(0,room.used,COLUMN)+wordsAt(0,room.used+6,'Felt shapes: cut on the line, no seam allowance',4,'bold')+draw(pages[0],room.used+10);
 else for(const p of pages)sheets.push({word:'Felt shapes',hex:'#e8e2d4',text:'Cut on the line, no seam allowance',body:draw(p,0)});
 return sheets;
}

// ---- The whole guide ---------------------------------------------------------------
function guidePages(plan,settings,guide,paperName='letter'){
 const paper=PAPERS[paperName]||PAPERS.letter,left=(paper.w-COLUMN)/2,top=paperName==='a4'?17:9,pages=[];
 const flow=blocks=>{
  let list=[],h=0;const turn=()=>{if(list.length)pages.push(stack(list).at(left,top));list=[];h=0};
  for(const b of blocks){if(h+b.h>TALL&&h)turn();if(!list.length&&!b.h)continue;list.push(b);h+=b.h}
  turn();
 };
 flow([coverPage(guide)]);flow(shoppingPages(guide));flow(wordsPage(guide));flow(cutPages(guide,guide.steps.find(s=>s.kind==='cut')));flow(stepBlocks(guide));
 const sheets=patternSheets(plan,settings),first=pages.length;
 sheets.forEach((s,i)=>{
  const title='Pattern '+(i+1)+' of '+sheets.length,at=left+textWidth(title,4.4,'bold')+5,after=at+9+textWidth(s.word,4.4,'bold')+4;
  pages.push(wordsAt(left,top+5,title,4.4,'bold')+box(at,top+.6,6.4,6.4,1.4,s.hex,'stroke="#173f35" stroke-width=".3"')+wordsAt(at+9,top+5,s.word,4.4,'bold')+(s.text?wordsAt(after,top+5,s.text,3.8,'sans',SOFT):'')+'<g transform="translate('+num(left)+' '+num(top+HEAD)+')">'+s.body+'</g>');
 });
 const foot=paper.h-6.5;
 return {paper,first,sheets:sheets.length,taped:sheets.filter(s=>s.tiled).length,pages:pages.map((body,i)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+paper.w+' '+paper.h+'" width="'+paper.w+'mm" height="'+paper.h+'mm" font-family="Helvetica,Arial,sans-serif" stroke-linejoin="round" stroke-linecap="round"><rect x="0" y="0" width="'+paper.w+'" height="'+paper.h+'" fill="#ffffff"/>'+body+wordsAt(left,foot,guide.title+' plush · Selvedge Studio',3,'sans',SOFT)+wordsAt(left+COLUMN,foot,i+1,3,'sans',SOFT,'end')+'</svg>')};
}
