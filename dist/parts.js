// Geometry mode retains the original mesh for picking and estimates a small
// set of physical patterns from the cross sections of the edited regions.
let partState=null;
let worker=null;
function beginParts(){
 const size=el('size').valueAsNumber;
 if(!(size>=1&&size<=2000))throw Error('Set the finished size between 1 and 2,000 mm.');
 if(partState?.model===current&&partState.size===size)return partState;
 if(partState?.model===current&&partState.labels){
  // Connectivity and relative distances survive a uniform resize.
  const ratio=size/partState.size;
  partState.mesh=meshData({v:partState.mesh.v.map(p=>p.map(x=>x*ratio)),f:current.f});
  partState.info=analyzeParts(partState.mesh);
  partState.size=size;
  partState.groups=null;
  return partState;
 }
 worker?.terminate();
 const axes=[0,1,2].map(k=>current.v.map(p=>p[k]));
 const center=axes.map(a=>(Math.max(...a)+Math.min(...a))/2);
 const scale=size/Math.max(...axes.map(a=>Math.max(...a)-Math.min(...a)));
 const geometry={v:current.v.map(p=>sub(p,center).map(x=>x*scale)),f:current.f};
 const mesh=meshData(geometry);
 const state={model:current,size,mesh,info:analyzeParts(mesh),selected:0,history:[],cache:{},types:new Map()};
 partState=state;
 function solveHere(){
  if(state!==partState)return;
  try{
   resetRegions(state);
   render();
  }catch(error){el('partStatus').textContent=error.message}
 }
 if(typeof Worker==='undefined'||location.protocol==='file:'){
  resetRegions(state);
 }else{
  try{
   worker=new Worker('segmentation-worker.js?v=plan1');
   worker.onmessage=({data})=>{
    if(partState!==state)return;
    worker.terminate();worker=null;
    if(data.error){solveHere();return}
    state.cache=data;solveHere();
   };
   worker.onerror=()=>{if(partState!==state)return;worker?.terminate();worker=null;solveHere()};
   worker.postMessage(geometry);
  }catch{solveHere()}
 }
 return state;
}
function resetRegions(state){
 const target=+el('regionCount').value;
 const labels=segmentSurface(state.mesh,state.info,target,state.cache);
 setRegions(state,labels);
 state.types=new Map();state.selected=0;
}
function setRegions(state,labels){
 if(state.labels){
  state.history.push({labels:state.labels,types:new Map(state.types),selected:state.selected});
  if(state.history.length>20)state.history.shift();
 }
 state.labels=labels;
 state.anchor=null;
 state.groups=null;
 state.note='';
}
function partPick(face){
 const state=partState;
 if(!state?.groups)return;
 const group=state.index[face],id=state.groups[state.selected].id;
 const tool=el('partTool').value;
 state.note='';
 if(tool==='merge'&&group!==state.selected){
  const from=state.labels[face];
  setRegions(state,state.labels.map(v=>v===from?id:v));
  state.selected=regionList(state.labels).findIndex(g=>g.id===id);
  el('partTool').value='select';
 }else if(tool==='split'){
  if(state.anchor==null||state.labels[state.anchor]!==state.labels[face]){
   state.anchor=face;state.selected=group;
   state.note='First point set. Tap the opposite side of the same region.';
  }else{
   const labels=splitPart(state.cache.graph,state.labels,state.anchor,face);
   if(labels===state.labels){state.note='Choose two more widely separated points.';state.anchor=null}
   else{setRegions(state,labels);el('partTool').value='select'}
  }
 }else if(tool==='brush'&&group!==state.selected){
  const labels=state.labels.slice(),fringe=new Set([face]);
  for(let pass=0;pass<+el('brushSize').value;pass++){
   for(const i of [...fringe])for(const other of state.cache.graph.adjacency[i].keys())fringe.add(other);
  }
  for(const i of fringe)labels[i]=id;
  setRegions(state,labels);
  state.selected=regionList(labels).findIndex(g=>g.id===id);
 }else state.selected=group;
 render();
}
function drawRegions(){
 const state=beginParts();
 const {mesh,labels}=state;
 el('title').textContent=name;
 el('save').disabled=true;
 if(!labels){
  el('partStatus').textContent='Measuring surface thickness and finding attachment seams…';
  el('preview').innerHTML='';el('summary').textContent='';
  paintModel(el('model'),mesh,mesh.f.map(()=>blank),{joined:new Set()},new Set(),+el('rotation').value,false,
   {hideEdges:true,pitch:+el('tilt').value,zoom:+el('zoom').value/100,surfaces:current.surfaces});
  return;
 }
 if(!state.groups){
  state.groups=regionList(labels);
  state.index=[];
  state.groups.forEach((g,j)=>{
   g.profile=sectionProfile(mesh,g.faces);
   g.count=state.types.get(g.id)??(g.profile.thin?2:4);
   g.faces.forEach(i=>state.index[i]=j);
  });
  state.joined=new Set();
  for(const e of mesh.edges.values())if(e.faces.length===2&&labels[e.faces[0]]===labels[e.faces[1]])state.joined.add(e.k);
  state.draft=null;
  el('region').innerHTML=state.groups.map((g,j)=>'<option value="'+j+'">R'+(j+1)+' · '+g.faces.length+' faces</option>').join('');
 }
 const {groups,index}=state;
 state.selected=Math.min(state.selected,groups.length-1);
 const chosen=groups[state.selected];
 el('region').value=String(state.selected);
 el('template').value=String(chosen.count);
 el('regionUndo').disabled=!state.history.length;
 el('regionTotal').textContent=el('regionCount').value;
 const explode=el('partExplode').checked;
 const assembly={groups:groups.map(g=>({center:g.profile.center})),ofFace:index};
 const view=explode?explodeMesh(mesh,assembly,.65,state.size):mesh;
 const colors=index.map(j=>partColors[j%partColors.length]);
 paintModel(el('model'),view,colors,state,new Set(),+el('rotation').value,false,{
  base:mesh,pitch:+el('tilt').value,zoom:+el('zoom').value/100,
  surfaces:el('partTexture').checked?current.surfaces:null,pick:partPick,
  focus:new Set(state.anchor!=null?[state.anchor]:chosen.faces)
 });
 el('partStatus').textContent=state.note||mesh.f.length.toLocaleString()+' triangles → '+groups.length+' regions · R'+(state.selected+1)+' selected';
 el('partSwatch').style.background=partColors[state.selected%partColors.length];
 const width=el('fabricWidth').valueAsNumber,height=el('fabricLength').valueAsNumber,gap=el('gap').valueAsNumber;
 if(!(width>=40&&width<=20000&&height>=40&&height<=20000&&gap>=0&&gap<=25))throw Error('Check fabric size and allowance.');
 const key=[width,height,gap,groups.map(g=>g.count)].join('|');
 if(state.draft!==key){
  state.sheet=draftParts(groups,width,height,gap);
  state.draft=key;
 }
 const sheet=state.sheet;
 if(el('preview').lastDraft!==sheet){
  el('preview').setAttribute('viewBox',sheet.box);
  el('preview').innerHTML=sheet.body;
  el('preview').lastDraft=sheet;
 }
 el('preview').querySelectorAll?.('[data-part]').forEach(g=>g.classList.toggle('chosen',+g.dataset.part===state.selected));
 const fits=sheet.required<=height&&sheet.wide<=width;
 el('summary').textContent=sheet.count+' curved pieces · '+gap+' mm allowance · '+(fits?sheet.required+' mm used along the roll.':'Increase fabric to at least '+sheet.wide+' × '+sheet.required+' mm.');
 el('msg').textContent=fits?'':el('summary').textContent;
 pattern=fits?sheet.source:'';
 el('save').disabled=!fits;
}
function useWorkflow(method){
 // Both curved methods hide the facet tools; each has its own controls.
 document.body.classList.toggle('organic',method!=='facets');
 document.body.classList.toggle('planning',method==='plan');
 el('workflow').value=method;
 el('preview').lastDraft=null;
 exported=null;
 if(method==='facets')el('guideText').textContent=tips[mode];
 if(method==='plan')el('homeView').onclick();else render();
}
function bindParts(){
 el('workflow').onchange=()=>useWorkflow(el('workflow').value);
 el('regionCount').oninput=()=>{el('regionTotal').textContent=el('regionCount').value};
 el('regroup').onclick=()=>{if(partState?.labels){resetRegions(partState);render()}};
 el('partTool').onchange=()=>{
  if(partState){partState.anchor=null;partState.note=''}
  el('brushLabel').hidden=el('partTool').value!=='brush';
  el('toolHelp').textContent={
   select:'Tap a colored region to choose its pattern.',
   split:'Tap two points in one region, one on each side of the desired seam.',
   merge:'Tap the region to add to the selected part.',
   brush:'Tap along a boundary to paint nearby faces into the selected part.'
  }[el('partTool').value];
  render();
 };
 el('region').onchange=()=>{if(partState?.groups){partState.selected=+el('region').value;partState.anchor=null;partState.note='';render()}};
 el('template').onchange=()=>{
  if(!partState?.groups)return;
  const p=partState.groups[partState.selected];
  p.count=+el('template').value;
  partState.types.set(p.id,p.count);render();
 };
 el('regionUndo').onclick=()=>{
  const previous=partState?.history.pop();
  if(previous){Object.assign(partState,previous,{groups:null,anchor:null,note:''});render()}
 };
 for(const id of ['partTexture','partExplode'])el(id).onchange=render;
}
