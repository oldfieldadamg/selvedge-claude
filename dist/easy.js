// Simple steps for people new to sewing: Model, Pattern, Size, Fabric, Make, and a
// view that shows one sewing step at a time. The advanced page shares the model,
// the plan, the size and the choices made on either side.
const SAVED='selvedge-sewing';
const easy={on:false,screen:'start',error:'',guide:null,guideFor:'',building:null,sewn:false,paper:null,sewing:null,all:false,urls:[],cloth:'fleece',sized:false,pick:null,said:'',projects:[],drop:''};
const easyScreens=['model','pattern','size','fabric','make'];
const easyMode=()=>easy.on;
const marked=t=>escapeText(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\^\^(.+?)\^\^/g,'<b class="red">$1</b>');
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const easyPlan=()=>planState&&planState.model===current?planState:null;
const easySettings=(more={})=>({size:el('size').valueAsNumber,gap:el('gap').valueAsNumber,cloth:el('cloth').value,colors:planState.colors,details:planState.details,pairs:true,...more});

// ---- Screens ---------------------------------------------------------------
function easyBar(now){
 const ready=!!easyPlan()?.plan,at=easyScreens.indexOf(now);
 return '<nav class="eSteps" aria-label="Steps">'+['Model','Pattern','Size','Fabric','Make'].map((t,i)=>'<button data-go="'+easyScreens[i]+'"'+(i===at?' aria-current="step"':i<at?' class="past"':'')+(i>1&&!ready?' disabled':'')+'><i>'+(i<at?'✓':i+1)+'</i>'+t+'</button>').join('')+'</nav>';
}
const easyFoot=()=>'<footer class="eFoot"><button class="link" data-do="advanced">Advanced page</button><a href="source.zip" download>Open-source project</a></footer>';
const stage=(more='',extra='')=>'<div class="eStage '+more+'"><canvas id="easyModel" aria-label="3D view of the plush. Drag to turn it."></canvas><div class="eRuler" id="easyRuler" hidden><span></span></div>'+extra+'</div>';
// The planned shape, or how the flat pieces come out once sewn and stuffed.
const sewnSwitch=()=>planState?.plan?.mesh.sewn?'<button class="eSewn" data-do="sewn" aria-pressed="'+easy.sewn+'">'+(easy.sewn?'Show the design':'See it sewn')+'</button>':'';
const LEVEL_WORDS={easy:['Easy','Fewest pieces and a simpler shape.'],medium:['Medium','Close to the model without too much sewing.'],detailed:['Detailed','Closest to the model, with the most sewing.']};
const easyViews={
 start(){
  const saved=loadSewing(),open=current&&easyPlan();
  return '<div class="eBody two'+(easy.projects.length?' again':'')+'"><div class="lead"><h1 tabindex="-1">Turn a 3D model into a plush pattern</h1>'+stage('still')+'</div><div class="eSide"><p>You get full-size pattern pages and a picture guide for every step. No sewing experience needed.</p>'+
   (easy.error?'<p class="bad" role="alert">'+escapeText(easy.error)+'</p>':'')+
   (saved?'<button class="btn" data-do="resume">Keep sewing: '+escapeText(saved.title)+' plush, step '+Math.min(saved.at+1,saved.steps.length)+' of '+saved.steps.length+'</button>':'')+
   (open&&!easy.projects.some(p=>p.id===project.id)?'<button class="btn" data-go="'+(open.plan?'size':'model')+'">Back to '+escapeText(plushName(name))+' plush</button>':'')+
   '<label class="btn main"><input type="file" id="easyFile" multiple accept=".obj,.mtl,.stl,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,application/octet-stream"><span id="easyPick">Choose a 3D model</span></label><button class="btn" data-do="example">Try it with an avocado</button><p class="quiet">GLB files keep their colors. OBJ, STL and glTF work too. Your model stays on this device.</p><div id="easyProjects">'+projectList()+'</div></div></div>'+easyFoot();
 },
 model(){
  if(easy.turning)return easyBar('model')+'<div class="eBody"><h2 tabindex="-1">Tap the picture that stands up</h2><div class="eTurns">'+[1,2,0,4,5,3].map(up=>'<button data-up="'+up+'" aria-label="Stand it up this way"'+(up===upChosen()%6?' aria-pressed="true"':'')+'><canvas></canvas></button>').join('')+'</div><button class="btn" data-do="turned">Keep it as it was</button></div>';
  return easyBar('model')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">Is it standing up, facing you?</h2>'+stage('short')+'<div class="eTwo"><button class="btn slim" data-do="turn">Stand it up</button><button class="btn slim" data-do="around">Turn it around</button></div></div><div class="eSide"><fieldset class="eChoose"><legend>What will you sew it from?</legend><div class="seg">'+Object.entries(CLOTHS).map(([k,c])=>'<label><input type="radio" name="cloth" value="'+k+'"'+(el('cloth').value===k?' checked':'')+'><span>'+c.word+'</span></label>').join('')+'</div></fieldset><p class="quiet" id="easyAbout"></p><span class="fill"></span><button class="btn main" data-go="pattern">Yes, next: pattern</button></div></div>';
 },
 pattern(){
  return easyBar('pattern')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">How much sewing?</h2>'+stage('short',sewnSwitch())+'</div><div class="eSide"><div class="eLevels" id="easyLevels" role="group" aria-label="How much sewing"></div><div id="easyNews" aria-live="polite"></div><button class="link" data-go="change" id="easyChange">Change the pieces</button><span class="fill"></span><button class="btn main" data-go="size" id="easyNext">Next: size</button></div></div>';
 },
 change(){
  return easyBar('pattern')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">Change the pieces</h2>'+stage('short')+'</div><div class="eSide"><div id="easyPicked" aria-live="polite"></div><div id="easyWishes"></div><span class="fill"></span><button class="btn main" data-go="pattern">Done</button></div></div>';
 },
 size(){
  return easyBar('size')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">How big should it be?</h2>'+stage('',sewnSwitch())+'</div><div class="eSide"><p class="eBig" id="easySize"></p><input type="range" id="easySlide" min="10" max="40" step="1" aria-label="Finished size in centimetres"><div class="eEnds"><span>10 cm</span><span>40 cm</span></div><div id="easyAdvice"></div><p id="easyLevel"></p><span class="fill"></span><button class="btn main" data-go="fabric">Next: fabric</button></div></div>';
 },
 fabric(){
  const {plan}=planState,cloth=clothNamed(el('cloth').value);
  return easyBar('fabric')+'<div class="eBody two"><div class="lead wideOnly">'+stage('',sewnSwitch())+'</div><div class="eSide"><h2 tabindex="-1">'+cloth.word+' to buy</h2>'+plan.fabrics.map((f,i)=>'<div class="eCloth"><input type="color" id="easyCloth'+i+'" data-cloth="'+i+'" value="'+fabricHex(plan,planState,i)+'"><p data-need="'+i+'"></p><label for="easyCloth'+i+'">Change</label></div>').join('')+
   '<p class="quiet">'+cloth.buy+' '+cloth.needle+'</p><div id="easyDetails"></div><span class="fill"></span><button class="btn main" data-go="make">Next: make it</button></div></div>';
 },
 make(){
  const phone=window.matchMedia?.('(max-width:899px)').matches;
  return easyBar('make')+'<div class="eBody two"><div class="lead"><h2 tabindex="-1">Ready to make</h2><div class="ePages" id="easyPages"><div class="blank"></div><div class="blank"></div><div class="blank"></div></div></div><div class="eSide"><p><b>Your sewing guide</b><br><span id="easyCount" role="status">Drawing the pictures…</span></p><fieldset class="seg" aria-label="Paper size">'+[['letter','Letter paper'],['a4','A4 paper']].map(([k,t])=>'<label><input type="radio" name="paper" value="'+k+'"'+(easy.paper===k?' checked':'')+'><span>'+t+'</span></label>').join('')+'</fieldset><div id="easyMakeNote"></div><p class="quiet" id="easySaved" role="status"></p><span class="fill"></span><button class="btn main" data-do="pdf" disabled>Download guide (PDF)</button><button class="btn" data-do="sew" disabled>Sew along on '+(phone?'this phone':'screen')+'</button><button class="link" data-do="svg">Download SVG for cutting machines</button></div></div>';
 },
 sew(){return easy.sewing?sewScreen():easyViews.start()}
};
function showEasy(screen,{keep=false}={}){
 const ready=!!easyPlan()?.plan;
 if(['size','fabric','make'].includes(screen)&&!ready)screen='pattern';
 if(screen==='change'&&!planning.last)screen='pattern';
 if(screen==='sew'&&!easy.sewing||['model','pattern'].includes(screen)&&!current)screen='start';
 const changed=screen!==easy.screen;easy.screen=screen;
 if(changed&&!keep)try{history.pushState({screen},'','#'+screen)}catch{/* a page shown inside another cannot change its address */}
 if(changed){easy.pick=null;easy.said=easy.before='';easy.pairing=null;easy.turning=false;easy.drop=''}
 if(['model','pattern','change'].includes(screen)){planning.all=true;startPlan();pumpPlans()}
 if(screen==='size'&&!easy.sized){el('size').value=startSize(planState.plan,el('gap').valueAsNumber);easy.sized=true}
 if(screen==='model'||screen==='change')easy.sewn=false;
 const root=el('easy');
 root.innerHTML='<div class="eBar">Selvedge Studio</div>'+easyViews[screen]();
 if(screen!=='start')easy.error='';
 const canvas=el('easyModel');if(canvas)bindOrbit(canvas);
 if(!['start','sew','make'].includes(screen)){el('zoom').value=100;el('tilt').value=screen==='size'||screen==='fabric'?0:8;el('rotation').value=easyYaw()}
 window.scrollTo?.(0,0);
 if(changed)root.querySelector('h1,h2')?.focus({preventScroll:true});
 drawEasy();
 if(screen==='make')prepareGuide();
 if(changed&&easyScreens.includes(screen))chosen();
 if(screen==='start')showProjects();
}
// The longest side is what the finished size measures.
function easyShape(){
 const {mesh}=planState.plan,range=k=>{let a=Infinity,b=-Infinity;for(const p of mesh.v){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k]}return [a,b]},r=[0,1,2].map(range),side=r.map(([a,b])=>b-a);
 return {r,longest:side.indexOf(Math.max(...side))};
}
function easyYaw(){
 const plan=planState.plan||planning.last?.plan;if(!plan||easy.screen==='model')return viewTurn(standing())===55?-148:165;
 if(easy.screen!=='size'){const turn=(plan.front>0?0:180)+viewTurn(plan.mesh);return turn>180?turn-360:turn}
 const front=plan.front>0?0:180,{longest}=easyShape();
 // The side being measured is shown straight on, so the ruler is true.
 const turn=front+[0,90,-15][longest];
 return turn>180?turn-360:turn;
}
function clothColors(plan,settings){
 const cloth=plan.pieces.map(p=>fabricHex(plan,settings,p.fabric)),on=plan.mesh.detail.map(d=>d>=0&&plan.details[d].used&&detailUse(plan,settings,d)!=='skip');
 return {colors:plan.mesh.piece.map((p,i)=>plan.mesh.trim[i]>=0?plan.trims[plan.mesh.trim[i]].color:p<0?blank:on[i]?plan.palette[plan.details[plan.mesh.detail[i]].colors[0]]?.hex||cloth[p]:cloth[p]),on};
}
// Called by render(), so sliders, dragging and planning news arrive here too.
function drawEasy(){
 const canvas=el('easyModel');if(current)startPlan();const state=easyPlan(),{screen}=easy;
 if(screen==='model'&&easy.turning)drawTurns();
 if(canvas?.clientWidth){
  const look={tall:canvas.clientHeight,yaw:+el('rotation').value,pitch:+el('tilt').value,zoom:+el('zoom').value/100},shown=screen==='change'?planning.last:state;
  const bare=m=>({shade:!m.surfaces?.some(Boolean),hideEdges:true,surfaces:m.surfaces});
  if(screen==='start'){
   easy.example||=exampleModel();
   paintModel(canvas,centered(easy.example),easy.example.f.map(()=>blank),{...look,...bare(easy.example),yaw:165,pitch:6,zoom:1.05});
  }else if(screen==='change'&&shown?.plan)drawChange(canvas,shown,look);
  else if(state?.plan&&screen!=='model'){
   const {colors,on}=clothColors(state.plan,easySettings());
   paintModel(canvas,easy.sewn?state.sewn:state.plan.mesh,colors,{...look,joined:state.joined,surfaces:on.map((x,i)=>x?state.surfaces[i]:null)});
  }else paintModel(canvas,standing(),current.f.map(()=>blank),{...look,...bare(current)});
 }
 if(screen==='model'&&el('easyAbout'))el('easyAbout').textContent=clothNamed(el('cloth').value).about;
 if(screen==='pattern')drawLevels(state);
 if(screen==='size'&&state?.plan)drawSize(state.plan);
 if(screen==='fabric'&&state?.plan)drawFabric(state.plan);
 if(['size','fabric','make'].includes(screen)&&!state?.plan)showEasy('pattern');
}
function drawTurns(){
 const canvases=[...el('easy').querySelectorAll('.eTurns canvas')];if(!canvases.length||canvases[0].drawn)return;canvases[0].drawn=true;
 for(const c of canvases){const up=+c.parentNode.dataset.up,m=standing(current,up);paintModel(c,m,current.f.map(()=>blank),{yaw:150,pitch:14,tall:c.clientHeight,hideEdges:true,shade:!current.surfaces?.some(Boolean),surfaces:current.surfaces})}
}
// How far planning has come, as one bar and one line of plain words.
function progressOf(state){
 const t=state.text||'',n=t.match(/\((\d+) of (\d+)\)/),again=state.tried.length>0;
 const at=/^Drawing|^Sewing/.test(t)?3:n||/^Shaping|^Planning/.test(t)?2:/^Finding/.test(t)?1:0;
 const share=[4,14,n?20+60*(n[1]-1)/n[2]:20,84][at];state.meter=Math.max(state.meter||0,again?60+.38*share:.6*share);
 return {meter:state.meter,line:easy.trying!=null?'Making your change…':again?'Trying a simpler shape, to save you some sewing…':['Cleaning up the shape…','Finding the parts…','Working out the pieces'+(n&&+n[2]>1?' ('+n[1]+' of '+n[2]+')':'')+'…','Drawing the pattern…'][at]};
}
const progressBar=state=>{const p=progressOf(state);return '<progress max="100" value="'+p.meter+'" aria-label="Planning"></progress><p class="quiet">'+p.line+'</p>'};
const effort=plan=>[cutCount(plan),sewCount(plan),paperPieces(plan).length].join('/');
function drawLevels(state){
 const now=state.options.level,all=planLevels(),box=el('easyLevels'),news=el('easyNews');if(!box)return;
 const html=all.map(({level,state:s})=>'<button data-level="'+level+'" aria-pressed="'+(level===now)+'"><b>'+LEVEL_WORDS[level][0]+'</b><span>'+(s?.plan?count(cutCount(s.plan),'piece')+'<br>'+count(sewCount(s.plan),'seam'):s?.error?'Not possible':'<i class="eDots">Counting…</i>')+'</span></button>').join('');
 if(box.innerHTML!==html){const on=document.activeElement?.dataset?.level;box.innerHTML=html;if(on)box.querySelector('[data-level="'+on+'"]')?.focus()}
 let text='';
 if(state.error)text='<p class="bad" role="alert">This model couldn’t be turned into '+(now==='medium'?'a pattern':'this pattern')+'. '+escapeText(state.error)+'</p>';
 else if(!state.plan)text=progressBar(state)+'<p class="quiet">This can take a minute, longer on a phone. Keep this page open.</p>';
 else{
  const same=all.find(o=>o.level!==now&&o.state?.plan&&effort(o.state.plan)===effort(state.plan)),cuts=cutCount(state.plan);
  text='<p>'+LEVEL_WORDS[now][1]+(same?' For this model it comes out the same as '+LEVEL_WORDS[same.level][0]+'.':'')+'</p>'+(cuts>16?'<p class="care"><b>'+cuts+' pieces is a lot for a first plush.</b> '+(now==='easy'?'You can join some of them with “Change the pieces”.':all[0].state?.plan&&cutCount(all[0].state.plan)<cuts?'Easy has '+cutCount(all[0].state.plan)+'.':'You can join some of them with “Change the pieces”.')+'</p>':'');
 }
 if(news.innerHTML!==text)news.innerHTML=text;
 el('easyNext').disabled=el('easyChange').disabled=!state.plan;
 const old=el('easy').querySelector('.eStage'),off=!state.plan;old.classList.toggle('waiting',off);
 if(state.plan&&!old.querySelector('.eSewn')&&state.plan.mesh.sewn)old.insertAdjacentHTML('beforeend',sewnSwitch());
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
 el('easyLevel').innerHTML='<b>'+levelOf(plan)+' pattern</b> · '+count(cutCount(plan),'piece')+' · '+count(sewCount(plan),'seam')+' · '+count(plan.fabrics.length,'fabric');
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
 const settings=easySettings(),id=JSON.stringify([planState.id,settings.colors,settings.details,settings.size,settings.gap]);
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
 chosen();
 try{localStorage.setItem(SAVED,JSON.stringify(easy.sewing));easy.unsaved=false}catch{easy.unsaved=true}
}
function startSewing(){
 const g=easy.guide,old=loadSewing(),id=easy.guideFor;
 if(old?.id!==id)easy.sewing={version:1,id,project:project.id,title:g.title,hero:g.hero?.url,maps:g.maps,at:0,ticks:{},steps:[...g.steps,{number:g.steps.length+1,kind:'finish',section:'',title:'Before you give it a hug',text:[],words:[]}]};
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
  side=(s.kind==='sew'&&!/^Sew the dart|^Fold/.test(s.title)?'<p>Right sides together. Match the <b class="red">red edges</b> and the notches, then pin and sew.</p>':'')+(s.tip?'<p>'+escapeText(s.tip)+'</p>':'')+(s.stop?'<p class="stop"><b>Stop!</b> '+escapeText(s.stop)+'</p>':'')+text+'<div class="eWhere">'+(drawing?pic:'')+asks+'</div>';
 }
 return '<div class="eBody'+(lead?' two':'')+'">'+'<div class="'+(lead?'lead':'eSide')+'">'+top+'<p class="quiet">'+escapeText(section)+'</p><h2 tabindex="-1">'+escapeText(s.title)+'</h2>'+(s.note?'<p>'+escapeText(s.note)+'</p>':'')+lead+(lead?'</div><div class="eSide">':'')+side+(easy.unsaved?'<p class="care">This browser can’t save your place, so keep this page open.</p>':'')+'<span class="fill"></span><div class="eNav"><button class="btn" data-do="back"'+(w.at?'':' disabled')+'>Back</button><button class="btn main" data-do="done">'+(w.at===n-1?'Finish':'Done, next step')+'</button></div></div></div>'+sewFoot();
}
const sewFoot=()=>'<footer class="eFoot"><button class="link" data-go="start">Leave for now</button></footer>';
function moveSewing(to){
 const w=easy.sewing;w.at=Math.max(0,Math.min(w.steps.length-1,to));easy.all=false;saveSewing();showEasy('sew');el('easy').querySelector('h2')?.focus({preventScroll:true});
}
function finishSewing(){
 const {title,hero,project:id}=easy.sewing;easy.sewing=null;clearTimeout(project.timer);try{localStorage.removeItem(SAVED)}catch{/* nothing was saved */}
 showEasy('start');el('easy').querySelector('h1').textContent='Your '+title+' plush is done. Well sewn!';
 if(hero)el('easy').querySelector('.eStage').innerHTML='<img src="'+hero+'" alt="" style="display:block;height:100%;max-width:100%;margin:auto;object-fit:contain;mix-blend-mode:multiply">';
 sewnProject(id);
}
function explainWord(k){
 const [title,text,svg]=WORDS[k];
 el('eWord').innerHTML='<h2>'+title+'</h2>'+svg+'<p>'+text+'</p><button autofocus>Got it</button>';
 el('eWord').querySelector('button').onclick=()=>el('eWord').close();el('eWord').showModal();
}

