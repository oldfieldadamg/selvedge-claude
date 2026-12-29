// Simple steps for people new to sewing: Model, Size, Fabric, Make, and a view
// that shows one sewing step at a time. The full page stays as Advanced tools;
// both share the model, the plan, the size and the choices made on either side.
const SAVED='selvedge-sewing';
const easy={on:false,screen:'start',error:'',guide:null,guideFor:'',building:null,sewn:false,paper:null,sewing:null,all:false,urls:[],waiting:false};
const easyScreens=['model','size','fabric','make'];
const easyMode=()=>easy.on;
const marked=t=>escapeText(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\^\^(.+?)\^\^/g,'<b class="red">$1</b>');
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const easyPlan=()=>planState&&planState.model===current?planState:null;
const easySettings=(more={})=>({size:el('size').valueAsNumber,gap:el('gap').valueAsNumber,colors:planState.colors,details:planState.details,pairs:true,...more});

// ---- Screens ---------------------------------------------------------------
function easyBar(now){
 const ready=!!easyPlan()?.plan,at=easyScreens.indexOf(now);
 return '<nav class="eSteps" aria-label="Steps">'+['Model','Size','Fabric','Make'].map((t,i)=>'<button data-go="'+(i?easyScreens[i]:'start')+'"'+(i===at?' aria-current="step"':i<at?' class="past"':'')+(i&&!ready?' disabled':'')+'><i>'+(i<at?'✓':i+1)+'</i>'+t+'</button>').join('')+'</nav>';
}
const easyFoot=()=>'<footer class="eFoot"><button class="link" data-do="advanced">Advanced tools</button><a href="source.zip" download>Open-source project</a></footer>';
const stage=(more='',extra='')=>'<div class="eStage '+more+'"><canvas id="easyModel" aria-label="3D view of the plush. Drag to turn it."></canvas><div class="eRuler" id="easyRuler" hidden><span></span></div>'+extra+'</div>';
// The planned shape, or how the flat pieces come out once sewn and stuffed.
const sewnSwitch=()=>planState?.plan?.mesh.sewn?'<button class="eSewn" data-do="sewn" aria-pressed="'+easy.sewn+'">'+(easy.sewn?'Show the design':'See it sewn')+'</button>':'';
const easyViews={
 start(){
  const saved=loadSewing(),open=easyPlan()?.plan;
  return '<div class="eBody two"><div class="lead"><h1 tabindex="-1">Turn a 3D model into a plush pattern</h1>'+stage('still')+'</div><div class="eSide"><p>You get full-size pattern pages and a picture guide for every step. No sewing experience needed.</p>'+
   (easy.error?'<p class="bad" role="alert">'+escapeText(easy.error)+'</p>':'')+
   (saved?'<button class="btn" data-do="resume">Keep sewing: '+escapeText(saved.title)+' plush, step '+Math.min(saved.at+1,saved.steps.length)+' of '+saved.steps.length+'</button>':'')+
   (open?'<button class="btn" data-go="size">Back to '+escapeText(plushName(name))+' plush</button>':'')+
   '<span class="fill"></span><label class="btn main"><input type="file" id="easyFile" multiple accept=".obj,.mtl,.stl,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,application/octet-stream"><span id="easyPick">Choose a 3D model</span></label><button class="btn" data-do="example">Try it with an avocado</button><p class="quiet">GLB files keep their colors. OBJ, STL and glTF work too. Your model stays on this device.</p></div></div>'+easyFoot();
 },
 model(){
  return easyBar('model')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">Planning your plush</h2>'+stage('waiting still')+'</div><div class="eSide"><progress id="easyMeter" max="100" value="4" aria-label="Planning"></progress><ul class="eStages" id="easyStages" aria-live="polite"></ul><p>This takes about a minute, longer on a phone. Keep this page open.</p><button class="btn" data-do="cancel">Cancel</button></div></div>';
 },
 size(){
  return easyBar('size')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">How big should it be?</h2>'+stage('',sewnSwitch())+'</div><div class="eSide"><p class="eBig" id="easySize"></p><input type="range" id="easySlide" min="10" max="40" step="1" aria-label="Finished size in centimetres"><div class="eEnds"><span>10 cm</span><span>40 cm</span></div><div id="easyAdvice"></div><p id="easyLevel"></p><span class="fill"></span><button class="btn main" data-go="fabric">Next: fabric</button></div></div>';
 },
 fabric(){
  const {plan}=planState;
  return easyBar('fabric')+'<div class="eBody two"><div class="lead wideOnly">'+stage('',sewnSwitch())+'</div><div class="eSide"><h2 tabindex="-1">Fabric to buy</h2>'+plan.fabrics.map((f,i)=>'<div class="eCloth"><input type="color" id="easyCloth'+i+'" data-cloth="'+i+'" value="'+fabricHex(plan,planState,i)+'"><p data-need="'+i+'"></p><label for="easyCloth'+i+'">Change</label></div>').join('')+
   '<p class="quiet">New to sewing? Fleece is the easiest: it doesn’t fray.</p><div id="easyDetails"></div><span class="fill"></span><button class="btn main" data-go="make">Next: make it</button></div></div>';
 },
 make(){
  const phone=window.matchMedia?.('(max-width:899px)').matches;
  return easyBar('make')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">Ready to make</h2><div class="ePages" id="easyPages"><div class="blank"></div><div class="blank"></div><div class="blank"></div></div></div><div class="eSide"><p><b>Your sewing guide</b><br><span id="easyCount" role="status">Drawing the pictures…</span></p><fieldset class="seg" aria-label="Paper size">'+[['letter','Letter paper'],['a4','A4 paper']].map(([k,t])=>'<label><input type="radio" name="paper" value="'+k+'"'+(easy.paper===k?' checked':'')+'><span>'+t+'</span></label>').join('')+'</fieldset><div id="easyMakeNote"></div><span class="fill"></span><button class="btn main" data-do="pdf" disabled>Download guide (PDF)</button><button class="btn" data-do="sew" disabled>Sew along on '+(phone?'this phone':'screen')+'</button><button class="link" data-do="svg">Download SVG for cutting machines</button></div></div>';
 },
 sew(){return easy.sewing?sewScreen():easyViews.start()}
};
function showEasy(screen,{keep=false}={}){
 const ready=!!easyPlan()?.plan;
 if(['size','fabric','make'].includes(screen)&&!ready||screen==='sew'&&!easy.sewing||screen==='model'&&!easyPlan())screen='start';
 if(screen==='model'&&ready)screen='size';
 const changed=screen!==easy.screen;easy.screen=screen;
 if(changed&&!keep)try{history.pushState({screen},'','#'+screen)}catch{/* a page shown inside another cannot change its address */}
 const root=el('easy');
 root.innerHTML='<div class="eBar">Selvedge Studio</div>'+easyViews[screen]();
 if(screen!=='start')easy.error='';
 const canvas=el('easyModel');if(canvas)bindOrbit(canvas);
 if(screen==='size'||screen==='fabric'){el('zoom').value=100;el('tilt').value=0;el('rotation').value=easyYaw()}
 window.scrollTo?.(0,0);
 if(changed)root.querySelector('h1,h2')?.focus({preventScroll:true});
 drawEasy();
 if(screen==='make')prepareGuide();
}
// The longest side is what the finished size measures.
function easyShape(){
 const {mesh}=planState.plan,range=k=>{let a=Infinity,b=-Infinity;for(const p of mesh.v){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k]}return [a,b]},r=[0,1,2].map(range),side=r.map(([a,b])=>b-a);
 return {r,longest:side.indexOf(Math.max(...side))};
}
function easyYaw(){
 const {plan}=planState,front=plan.front>0?0:180,{longest}=easyShape();
 // The side being measured is shown straight on, so the ruler is true.
 const turn=front+(easy.screen==='size'?[0,90,-15][longest]:viewTurn(plan.mesh));
 return turn>180?turn-360:turn;
}
function clothColors(plan,settings){
 const cloth=plan.pieces.map(p=>fabricHex(plan,settings,p.fabric)),on=plan.mesh.detail.map(d=>d>=0&&plan.details[d].used&&detailUse(plan,settings,d)!=='skip');
 return {colors:plan.mesh.piece.map((p,i)=>plan.mesh.trim[i]>=0?plan.trims[plan.mesh.trim[i]].color:p<0?blank:on[i]?plan.palette[plan.details[plan.mesh.detail[i]].colors[0]]?.hex||cloth[p]:cloth[p]),on};
}
// Called by render(), so sliders, dragging and planning news arrive here too.
function drawEasy(){
 const canvas=el('easyModel'),state=easyPlan();
 if(canvas?.clientWidth){
  const look={tall:canvas.clientHeight,pitch:+el('tilt').value,zoom:+el('zoom').value/100},yaw=+el('rotation').value;
  if(easy.screen==='start'){
   easy.example||=exampleModel();
   paintModel(canvas,centered(easy.example),easy.example.f.map(()=>blank),{joined:new Set()},new Set(),165,false,{...look,pitch:6,zoom:1.05,hideEdges:true,surfaces:easy.example.surfaces});
  }else if(state?.plan){
   const settings=easySettings(),{colors,on}=clothColors(state.plan,settings);
   paintModel(canvas,easy.sewn?state.sewn:state.plan.mesh,colors,{joined:state.joined},new Set(),yaw,false,{...look,surfaces:on.map((x,i)=>x?state.surfaces[i]:null)});
  }else paintModel(canvas,centered(current),current.f.map(()=>blank),{joined:new Set()},new Set(),180+viewTurn(current),false,{...look,pitch:8,hideEdges:true,surfaces:current.surfaces});
 }
 if(easy.screen==='model')drawProgress(state);
 if(easy.screen==='size'&&state?.plan)drawSize(state.plan);
 if(easy.screen==='fabric'&&state?.plan)drawFabric(state.plan);
}
function drawProgress(state){
 if(!state){showEasy('start');return}
 if(state.error){easy.error='This model couldn’t be turned into a pattern. '+state.error;planReset();showEasy('start');return}
 if(state.plan){
  const size=startSize(state.plan,el('gap').valueAsNumber);el('size').value=size;easy.guide=null;easy.sewn=false;
  showEasy('size');return;
 }
 const t=state.text||'',n=t.match(/\((\d+) of (\d+)\)/);
 // A second, simpler attempt never sends the list back to the start.
 if(/^Trying/.test(t))state.again=true;
 const at=state.again?4:/^Drawing|^Sewing/.test(t)?3:n||/^Shaping|^Planning/.test(t)?2:/^Finding/.test(t)?1:0;
 state.meter=Math.max(state.meter||0,[4,12,n?18+40*(n[1]-1)/n[2]:18,60,n?74+20*(n[1]-1)/n[2]:66][at]);el('easyMeter').value=state.meter;
 el('easyStages').innerHTML=[['Cleaning up the shape','Cleaned up the shape'],['Finding the parts',n?'Found '+count(+n[2],'part'):'Found the parts'],['Working out the pieces'+(n&&+n[2]>1?' ('+n[1]+' of '+n[2]+')':''),'Worked out the pieces'],['Drawing the pattern','Drew the pattern'],...(state.again?[['Trying a simpler shape, to save you some sewing','']]:[])].map(([doing,done],i)=>'<li class="'+(i<at?'done':i===at?'now':'')+'">'+(i<at?'✓ '+done:i===at?doing+'…':doing)+'</li>').join('');
}
function drawSize(plan){
 const mm=el('size').valueAsNumber,gap=el('gap').valueAsNumber,cm=Math.max(10,Math.min(40,Math.round(mm/10))),{longest,r}=easyShape(),way=['wide','long','tall'][longest];
 const slide=el('easySlide');if(+slide.value!==cm)slide.value=cm;slide.setAttribute('aria-valuetext',cm+' centimetres '+way);
 el('easySize').innerHTML=inCm(mm)+' '+way+' <small>'+inInches(mm)+'</small>';
 const large=tooLarge(plan,mm,gap),advice=sizeAdvice(plan,mm),best=largestOnePage(plan,gap),notes=[];
 if(large.length)notes.push('<p class="care"><b>Some pages need taping.</b> '+(large.length>1?count(large.length,'piece')+' are':'One piece is')+' bigger than a sheet of paper. The guide shows where to tape.'+(best>=100?' At '+inCm(best)+' or less, every piece fits on one sheet.':'')+'</p>');
 if(advice.small.length){const better=Math.min(400,advice.suggested),many=advice.small.length;notes.push('<p class="care"><b>'+(many>1?many+' pieces are':'One piece is')+' very small.</b> Sew '+(many>1?'them':'it')+' by hand'+(better>mm+5?', or choose '+inCm(better)+' to make sewing easier.':'.')+'</p>')}
 if(plan.gap>.002)notes.unshift('<p class="bad" role="alert"><b>Part of this model has no pattern.</b> About '+Math.max(1,Math.round(100*plan.gap))+'% of its surface could not be laid flat. Try a simpler model, or fix that part in a 3D editor first.</p>');
 if(easy.sewn&&plan.sewn)notes.push('<p class="tell"><b>This is a simulation.</b> It sews the flat pieces together and fills them. On average, the shape of each part is '+(plan.sewn.mean*mm/100).toFixed(1)+' mm off the design. Real cloth and stuffing will differ.</p>');
 if(!notes.length)notes.push('<p class="good"><b>Good size.</b> Every piece fits on one sheet of paper, so there’s nothing to tape together.</p>');
 el('easyAdvice').innerHTML=notes.join('<br>');
 el('easyLevel').innerHTML='<b>'+levelOf(plan)+'</b> · '+count(cutCount(plan),'piece')+' · '+count(sewCount(plan),'seam')+' · '+count(plan.fabrics.length,'fabric');
 // A ruler beside the front view; it goes away once the model is turned.
 const canvas=el('easyModel'),ruler=el('easyRuler'),w=canvas.clientWidth,h=canvas.clientHeight,k=.46*Math.min(w,h)/Math.max(...plan.mesh.v.map(len))*el('zoom').value/100;
 ruler.hidden=!!canvas.viewBasis||+el('zoom').value!==100||!w;
 if(!ruler.hidden){
  ruler.className='eRuler '+(longest===2?'up':'across');ruler.firstChild.textContent=inCm(mm);
  const flip=plan.front>0?1:-1,a=longest===2?-r[2][1]:longest===1?(flip>0?-r[1][1]:r[1][0]):Math.min(flip*r[0][0],flip*r[0][1]),long=(r[longest][1]-r[longest][0])*k;
  if(longest===2)ruler.style.cssText='top:'+(h/2+a*k)+'px;height:'+long+'px;left:'+Math.min(w-22,w/2+Math.max(...r[0].map(Math.abs))*k+34)+'px';
  else ruler.style.cssText='left:'+(w/2+a*k)+'px;width:'+long+'px;top:'+Math.min(h-26,h/2-r[2][0]*k+10)+'px';
 }
}
function drawFabric(plan){
 const settings=easySettings(),id=JSON.stringify([settings.colors,settings.details,settings.size,settings.gap]);
 if(easy.fabricFor===id&&el('easyDetails').innerHTML)return;easy.fabricFor=id;
 shoppingList(plan,settings).fabrics.forEach((f,i)=>{const p=el('easy').querySelector('[data-need="'+i+'"]');p.innerHTML='<b>'+escapeText(f.word)+'</b><br>'+f.w/10+' × '+f.h/10+' cm <span class="quiet">('+inInches(f.w).replace(' in','')+' × '+inInches(f.h)+')</span>'});
 const cards=detailCards(plan,settings),focus=document.activeElement?.name,value=document.activeElement?.value;
 el('easyDetails').innerHTML=cards.length?'<h2 style="margin:8px 0 14px">Small details</h2>'+cards.map(d=>'<div class="eDetail" style="margin-bottom:16px"><div>'+d.icon.replace(' class="mark"','')+'<b>'+escapeText(d.name)+(d.count>1?' ×'+d.count:'')+'</b></div><fieldset class="seg" aria-label="'+escapeText(d.name)+'">'+[['applique','Felt'],['embroider','Stitch'],['skip','Skip']].map(([v,t])=>'<label><input type="radio" name="detail-'+d.ids[0]+'" data-ids="'+d.ids.join(' ')+'" value="'+v+'"'+(d.use===v?' checked':'')+'><span>'+t+'</span></label>').join('')+'</fieldset></div>').join('')+'<p class="quiet">Felt: cut it out and sew it on. Stitch: draw it with thread. We’ve picked what suits each size.</p>':'';
 if(focus?.startsWith('detail-'))el('easyDetails').querySelector('[name="'+focus+'"][value="'+value+'"]')?.focus();
}

