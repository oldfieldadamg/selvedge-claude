// Sewing plan screen: one analysis per model, then views, fabric choices and
// the pattern sheet respond at once.
let planState=null,planWorker=null;
const planViews=['fabric','pieces','sewn','fit','original'];
const planPiece=(plan,settings,p)=>'<b>'+p.letter+'</b> '+escapeText(pieceName(plan,settings,p));
function planReset(){planWorker?.terminate();planWorker=null;planState=null}
function planYaw(){return planState?.plan?.front>0?-15:165}
function startPlan(){
 const options={tolerance:+el('planFit').value||.12,mirror:el('planMirror').value||'auto'},up=el('planUp').value;
 const id=[options.tolerance,options.mirror,up].join('|');
 if(planState?.model===current&&planState.id===id)return planState;
 planWorker?.terminate();planWorker=null;
 const same=planState?.model===current?planState:null;
 const state=planState={model:current,id,text:'Reading the model…',selected:0,step:-1,colors:same?.named||{},details:{},draft:null};
 const input={v:current.v,f:current.f,surfaces:current.surfaces,rigged:current.rigged,mirrorAxis:current.mirrorAxis,format:current.format,warnings:current.warnings,up:up&&up!=='auto'?+up:current.up};
 const finish=plan=>{
  if(state!==planState)return;
  state.plan=plan;prepareView(state);listPlan(state);
  if(!same)el('homeView').onclick();else render();
 };
 const fail=text=>{if(state===planState){state.error=text;render()}};
 const here=()=>{state.text='Planning seams… the page may pause for up to a minute.';render();setTimeout(()=>{if(state!==planState)return;try{finish(planModel(input,options))}catch(error){fail(error.message)}},60)};
 if(typeof Worker==='undefined'||location.protocol==='file:'){setTimeout(here,0);return state}
 try{
  planWorker=new Worker('planner-worker.js?v=plan7');
  planWorker.onmessage=({data})=>{
   if(state!==planState)return;
   if(data.text){state.text=data.text;el('planStatus').textContent=data.text;if(typeof easyMode==='function'&&easyMode())render();return}
   planWorker.terminate();planWorker=null;
   if(data.error)fail(data.error);else finish(data.plan);
  };
  planWorker.onerror=()=>{if(state!==planState)return;planWorker?.terminate();planWorker=null;here()};
  planWorker.postMessage({model:input,options});
 }catch{setTimeout(here,0)}
 return state;
}
// Seam lines, colors and texture coordinates for the 3D picture.
function prepareView(state){
 const {mesh,frame}=state.plan,joined=new Set(),edges=new Map();
 mesh.f.forEach((t,i)=>t.forEach((a,j)=>{const k=key(a,t[(j+1)%3]);if(!edges.has(k))edges.set(k,mesh.piece[i]);else if(edges.get(k)===mesh.piece[i])joined.add(k)}));
 for(const [a,b] of mesh.folds)joined.add(key(a,b));
 for(const [a,b] of mesh.darts)joined.delete(key(a,b));
 state.joined=joined;
 state.surfaces=mesh.src.map((s,i)=>{
  const m=s<0?null:state.plan.shape?.surfaces?.[s];
  return m?.image&&m.coords?{...m,coords:mesh.bc[i].map(b=>[0,1].map(k=>b[0]*m.coords[0][k]+b[1]*m.coords[1][k]+b[2]*m.coords[2][k]))}:m;
 });
 const old=state.plan.turned;
 state.original={v:old.v.map(p=>frame.order.map((k,j)=>(p[k]-frame.center[k])*frame.scale*(j===1?frame.parity:1))),f:old.f,surfaces:old.surfaces};
 state.sewn=mesh.sewn?{...mesh,v:mesh.sewn}:mesh;
}
function spreadPlan(state,amount){
 const {mesh}=state.plan;
 if(!amount)return mesh;
 if(state.spread?.amount===amount)return state.spread.mesh;
 const home=mesh.centers[0].center,moves=mesh.centers.map(({center},i)=>{
  if(!i||mesh.centers[i].part===0)return [0,0,0];
  const d=sub(center,home),l=len(d)||1;return d.map(x=>x*amount*.55+x/l*amount*16);
 }),v=mesh.v.slice();
 mesh.f.forEach((t,i)=>{for(const k of t)v[k]=mesh.v[k].map((x,j)=>x+moves[mesh.part[i]][j])});
 state.spread={amount,mesh:{...mesh,v}};
 return state.spread.mesh;
}
const pieceTints=['#e8867c','#7fb8e6','#8fce9a','#f2c66d','#b99be0','#74cbc8','#e39ccb','#b6c26b','#d6a37a','#9aa7c7','#c98f8f','#6fae8c'];
// Pale where cloth lies flat, warmer where it must stretch or ease.
function fitColor(x){
 const t=Math.min(1,Math.abs(x)/.3),a=[244,240,226],b=t<.5?[240,190,90]:[198,60,40],from=t<.5?a:[240,190,90],q=t<.5?2*t:2*t-1;
 return hexColor(from.map((v,k)=>v+q*(b[k]-v)));
}
function planSettings(state){
 const read=id=>el(id).valueAsNumber,size=read('size'),gap=read('gap'),width=read('fabricWidth'),height=read('fabricLength');
 if(!(size>=1&&size<=2000))throw Error('Set the finished size between 1 and 2,000 mm.');
 if(!(width>=40&&width<=20000&&height>=40&&height<=20000&&gap>=0&&gap<=25))throw Error('Check fabric size and allowance.');
 return {size,gap,width,height,fabric:el('planSheet').value||'all',pairs:!el('planTemplates').checked,colors:state.colors,details:state.details};
}
function drawPlan(){
 const state=startPlan(),{plan}=state;
 el('title').textContent=name;
 const look={hideEdges:true,pitch:+el('tilt').value,zoom:+el('zoom').value/100};
 document.body.classList.toggle('planReady',!!plan);
 if(!plan){
  el('save').disabled=true;pattern='';
  el('planStatus').textContent=state.error||state.text;
  el('preview').innerHTML='';el('summary').textContent='';el('msg').textContent='';
  paintModel(el('model'),centered(current),current.f.map(()=>blank),{joined:new Set()},new Set(),+el('rotation').value,false,{...look,surfaces:current.surfaces});
  return;
 }
 const settings=planSettings(state),{mesh}=plan,view=state.view||'fabric',chosen=plan.pieces[state.selected];
 for(const v of planViews)el(v+'View').setAttribute('aria-pressed',v===view);
 el('fitKey').hidden=view!=='fit';
 if(view==='original')paintModel(el('model'),state.original,state.original.f.map(()=>blank),{joined:new Set()},new Set(),+el('rotation').value,false,{...look,surfaces:state.original.surfaces});
 else{
  const hex=plan.fabrics.map((_,i)=>fabricHex(plan,settings,i)),cloth=plan.pieces.map(p=>hex[p.fabric]);
  const marked=mesh.detail.map(d=>d>=0&&plan.details[d].used&&detailUse(plan,settings,d)!=='skip');
  const colors=mesh.piece.map((p,i)=>mesh.trim[i]>=0?plan.trims[mesh.trim[i]].color:view==='fit'?fitColor(mesh.strain[i]):p<0?blank:view==='pieces'?pieceTints[paperOf(plan,p)%pieceTints.length]:marked[i]?plan.palette[plan.details[mesh.detail[i]].colors[0]]?.hex||cloth[p]:cloth[p]);
  const surfaces=view==='fabric'||view==='sewn'?marked.map((on,i)=>on?state.surfaces[i]:null):null;
  const step=plan.steps[state.step],focus=new Set();
  mesh.piece.forEach((p,i)=>{const own=plan.pieces[p]?.part;if(step?.part!=null?own!=null&&(own===step.part||plan.parts[own].twin===step.part):paperOf(plan,p)===paperOf(plan,state.selected)&&state.touched)focus.add(i)});
  paintModel(el('model'),view==='sewn'?state.sewn:spreadPlan(state,+el('planSpread').value/100),colors,{joined:state.joined},new Set(),+el('rotation').value,false,
   {...look,hideEdges:false,surfaces,focus,pick:i=>pickPlanPiece(mesh.piece[i])});
 }
 const advice=sizeAdvice(plan,settings.size),templates=paperPieces(plan).length,cuts=plan.pieces.reduce((n,p)=>n+p.copies,0);
 el('planStatus').textContent=templates+' pattern pieces, '+cuts+' to cut, from '+plan.fabrics.length+' fabric'+(plan.fabrics.length>1?'s':'')+(plan.mirror.axis<0?'':' · left and right match');
 el('planSize').hidden=!advice.small.length;
 el('planSizeText').textContent=advice.small.length?'At '+settings.size+' mm, '+(advice.small.length>6?advice.small.length+' pieces are':advice.small.length>1?'pieces '+advice.small.join(', ')+' are':'piece '+advice.small[0]+' is')+' narrower than 12 mm'+(advice.suggested>settings.size?' and hard to machine sew.':'. Sew '+(advice.small.length>1?'them':'it')+' by hand, or choose a larger finished size.'):'';
 el('planResize').hidden=advice.suggested<=settings.size;
 el('planResize').textContent='Use '+advice.suggested+' mm';state.suggested=advice.suggested;
 const cutsOf=p=>cutTimes(plan,p.like!=null?plan.pieces[p.like]:p),mm=x=>(x*settings.size/100).toFixed(1),seams=[...new Set(chosen.shape.lines.filter(l=>l.seam).map(l=>l.seam))];
 el('planPiece').innerHTML=planPiece(plan,settings,chosen)+' · cut '+cutsOf(chosen)+(cutsOf(chosen)>2?' (half of them mirrored)':cutsOf(chosen)>1?' (mirrored pair)':'')+' in '+escapeText(fabricName(plan,chosen.fabric))+'<br>Sewn along seam'+(seams.length>1?'s ':' ')+seams.join(', ')+'. Cloth gives up to '+Math.round(100*chosen.peak)+'% at its tightest spot.';
 const id=JSON.stringify(settings);
 if(state.draft!==id){
  state.draft=id;state.sheet=draftSheet(plan,settings);refreshDetails(state,settings);
  el('preview').setAttribute('viewBox',previewBox(state.sheet,settings));el('preview').innerHTML=state.sheet.body;
  el('planSeams').innerHTML='<tr><th>Seam</th><th>Pieces</th><th>Lengths, mm</th><th>Difference</th></tr>'+plan.seams.map(s=>{
   const [a,b]=s.sides,own=!b;return '<tr><td>'+s.id+'</td><td>'+plan.pieces[a.piece].letter+' + '+plan.pieces[(b||a).piece].letter+'</td><td>'+mm(a.length)+' / '+mm((b||a).length)+'</td><td>'+(own?'mirror copy':mm(Math.abs(a.length-b.length)))+'</td></tr>'}).join('');
 }
 el('preview').querySelectorAll?.('[data-piece]').forEach(g=>g.classList.toggle('chosen',!!state.touched&&+g.dataset.piece===paperOf(plan,state.selected)));
 const {sheet}=state,bad=sheet.sections.filter(s=>!s.fits),need=[Math.max(0,...sheet.sections.map(s=>s.wide)),Math.max(0,...sheet.sections.map(s=>s.used))];
 el('summary').innerHTML=sheet.sections.map(s=>escapeText(s.title.split(' · ').slice(0,2).join(' · '))+': '+settings.width+' × '+s.used+' mm').join('<br>');
 el('msg').textContent=bad.length?'These pieces need fabric of at least '+Math.max(need[0],settings.width)+' × '+need[1]+' mm. Change the fabric size or the finished size.':'';
 pattern=bad.length?'':sheet.source;
 el('save').disabled=!!bad.length;
}
// The screen view trims unused cloth; the file keeps the full fabric width.
function previewBox(sheet,settings){
 const box=sheet.box.split(' ').map(Number),used=Math.max(175,...sheet.sections.map(s=>s.reach));
 return [box[0],box[1],Math.min(box[2],used),box[3]].map(num).join(' ');
}
const fabricName=(plan,i)=>'fabric '+(i+1)+' ('+(clothWord(plan,planState,i)||'color not in file')+')';
function centered(model){
 const c=[0,1,2].map(k=>{const a=model.v.map(p=>p[k]);return (Math.max(...a)+Math.min(...a))/2});
 return {v:model.v.map(p=>sub(p,c)),f:model.f};
}
function detailIcon(plan,d){
 let best=null;
 for(const id of d.pieces)for(const m of plan.pieces[id].shape.marks)if(m.detail===d.id)for(const l of m.loops)if(!best||Math.abs(loopArea(l))>Math.abs(loopArea(best.l)))best={l,m};
 if(!best)return '';
 const xs=best.l.map(p=>p[0]),ys=best.l.map(p=>p[1]),x=Math.min(...xs)-.5,y=Math.min(...ys)-.5,w=Math.max(...xs)-x+.5,h=Math.max(...ys)-y+.5;
 return '<svg class="mark" viewBox="'+[x,y,w,h].map(num).join(' ')+'"><path d="'+pathOf([best.l])+'" fill="'+(plan.palette[d.colors[0]]?.hex||'#6b5a4a')+'" stroke="#5b4a3a" stroke-width=".2"/>'+best.m.layers.map(l=>'<path d="'+pathOf(l.loops)+'" fill="'+plan.palette[l.color].hex+'" fill-rule="evenodd"/>').join('')+'</svg>';
}
// Lists that depend on the plan but not on size or view.
function listPlan(state){
 const {plan}=state,cut=state.model.reduced,shown=cut?[{level:'info',text:'Simplified from '+cut.from.toLocaleString('en-US')+' to '+cut.to.toLocaleString('en-US')+' triangles when opened, with the original colors.'},...plan.notes]:plan.notes;
 el('planNotes').innerHTML=shown.map(n=>'<li class="'+n.level+'">'+escapeText(n.text)+'</li>').join('');
 el('planFabrics').innerHTML=plan.fabrics.map((f,i)=>'<label class="swatch"><input type="color" data-fabric="'+i+'" value="'+(state.colors[i]||f.hex)+'"> Fabric '+(i+1)+' · '+'<span data-word="'+i+'">'+(clothWord(plan,state,i)||'choose a color')+'</span></label>').join('');
 const used=plan.details.filter(d=>d.used),choice=(d,now)=>'<select data-detail="'+d.id+'" aria-label="'+detailName(d)+' '+detailTag(plan,d.id)+'">'+[['','Auto'],['applique','Appliqué'],['embroider','Embroider'],['skip','Leave out']].map(([v,t])=>'<option value="'+v+'"'+(v===now?' selected':'')+'>'+t+'</option>').join('')+'</select>';
 el('planDetails').innerHTML=used.map(d=>'<li>'+detailIcon(plan,d)+'<span><b>'+detailName(d)+(d.count>1?' ×'+d.count:'')+'</b> · '+detailTag(plan,d.id)+' on '+[...new Set(d.pieces.map(i=>plan.pieces[i].letter))].join(', ')+'<small data-why="'+d.id+'"></small></span>'+choice(d,state.details[d.id]||'')+'</li>').join('')+
  plan.trims.map(t=>'<li><svg class="mark" viewBox="-4 -4 8 8"><circle r="3" fill="'+t.color+'" stroke="#5b4a3a" stroke-width=".3"/></svg><span>'+escapeText(t.word)+' trim ×'+t.count+' on '+plan.pieces.filter(p=>t.pieces.includes(p.id)).map(p=>p.letter).join(', ')+'. Felt template on the sheet.</span></li>').join('');
 el('planSheet').innerHTML='<option value="all">All fabrics, one after another</option>'+plan.fabrics.map((f,i)=>'<option value="'+i+'">Fabric '+(i+1)+' only</option>').join('')+'<option value="trim">Appliqué and felt only</option>';
 el('planSteps').innerHTML=plan.steps.map((s,i)=>'<li><button data-step="'+i+'"></button><div data-work="'+i+'"></div></li>').join('');
}
// Suggestions follow the finished size until a choice is made by hand.
function refreshDetails(state,settings){
 const {plan}=state,find=q=>el('planDetails').querySelector?.(q);
 for(const d of plan.details){
  if(!d.used)continue;
  const auto=find('[data-detail="'+d.id+'"] option'),why=find('[data-why="'+d.id+'"]');
  if(auto)auto.textContent='Auto: '+USE_WORDS[judgeDetail(plan,d.id,settings.size).use];
  if(why)why.textContent=detailReason(plan,settings,d.id);
 }
 plan.steps.forEach((step,i)=>{
  const title=el('planSteps').querySelector?.('[data-step="'+i+'"]'),work=el('planSteps').querySelector?.('[data-work="'+i+'"]');
  if(title)title.textContent=stepTitle(plan,settings,step);
  if(work)work.innerHTML=stepLines(plan,settings,step).map(l=>'<p>'+escapeText(l)+'</p>').join('');
 });
}
function pickPlanPiece(id){
 if(id==null||+id<0||!planState?.plan)return;
 planState.selected=+id;planState.touched=true;planState.step=-1;render();
}
function bindPlan(){
 for(const v of planViews)el(v+'View').onclick=()=>{if(planState){planState.view=v;render()}};
 for(const id of ['planFit','planMirror','planUp','planSheet','planTemplates'])el(id).onchange=render;
 el('planSpread').oninput=queuePreview;
 el('planResize').onclick=()=>{el('size').value=planState.suggested;render()};
 el('planFabrics').oninput=e=>{const i=e.target.dataset.fabric;if(i!=null){planState.colors={...planState.colors,[i]:e.target.value};el('planFabrics').querySelector('[data-word="'+i+'"]').textContent=clothWord(planState.plan,planState,+i)||'choose a color';queuePreview()}};
 el('planDetails').onchange=e=>{const i=e.target.dataset.detail;if(i!=null){const {[i]:_,...rest}=planState.details;planState.details=e.target.value?{...rest,[i]:e.target.value}:rest;render()}};
 el('planSteps').onclick=e=>{
  const button=e.target.closest('[data-step]');if(!button)return;
  const i=+button.dataset.step;planState.step=planState.step===i?-1:i;
  for(const b of el('planSteps').querySelectorAll('[data-step]'))b.setAttribute('aria-pressed',+b.dataset.step===planState.step);
  render();
 };
}