// ---- Starting ---------------------------------------------------------------------
function planEasy(model,title){
 useModel(model,title);newProject();Object.assign(easy,{guide:null,sized:false,sewn:false,screen:''});
 showEasy('model');
}
async function openEasyFile(input){
 if(!input.files.length)return;
 easy.error='';
 if(![...input.files].some(f=>/\.(obj|stl|glb|gltf)$/i.test(f.name))){easy.error='This isn’t a 3D model this page can open. Choose a GLB, OBJ, STL or glTF file. Most 3D programs can save one.';showEasy('start');return}
 el('easyPick').textContent='Reading the file…';input.disabled=true;
 try{const {model,name}=await importModel([...input.files],text=>{if(el('easyPick'))el('easyPick').textContent=text});planEasy(model,name)}
 catch(error){easy.error='This file couldn’t be opened. '+(error instanceof SyntaxError||error instanceof RangeError?'It may be damaged.':error.message);showEasy('start')}
}
// The advanced page always has something to show.
function showAdvanced(){
 if(!current)useModel(exampleModel(),'Avocado');
 planning.all=false;if(easyPlan()?.plan)listPlan(planState);
 el('model').viewBasis=null;el('homeView').onclick();
}
function setEasy(on){
 easy.on=on;document.body.classList.toggle('simple',on);
 if(on)showEasy(easyPlan()?.plan?'size':current?'model':'start');
 else{try{history.pushState({screen:'advanced'},'','#advanced')}catch{/* see above */}showAdvanced();window.scrollTo?.(0,0)}
}
function bindEasy(){
 const root=el('easy');if(!root?.addEventListener)return;
 const region=(navigator.language||'').split('-')[1];easy.paper=!region||['US','CA','MX','PH','CO','CL','GT','CR','PA','DO','PR','SV','VE'].includes(region.toUpperCase())?'letter':'a4';
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const {go,word,step,level,up,wish,undo,open,drop}=b.dataset,act=b.dataset.do;
  if(go)showEasy(go);
  if(word)explainWord(word);
  if(step!=null)moveSewing(+step);
  if(level){el('level').value=level;chosen();render()}
  if(up!=null){chooseUp(+up);easy.turning=false;showEasy('model')}
  if(wish)makeWish(wish);
  if(undo!=null)easy.said=easy.before='',chooseWishes(planning.wishes.filter((_,i)=>i!==+undo));
  if(open)openProject(open);
  if(drop)easy.drop===drop?dropProject(drop):(easy.drop=drop,showProjects());
  if(act==='turn'||act==='turned'){easy.turning=act==='turn';showEasy('model')}
  if(act==='around'){chooseUp((upChosen()+6)%12);el('easyModel').viewBasis=null;render()}
  if(act==='example')planEasy(exampleModel(),'Avocado');
  if(act==='advanced')setEasy(false);
  if(act==='sewn'){easy.sewn=!easy.sewn;b.textContent=easy.sewn?'Show the design':'See it sewn';b.setAttribute('aria-pressed',easy.sewn);queuePreview()}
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
  if(t.id==='easySlide'){el('size').value=t.value*10;chosen();queuePreview()}
  if(t.dataset.cloth!=null){chooseColor(+t.dataset.cloth,t.value);queuePreview()}
 });
 root.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='easyFile')openEasyFile(t);
  if(t.name==='cloth')chooseCloth(t.value);
  if(t.name==='paper'){easy.paper=t.value;if(easy.guide)showPages()}
  if(t.dataset.ids){chooseDetail(t.dataset.ids.split(' ').map(Number),t.value);queuePreview()}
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
 if(location.hash==='#advanced'){showAdvanced();return}
 easy.on=true;document.body.classList.add('simple');
 if(location.hash==='#sew')easy.sewing=loadSewing();
 showEasy(easy.sewing?'sew':'start',{keep:true});
}
bindEasy();
