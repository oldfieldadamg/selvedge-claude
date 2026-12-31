// Projects stay on this device, in the browser's own database: the model, the
// choices, the plan on screen and the place in the sewing steps.
const project={id:null,timer:0,planned:''};
let shelf=null;
function openShelf(){
 return shelf||=new Promise((done,fail)=>{
  if(typeof indexedDB==='undefined'){fail(Error('No storage'));return}
  const ask=indexedDB.open('selvedge',1);
  ask.onupgradeneeded=()=>{for(const n of ['projects','models','plans'])ask.result.createObjectStore(n,{keyPath:'id'})};
  ask.onsuccess=()=>done(ask.result);ask.onerror=()=>fail(ask.error);
 });
}
// One transaction over several shelves; `work` returns the request to wait for.
async function onShelf(names,mode,work){
 const db=await openShelf();
 return new Promise((done,fail)=>{const t=db.transaction(names,mode),r=work(n=>t.objectStore(n));t.oncomplete=()=>done(r?.result);t.onerror=t.onabort=()=>fail(t.error)});
}
function newProject(){project.id='p'+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36);project.planned='';project.stored=false}
// Saves a moment after the last change, so sliders do not write all the time.
function keepProject(){
 if(!project.id)return;clearTimeout(project.timer);project.timer=setTimeout(()=>saveProject().then(()=>{easy.full=false},()=>{easy.full=true}).then(savedNote),700);
}
function savedNote(){
 const box=el('easySaved');if(!box)return;box.className=easy.full?'care':'quiet';
 box.textContent=easy.full?'This browser can’t save your project. Download the guide before you close this page.':'Your project is saved on this device.';
}
function projectPicture(state){
 const canvas=document.createElement('canvas'),{plan}=state,{colors,on}=clothColors(plan,easySettings());
 paintModel(canvas,plan.mesh,colors,{joined:state.joined,yaw:(plan.front>0?0:180)+viewTurn(plan.mesh),pitch:8,wide:180,tall:180,sharp:1,surfaces:on.map((x,i)=>x?state.surfaces[i]:null)});
 return canvas.toDataURL('image/png');
}
async function saveProject(){
 const {id}=project,state=easyPlan();if(!id||!state?.plan)return;
 const mine=easy.sewing?.project===id?easy.sewing:null,choices={up:el('planUp').value,cloth:el('cloth').value,level:el('level').value,mirror:el('planMirror').value,size:el('size').valueAsNumber,gap:el('gap').valueAsNumber,sized:easy.sized,screen:easyScreens.includes(easy.screen)?easy.screen:'pattern',wishes:planning.wishes,colors:[...planning.colors],details:planning.details};
 const record={id,name,when:Date.now(),picture:projectPicture(state),pieces:cutCount(state.plan),level:state.options.level,size:choices.size,choices,sewing:mine&&{at:mine.at,ticks:mine.ticks,steps:mine.steps.length,all:mine}};
 await onShelf(['projects','models','plans'],'readwrite',at=>{
  if(!project.stored)at('models').put({id,model:current});
  if(project.planned!==state.id)at('plans').put({id,key:state.id,plan:state.plan});
  return at('projects').put(record);
 });
 // Another model may have been opened meanwhile.
 if(project.id===id){project.stored=true;project.planned=state.id}
}
async function openProject(id){
 try{
  const read=n=>onShelf([n],'readonly',at=>at(n).get(id)),[record,kept,made]=await Promise.all(['projects','models','plans'].map(read)),c=record.choices;
  useModel(kept.model,record.name);
  for(const [k,v] of [['planUp',c.up],['cloth',c.cloth],['level',c.level],['planMirror',c.mirror],['size',c.size],['gap',c.gap]])el(k).value=v;
  Object.assign(planning,{wishes:c.wishes,colors:new Map(c.colors),details:c.details});Object.assign(easy,{cloth:c.cloth,sized:c.sized,guide:null,sewn:false,screen:'',sewing:record.sewing?.all||null});
  Object.assign(project,{id,stored:true,planned:made?.key||''});
  const state=planFor();if(made?.key===state.id){state.plan=made.plan;planState=state;dressPlan(state);prepareView(state);listPlan(state)}
  if(easy.sewing)saveSewing();
  showEasy(easy.sewing?'sew':state.plan?c.screen:'model');
 }catch(error){easy.error='This project couldn’t be opened. '+(error?.message||'');showEasy('start')}
}
// A finished plush opens at the guide, ready to be made again.
async function sewnProject(id){
 try{const r=await onShelf(['projects'],'readonly',at=>at('projects').get(id));if(r){r.sewing=null;r.choices.screen='make';await onShelf(['projects'],'readwrite',at=>at('projects').put(r))}}catch{/* nothing was saved */}
 showProjects();
}
async function dropProject(id){
 await onShelf(['projects','models','plans'],'readwrite',at=>{for(const n of ['projects','models','plans'])at(n).delete(id)}).catch(()=>{});
 if(project.id===id)project.id=null;easy.drop='';showProjects();
}
function projectList(){
 const day=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
 return easy.projects.length?'<h3>Your projects</h3><ul class="eProjects">'+easy.projects.map(p=>'<li><button data-open="'+p.id+'"><img src="'+p.picture+'" alt=""><span><b>'+escapeText(plushName(p.name))+'</b><br><small>'+(p.sewing?'Sewing: step '+(p.sewing.at+1)+' of '+p.sewing.steps:LEVEL_WORDS[p.level][0]+' · '+count(p.pieces,'piece'))+' · '+day(p.when)+'</small></span></button><button class="link" data-drop="'+p.id+'" aria-label="Delete '+escapeText(plushName(p.name))+'">'+(easy.drop===p.id?'Really delete?':'Delete')+'</button></li>').join('')+'</ul>':'';
}
async function showProjects(){
 try{easy.projects=(await onShelf(['projects'],'readonly',at=>at('projects').getAll())).sort((a,b)=>b.when-a.when)}catch{easy.projects=[]}
 const box=el('easyProjects');if(!box)return;box.innerHTML=projectList();
 // People who come back find their projects without scrolling.
 el('easy').querySelector('.eBody').classList.toggle('again',easy.projects.length>0);queuePreview();
}