// ---- Making the guide -------------------------------------------------------
const nextFrame=()=>new Promise(done=>setTimeout(done,0));
const guideId=()=>JSON.stringify([planState.id,name,easySettings()]);
async function prepareGuide(){
 const state=easyPlan(),id=guideId();
 if(easy.guide&&easy.guideFor===id&&easy.guideState===state){showPages();return}
 easy.guide=null;easy.building=id;
 const settings=easySettings(),total=sewCount(state.plan)+2*state.plan.parts.length+3;let done=0;
 const stale=()=>easy.building!==id||easyPlan()!==state;
 try{
  const guide=await buildGuide(state.plan,settings,name,state,async()=>{
   if(stale())throw Error('stale');
   if(el('easyCount'))el('easyCount').textContent='Drawing the pictures… '+Math.min(99,Math.round(100*done++/total))+'%';
   await nextFrame();
  });
  if(stale())return;
  Object.assign(easy,{guide,guideFor:id,guideState:state,settings,building:null});
  if(easy.screen==='make')showPages();
 }catch(error){
  if(stale()||error.message==='stale')return;
  easy.building=null;if(el('easyCount'))el('easyCount').textContent='The guide couldn’t be drawn. '+error.message;
 }
}
function showPages(){
 const made=easy.made=guidePages(planState.plan,easy.settings,easy.guide,easy.paper),n=made.pages.length;
 for(const u of easy.urls)URL.revokeObjectURL(u);
 easy.urls=[0,Math.min(5,made.first-1),made.first].map(i=>URL.createObjectURL(new Blob([made.pages[i]],{type:'image/svg+xml'})));
 el('easyPages').innerHTML=easy.urls.map((u,i)=>'<img src="'+u+'" alt="'+['First page','A page with sewing steps','A pattern page'][i]+'">').join('');
 el('easyCount').textContent=n+' pages: shopping list, picture steps and full-size pattern pages.';
 el('easyMakeNote').innerHTML='<p class="care"><b>Print at 100% or “Actual size”.</b> Then measure the square on the first pattern page. It must be 5 cm wide.'+(made.taped?' '+count(made.taped,'page')+' get taped together.':'')+'</p>';
 for(const b of el('easy').querySelectorAll('[data-do=pdf],[data-do=sew]'))b.disabled=false;
}
function saveFile(data,type,file){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
 a.href=url;a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
const fileName=t=>t.normalize('NFD').replace(/[^\w ]+/g,'').trim().replace(/\s+/g,'-')||'plush';
async function downloadGuide(button){
 const label=button.textContent;button.disabled=true;button.textContent='Making the PDF…';await nextFrame();
 try{const {pages,paper}=easy.made;saveFile(await makePdf(pages,{...paper,title:easy.guide.title+' plush sewing guide'}),'application/pdf',fileName(easy.guide.title)+'-plush-guide.pdf');button.textContent='Guide downloaded';}
 catch(error){el('easyMakeNote').innerHTML='<p class="bad" role="alert">The PDF couldn’t be made. '+escapeText(error.message)+'</p>';button.textContent=label}
 button.disabled=false;setTimeout(()=>{button.textContent=label},4000);
}
function downloadSvg(){
 const {plan}=planState,settings=easySettings({fabric:'all',width:450,height:20000}),first=draftSheet(plan,settings),wide=Math.max(450,...first.sections.map(s=>s.wide));
 saveFile((wide>450?draftSheet(plan,{...settings,width:wide}):first).source,'image/svg+xml',fileName(plushName(name))+'-plush-pattern.svg');
}

// ---- Sew along -----------------------------------------------------------------
function loadSewing(){
 if(easy.sewing)return easy.sewing;
 try{const s=JSON.parse(localStorage.getItem(SAVED));return s?.version===1&&Array.isArray(s.steps)&&s.steps.length?s:null}catch{return null}
}
function saveSewing(){
 try{localStorage.setItem(SAVED,JSON.stringify(easy.sewing));easy.unsaved=false}catch{easy.unsaved=true}
}
function startSewing(){
 const g=easy.guide,old=loadSewing(),id=easy.guideFor;
 if(old?.id!==id)easy.sewing={version:1,id,title:g.title,hero:g.hero?.url,maps:g.maps,at:0,ticks:{},steps:[...g.steps,{number:g.steps.length+1,kind:'finish',section:'',title:'Before you give it a hug',text:[],words:[]}]};
 else easy.sewing=old;
 saveSewing();easy.all=false;showEasy('sew');
}
const tagged=p=>p?'<div class="eTag"><img src="'+p.url+'" alt="">'+p.tags.map(t=>'<b style="left:'+(100*t.x).toFixed(1)+'%;top:'+(100*t.y).toFixed(1)+'%">'+t.letter+'</b>').join('')+'</div>':'';
const asked={sides:'What is the right side?',lines:'Which line do I cut?',notch:'What is a notch?',nap:'What is the arrow for?',backstitch:'How do I backstitch?',clip:'How do I clip curves?',satin:'What is satin stitch?',ladder:'How do I ladder stitch?'};
function sewScreen(){
 const w=easy.sewing,s=w.steps[w.at],n=w.steps.length,section=w.steps.slice(0,w.at+1).reverse().find(x=>x.section)?.section||'';
 const top='<div class="eRow"><b>Step '+(w.at+1)+' of '+n+'</b><button class="link" data-do="all">'+(easy.all?'Back to the step':'All steps')+'</button></div><progress max="'+n+'" value="'+(w.at+1)+'" aria-label="Progress"></progress>';
 if(easy.all)return '<div class="eBody">'+top+'<h2 tabindex="-1">'+escapeText(w.title)+' plush</h2><ol class="eAll">'+w.steps.map((x,i)=>(x.section?'<h3>'+escapeText(x.section)+'</h3>':'')+'<li><button data-step="'+i+'"'+(i===w.at?' aria-current="step"':i<w.at?' class="past"':'')+'><i>'+(i<w.at?'✓':i+1)+'</i>'+escapeText(x.title)+'</button></li>').join('')+'</ol></div>'+sewFoot();
 const text=s.text.map(t=>'<p>'+marked(t)+'</p>').join(''),ask=(s.words||[]).map(k=>'<button class="link" data-word="'+k+'">'+asked[k]+'</button>').join(''),asks=ask&&'<div class="eAsk">'+ask+'</div>',pic=s.pic?'<img src="'+s.pic.url+'" alt="Where it is on the plush">':'';
 let lead='',side='';
 if(s.kind==='cut'){
  lead='<div>'+w.maps.map(m=>'<p style="margin:6px 0">'+'<b>'+escapeText(capital(m.word))+(m.pair?' (make '+m.make+')':'')+'</b>, front and back</p><div class="eMaps">'+m.views.map(tagged).join('')+'</div>').join('')+'</div>';
  side='<ol class="eNums">'+s.text.map(t=>'<li>'+marked(t)+'</li>').join('')+'</ol><div class="eThumbs">'+s.pieces.map(p=>'<label><input type="checkbox" data-tick="'+p.letter+'"'+(w.ticks[p.letter]?' checked':'')+'>'+p.svg+'<span><b>'+p.letter+'</b> · cut '+p.copies+'<br><span class="quiet">'+escapeText(p.cloth)+'</span></span></label>').join('')+'</div>'+asks;
 }else if(s.kind==='details'){
  side=text+'<ul class="eList">'+s.details.map(d=>'<li>'+d.icon.replace(' class="mark"','')+'<span><b>'+escapeText(d.tag+' '+d.name)+(d.count>1?' ×'+d.count:'')+'</b> on '+listed(d.on)+'. '+escapeText(d.text)+'</span></li>').join('')+s.trims.map(t=>'<li><i class="eDot" style="background:'+t.hex+'"></i><span>'+escapeText(t.text)+'</span></li>').join('')+'</ul>'+asks;
 }else if(s.kind==='finish'){
  side='<ul class="eList">'+CHECKS.map((t,i)=>'<li><label style="display:flex;gap:12px;margin:0;align-items:center"><input type="checkbox" data-tick="end'+i+'"'+(w.ticks['end'+i]?' checked':'')+'>'+escapeText(t)+'</label></li>').join('')+'</ul><h3>If something goes wrong</h3>'+FIXES.map(([a,b])=>'<p><b>'+escapeText(a)+'</b><br>'+escapeText(b)+'</p>').join('');
 }else{
  const drawing=s.kind==='sew'?s.flat:s.kind==='turn'?WORDS[s.art][2]:'';
  lead=drawing?'<div class="eFlat">'+drawing+'</div>':pic?'<div class="eFlat">'+pic.replace('<img','<img style="width:min(300px,70vw)"')+'</div>':'';
  side=(s.kind==='sew'&&!/^Sew the dart|^Fold/.test(s.title)?'<p>Right sides together. Match the <b class="red">red edges</b> and the notches, then pin and sew.</p>':'')+(s.stop?'<p class="stop"><b>Stop!</b> '+escapeText(s.stop)+'</p>':'')+text+'<div class="eWhere">'+(drawing?pic:'')+asks+'</div>';
 }
 return '<div class="eBody'+(lead?' two':'')+'">'+'<div class="'+(lead?'lead':'eSide')+'">'+top+'<p class="quiet">'+escapeText(section)+'</p><h2 tabindex="-1">'+escapeText(s.title)+'</h2>'+(s.note?'<p>'+escapeText(s.note)+'</p>':'')+lead+(lead?'</div><div class="eSide">':'')+side+(easy.unsaved?'<p class="care">This browser can’t save your place, so keep this page open.</p>':'')+'<span class="fill"></span><div class="eNav"><button class="btn" data-do="back"'+(w.at?'':' disabled')+'>Back</button><button class="btn main" data-do="done">'+(w.at===n-1?'Finish':'Done, next step')+'</button></div></div></div>'+sewFoot();
}
const sewFoot=()=>'<footer class="eFoot"><button class="link" data-go="start">Leave for now</button></footer>';
function moveSewing(to){
 const w=easy.sewing;w.at=Math.max(0,Math.min(w.steps.length-1,to));easy.all=false;saveSewing();showEasy('sew');el('easy').querySelector('h2')?.focus({preventScroll:true});
}
function finishSewing(){
 const {title,hero}=easy.sewing;easy.sewing=null;try{localStorage.removeItem(SAVED)}catch{/* nothing was saved */}
 showEasy('start');el('easy').querySelector('h1').textContent='Your '+title+' plush is done. Well sewn!';
 if(hero)el('easy').querySelector('.eStage').innerHTML='<img src="'+hero+'" alt="" style="display:block;height:100%;max-width:100%;margin:auto;object-fit:contain;mix-blend-mode:multiply">';
}
function explainWord(k){
 const [title,text,svg]=WORDS[k];
 el('eWord').innerHTML='<h2>'+title+'</h2>'+svg+'<p>'+text+'</p><button autofocus>Got it</button>';
 el('eWord').querySelector('button').onclick=()=>el('eWord').close();el('eWord').showModal();
}

// ---- Starting ---------------------------------------------------------------------
function planEasy(model,title){
 useModel(model,title);el('workflow').value='plan';easy.guide=null;easy.screen='';
 startPlan();showEasy('model');
}
async function openEasyFile(input){
 if(!input.files.length)return;
 easy.error='';
 if(![...input.files].some(f=>/\.(obj|stl|glb|gltf)$/i.test(f.name))){easy.error='This isn’t a 3D model this page can open. Choose a GLB, OBJ, STL or glTF file. Most 3D programs can save one.';showEasy('start');return}
 el('easyPick').textContent='Reading the file…';input.disabled=true;
 try{const {model,name}=await importModel([...input.files],text=>{if(el('easyPick'))el('easyPick').textContent=text});planEasy(model,name)}
 catch(error){easy.error='This file couldn’t be opened. '+(error instanceof SyntaxError||error instanceof RangeError?'It may be damaged.':error.message);showEasy('start')}
}
// Colors and details may have changed on the simple screens.
function showAdvanced(){if(easyPlan()?.plan)listPlan(planState);if(easyPlan())useWorkflow('plan');else render()}
function setEasy(on){
 easy.on=on;document.body.classList.toggle('simple',on);
 if(on)showEasy(easyPlan()?.plan?'size':'start');
 else{try{history.pushState({screen:'advanced'},'','#advanced')}catch{/* see above */}showAdvanced();window.scrollTo?.(0,0)}
}
function bindEasy(){
 const root=el('easy');if(!root?.addEventListener)return;
 const region=(navigator.language||'').split('-')[1];easy.paper=!region||['US','CA','MX','PH','CO','CL','GT','CR','PA','DO','PR','SV','VE'].includes(region.toUpperCase())?'letter':'a4';
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const {go,word,step}=b.dataset,act=b.dataset.do;
  if(go)showEasy(go);
  if(word)explainWord(word);
  if(step!=null)moveSewing(+step);
  if(act==='example')planEasy(exampleModel(),'Avocado');
  if(act==='advanced')setEasy(false);
  if(act==='sewn'){easy.sewn=!easy.sewn;b.textContent=easy.sewn?'Show the design':'See it sewn';b.setAttribute('aria-pressed',easy.sewn);queuePreview()}
  if(act==='cancel'){planReset();showEasy('start')}
  if(act==='pdf')downloadGuide(b);
  if(act==='svg')downloadSvg();
  if(act==='sew')startSewing();
  if(act==='resume'){easy.sewing=loadSewing();easy.all=false;showEasy('sew')}
  if(act==='all'){easy.all=!easy.all;showEasy('sew')}
  if(act==='back')moveSewing(easy.sewing.at-1);
  if(act==='done')easy.sewing.at===easy.sewing.steps.length-1?finishSewing():moveSewing(easy.sewing.at+1);
 });
 root.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='easySlide'){el('size').value=t.value*10;queuePreview()}
  if(t.dataset.cloth!=null){planState.colors={...planState.colors,[t.dataset.cloth]:t.value};queuePreview()}
 });
 root.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='easyFile')openEasyFile(t);
  if(t.name==='paper'){easy.paper=t.value;if(easy.guide)showPages()}
  if(t.dataset.ids){planState.details={...planState.details};for(const i of t.dataset.ids.split(' '))planState.details[i]=t.value;queuePreview()}
  if(t.dataset.tick){easy.sewing.ticks[t.dataset.tick]=t.checked;saveSewing()}
 });
 el('toEasy').onclick=()=>setEasy(true);
 window.addEventListener('popstate',()=>{
  const screen=location.hash.slice(1);
  if(screen==='advanced'){easy.on=false;document.body.classList.remove('simple');showAdvanced();return}
  if(!easy.on){easy.on=true;document.body.classList.add('simple')}
  showEasy(easyViews[screen]?screen:'start',{keep:true});
 });
 window.addEventListener('resize',()=>{if(easy.on)queuePreview()});
 if(location.hash==='#advanced')return;
 easy.on=true;document.body.classList.add('simple');
 if(location.hash==='#sew')easy.sewing=loadSewing();
 showEasy(easy.sewing?'sew':'start',{keep:true});
}
bindEasy();
