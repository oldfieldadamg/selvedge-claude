// Planning in the background, and the advanced page: views, fabric choices and
// the pattern sheet respond at once to every change.
// One plan per set of choices, kept while the model is open, so going back to an
// earlier choice is instant. Plans are made in background workers: the one on
// screen first, then the other levels, so people can compare them.
let planState=null;
const planning={states:new Map(),workers:[],all:false,wishes:[],colors:new Map(),details:[],input:null,task:0,soft:new Map()};
const planViews=['fabric','pieces','sewn','fit','original'];
const planPiece=(plan,settings,p)=>'<b>'+p.letter+'</b> '+escapeText(pieceName(plan,settings,p));
function planReset(){
 for(const w of planning.workers)w.terminate();
 Object.assign(planning,{states:new Map(),workers:[],all:false,wishes:[],colors:new Map(),details:[],input:null,last:null,shown:false,soft:new Map()});planState=null;
}
function planYaw(){return planState?.plan?.front>0?-15:165}
// The way up in use: chosen, given by the file, or guessed.
const upChosen=()=>{const v=el('planUp').value;return v&&v!=='auto'?+v:wayUp(current)};
function planChoice(level=el('level').value||'medium'){
 const cloth=clothNamed(el('cloth').value).fit,mirror=el('planMirror').value||'auto',up=upChosen(),wishes=planning.wishes;
 return {id:JSON.stringify([level,cloth,mirror,up,wishes]),up,level,options:{level,cloth:el('cloth').value||'fleece',mirror,...(wishes.length?{wishes}:{})}};
}
const softKey=(up,{level,mirror})=>[level,up,mirror].join();
function planFor(level){
 const {id,up,options}=planChoice(level);let state=planning.states.get(id);
 if(!state){
  state={model:current,id,up,options,text:'Reading the model…',selected:0,step:-1,colors:{},details:{},draft:null,tried:[],running:new Map(),only:planning.wishes.length?planning.soft.get(softKey(up,options))??null:null};
  planning.states.set(id,state);
 }
 return state;
}
function startPlan(){
 if(planState?.model===current&&planState.id===planChoice().id)return planState;
 planState=planFor();queueMicrotask(pumpPlans);
 // A plan made earlier is dressed in today's colors.
 if(planState.plan){dressPlan(planState);planState.draft=null;listPlan(planState);planning.last=planState}
 return planState;
}
// The softness still to try; a plan with wishes stays as soft as the one without.
const nextFor=state=>nextSoft(state.options.level,state.tried,state.only);
const planLevels=()=>Object.keys(LEVELS).map(level=>({level,state:planning.states.get(planChoice(level).id)}));
const noWorkers=()=>typeof Worker==='undefined'||location.protocol==='file:'||planning.broken;
// Two attempts at a time on small machines, three on larger ones.
const workerLimit=()=>{const n=navigator.hardwareConcurrency||2;return n<3||navigator.deviceMemory<3?1:n<5?2:3};
// What is worth doing now, most urgent first. The softer attempt often turns out
// to be needed, so it is started early when there is a worker to spare.
function planTasks(){
 const tasks=[],add=(state,soften,rank)=>{if(soften!=null)tasks.push({state,soften,rank})},busy=state=>!state.plan&&!state.error;
 if(planState&&busy(planState)){
  const need=nextFor(planState);add(planState,need,0);
  if(!planState.tried.length&&planState.only==null)add(planState,levelNamed(planState.options.level).soft.filter(x=>x!==need&&x<9)[0],1);
 }
 if(planning.all)for(const {level} of planLevels()){const state=planFor(level);if(state!==planState&&busy(state))add(state,nextFor(state),2)}
 return tasks;
}
function pumpPlans(){
 if(!planState)return;
 if(noWorkers()){planHere(planState);return}
 const tasks=planTasks(),wanted=t=>tasks.some(q=>q.state===t.state&&q.soften===t.soften);
 // Work nobody waits for any more makes room.
 for(const w of planning.workers.slice())if(w.task&&!wanted(w.task))dropWorker(w);
 for(const t of tasks){
  if(t.state.running.has(t.soften))continue;
  let w=planning.workers.find(w=>!w.task);
  if(!w&&planning.workers.length<workerLimit())w=hireWorker();
  if(!w){const least=planning.workers.map(w=>({w,rank:tasks.find(q=>q.state===w.task.state&&q.soften===w.task.soften)?.rank??9})).sort((a,b)=>b.rank-a.rank)[0];if(!least||least.rank<=t.rank)break;dropWorker(least.w);w=hireWorker()}
  if(!w)break;
  w.task={...t,number:++planning.task};t.state.running.set(t.soften,w);
  w.postMessage({number:w.task.number,up:t.state.up,options:t.state.options,soften:t.soften});
 }
}
function dropWorker(w){
 w.terminate();planning.workers=planning.workers.filter(x=>x!==w);if(w.task)w.task.state.running.delete(w.task.soften);
}
function hireWorker(){
 let w;try{w=new Worker('planner-worker.js?v=plan8')}catch{planning.broken=true;pumpPlans();return null}
 planning.input||={v:current.v,f:current.f,surfaces:current.surfaces,rigged:current.rigged,mirrorAxis:current.mirrorAxis,format:current.format,warnings:current.warnings};
 w.onerror=()=>{if(!planning.workers.includes(w))return;for(const x of planning.workers.slice())dropWorker(x);planning.broken=true;pumpPlans()};
 w.onmessage=({data})=>{
  const {task}=w;if(!task||data.number!==task.number)return;const {state,soften}=task;
  if(data.text){state.texts={...state.texts,[soften]:data.text};if(soften===nextFor(state))tellPlan(state,data.text);return}
  w.task=null;state.running.delete(soften);state.tried.push(data.result);
  if(nextFor(state)==null)finishPlan(state);else tellPlan(state,state.texts?.[nextFor(state)]||state.text);
  pumpPlans();
 };
 w.postMessage({model:planning.input});planning.workers.push(w);return w;
}
function tellPlan(state,text){
 state.text=text;if(state!==planState)return;
 el('planStatus').textContent=text;if(easyMode())render();
}
function finishPlan(state){
 try{state.plan=bestPlan(state.tried);if(!state.options.wishes)planning.soft.set(softKey(state.up,state.options),state.plan.soften);state.tried=[];state.texts=null;dressPlan(state);prepareView(state)}catch(error){state.plan=null;state.error=error.message}
 settleEasy();
 if(state!==planState){if(easyMode())render();return}
 answerWish(state);if(state!==planState){render();return}
 if(state.plan){planning.last=state;chosen();listPlan(state)}
 if(state.plan&&!planning.shown&&!easyMode()){planning.shown=true;el('homeView').onclick()}else render();
}
// Easy never asks for more work than Medium: then it is the same plan.
function settleEasy(){
 const [low,mid]=['easy','medium'].map(level=>planning.states.get(planChoice(level).id)),work=plan=>cutCount(plan)+sewCount(plan);
 if(!low?.plan||!mid?.plan||work(low.plan)<=work(mid.plan)||low===planState&&!['model','pattern'].includes(easy.screen))return;
 low.plan={...mid.plan,level:'easy'};dressPlan(low);prepareView(low);if(low===planState){planning.last=low;listPlan(low)}
}
// Without workers, as on a page opened from a file, only the plan on screen is made.
function planHere(state){
 if(state.plan||state.error||state.here)return;state.here=true;state.text='Planning seams… the page may pause for up to a minute.';render();
 setTimeout(()=>{if(state!==planState){state.here=false;return}try{state.tried=[{plan:planModel({...current,up:state.up},state.options),gap:0,work:0,easy:1}]}catch(error){state.tried=[{failed:error.message}]}finishPlan(state)},60);
}
// Chosen colors and details belong to places on the plush, so they follow it
// from one plan to the next.
function dressPlan(state){
 const {plan}=state,lab=h=>labColor(h.slice(1).match(/../g).map(x=>parseInt(x,16)));state.colors={};state.details={};
 plan.fabrics.forEach((f,i)=>{const near=[...planning.colors].map(([hex,to])=>({to,gap:colorGap(lab(hex),lab(f.hex))})).sort((a,b)=>a.gap-b.gap)[0];if(near?.gap<12)state.colors[i]=near.to});
 for(const d of plan.details){if(!d.used)continue;const near=planning.details.map(o=>({o,gap:len(sub(o.at,d.at))})).filter(o=>o.o.kind===d.kind).sort((a,b)=>a.gap-b.gap)[0];if(near?.gap<6)state.details[d.id]=near.o.use}
}
function chooseColor(i,hex){planState.colors={...planState.colors,[i]:hex};planning.colors.set(planState.plan.fabrics[i].hex,hex);chosen()}
function chooseDetail(ids,use){
 const {plan}=planState,next={...planState.details};
 for(const id of ids){const d=plan.details[id];if(use)next[id]=use;else delete next[id];planning.details=planning.details.filter(o=>o.kind!==d.kind||len(sub(o.at,d.at))>1);if(use)planning.details.push({kind:d.kind,at:d.at,use})}
 planState.details=next;chosen();
}
// Another model position makes places on the old one meaningless.
function chooseUp(up){el('planUp').value=String(up);planning.wishes=[];planning.details=[];chosen();render()}
function chooseCloth(name){
 const old=clothNamed(easy.cloth||'fleece').gap;easy.cloth=name;el('cloth').value=name;
 if(el('gap').valueAsNumber===old)el('gap').value=clothNamed(name).gap;
 chosen();render();
}
function chooseWishes(list){planning.wishes=list;chosen();render()}
// Tells the saved project that something changed.
const chosen=()=>{if(typeof keepProject==='function')keepProject()};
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
 return {size,gap,width,height,cloth:el('cloth').value||'fleece',fabric:el('planSheet').value||'all',pairs:!el('planTemplates').checked,colors:state.colors,details:state.details};
}
function drawPlan(){
 const state=startPlan(),{plan}=state;
 el('title').textContent=name;
 const look={hideEdges:true,pitch:+el('tilt').value,zoom:+el('zoom').value/100};
 document.body.classList.toggle('planReady',!!plan);
 el('fitKey').lastChild.textContent='Pale: lies flat. Amber: '+Math.round(15*clothNamed(el('cloth').value).fit)+'% stretch or easing, about what '+clothNamed(el('cloth').value).word.toLowerCase()+' takes well. Red: twice that, so expect wrinkles or a flatter shape there.';
 if(!plan){
  el('save').disabled=true;pattern='';
  el('planStatus').textContent=state.error||state.text;
  el('preview').innerHTML='';el('summary').textContent='';el('msg').textContent='';
  paintModel(el('model'),standing(),current.f.map(()=>blank),{...look,yaw:+el('rotation').value,shade:!current.surfaces?.some(Boolean),surfaces:current.surfaces});
  return;
 }
 const settings=planSettings(state),{mesh}=plan,view=state.view||'fabric',chosen=plan.pieces[state.selected];
 for(const v of planViews)el(v+'View').setAttribute('aria-pressed',v===view);
 el('fitKey').hidden=view!=='fit';
 if(view==='original')paintModel(el('model'),state.original,state.original.f.map(()=>blank),{...look,yaw:+el('rotation').value,shade:!state.original.surfaces?.some(Boolean),surfaces:state.original.surfaces});
 else{
  const give=clothNamed(settings.cloth).fit,hex=plan.fabrics.map((_,i)=>fabricHex(plan,settings,i)),cloth=plan.pieces.map(p=>hex[p.fabric]);
  const marked=mesh.detail.map(d=>d>=0&&plan.details[d].used&&detailUse(plan,settings,d)!=='skip');
  const colors=mesh.piece.map((p,i)=>mesh.trim[i]>=0?plan.trims[mesh.trim[i]].color:view==='fit'?fitColor(mesh.strain[i]/give):p<0?blank:view==='pieces'?pieceTints[paperOf(plan,p)%pieceTints.length]:marked[i]?plan.palette[plan.details[mesh.detail[i]].colors[0]]?.hex||cloth[p]:cloth[p]);
  const surfaces=view==='fabric'||view==='sewn'?marked.map((on,i)=>on?state.surfaces[i]:null):null;
  const step=plan.steps[state.step],focus=new Set();
  mesh.piece.forEach((p,i)=>{const own=plan.pieces[p]?.part;if(step?.part!=null?own!=null&&(own===step.part||plan.parts[own].twin===step.part):paperOf(plan,p)===paperOf(plan,state.selected)&&state.touched)focus.add(i)});
  paintModel(el('model'),view==='sewn'?state.sewn:spreadPlan(state,+el('planSpread').value/100),colors,
   {...look,joined:state.joined,yaw:+el('rotation').value,hideEdges:false,surfaces,focus,tap:({face})=>pickPlanPiece(mesh.piece[face])});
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
// The opened model the way it is read: standing on its feet, facing the viewer.
function standing(model=current,up=upChosen()){return centered({v:standUp(model.v,up),f:model.f})}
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
 for(const id of ['level','planMirror','planSheet','planTemplates'])el(id).onchange=()=>{chosen();render()};
 el('planUp').onchange=()=>chooseUp(el('planUp').value);el('cloth').onchange=()=>chooseCloth(el('cloth').value);
 el('planSpread').oninput=queuePreview;
 el('planResize').onclick=()=>{el('size').value=planState.suggested;render()};
 el('planFabrics').oninput=e=>{const i=e.target.dataset.fabric;if(i!=null){chooseColor(i,e.target.value);el('planFabrics').querySelector('[data-word="'+i+'"]').textContent=clothWord(planState.plan,planState,+i)||'choose a color';queuePreview()}};
 el('planDetails').onchange=e=>{const i=e.target.dataset.detail;if(i!=null){chooseDetail([i],e.target.value);render()}};
 el('planSteps').onclick=e=>{
  const button=e.target.closest('[data-step]');if(!button)return;
  const i=+button.dataset.step;planState.step=planState.step===i?-1:i;
  for(const b of el('planSteps').querySelectorAll('[data-step]'))b.setAttribute('aria-pressed',+b.dataset.step===planState.step);
  render();
 };
}
