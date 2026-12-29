const el=id=>document.getElementById(id);
const prism={v:[[-50,-30,0],[-50,30,0],[-50,0,30*Math.sqrt(3)],[50,-30,0],[50,30,0],[50,0,30*Math.sqrt(3)]],f:[[0,2,1],[3,4,5],[0,1,4],[0,4,3],[1,2,5],[1,5,4],[2,0,3],[2,3,5]]};
function sphere(){
 const v=[[0,0,50]],f=[],n=8;
 for(let j=1;j<4;j++)for(let i=0;i<n;i++){let a=i*2*Math.PI/n,b=j*Math.PI/4;v.push([50*Math.cos(a)*Math.sin(b),50*Math.sin(a)*Math.sin(b),50*Math.cos(b)])}
 v.push([0,0,-50]);const at=(j,i)=>1+j*n+(i%n);
 for(let i=0;i<n;i++){f.push([0,at(0,i),at(0,i+1)],[25,at(2,i+1),at(2,i)]);
 for(let j=0;j<2;j++)f.push([at(j,i),at(j+1,i),at(j+1,i+1)],[at(j,i),at(j+1,i+1),at(j,i+1)])}
 return {v,f};
}
let current=prism,name='Triangular prism',cuts=new Set(),pattern='';

const locks=new Map(),forced=new Set(),painted=new Map();
let mode='pick',mirrorInfo,assembly,focusGroup=-1;
const blank='#bfc6c7';
function pieceColor(panel){return painted.get(panel.faces.join(','))}

let selected=0;
function drawing(m,result,gap,width,h,turned=false,packing=null){
 const plan=packing||packPanels(result.panels,gap,width,turned?'90':'0',new Map());
 let body='',edgeIds=new Map([...m.edges.keys()].map((k,i)=>[k,i+1]));
 plan.items.forEach(({i,points,outer,x,y,w})=>{
 const ids=result.panels[i].ids,xs=outer.map(p=>p[0]),ys=outer.map(p=>p[1]);
 if(w+14>width)throw Error('Piece P'+(i+1)+' needs at least '+Math.ceil(w+14)+' mm fabric width in this orientation.');

 const dx=x-Math.min(...xs),dy=y-Math.min(...ys);
 body+='<g data-piece="'+i+'" transform="translate('+dx+' '+dy+')"><polygon points="'+outer.join(' ')+'" fill="'+(pieceColor(result.panels[i])||blank)+'" fill-opacity=".42" stroke="#203e32" stroke-width=".45"/><polygon points="'+points.join(' ')+'" fill="none" stroke="#203e32" stroke-width=".35" stroke-dasharray="2 1"/>';
 let center=points.reduce((a,p)=>a.map((x,j)=>x+p[j]/points.length),[0,0]);
 body+='<text x="'+center[0]+'" y="'+center[1]+'" text-anchor="middle" font-size="4">P'+(i+1)+' ↓</text>';
 points.forEach((p,j)=>{let q=points[(j+1)%points.length],mid=p.map((v,k)=>(v+q[k])*.45+center[k]*.1);body+='<text text-anchor="middle" font-size="2.6" x="'+mid[0]+'" y="'+mid[1]+'">'+edgeIds.get(key(ids[j],ids[(j+1)%ids.length]))+'</text>'});
 body+='</g>';
 });
 const y=plan.used;
 if(y+32>h)throw Error('This layout needs '+Math.ceil(y+32)+' mm of fabric length, including the scale check.');
 body+='<rect x="7" y="'+y+'" width="25" height="25" fill="none" stroke="black" stroke-width=".3"/><text x="9" y="'+(y+14)+'" font-size="4">25 mm</text>';
 return {body,box:'0 0 '+width+' '+h,source:'<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+h+'mm" viewBox="0 0 '+width+' '+h+'">'+body+'</svg>'};
}
let lastPreview, prepared, exported;
function render(){
 if(typeof easyMode==='function'&&easyMode()){drawEasy();return}
 try{
 if(el('workflow').value==='plan'){drawPlan();return}
 if(el('workflow').value==='parts'){drawRegions();return}
 let size=el('size').valueAsNumber,gap=el('gap').valueAsNumber;
 if(!(size>=1&&size<=2000&&gap>=0&&gap<=25))throw Error('Enter a size of 1–2000 mm and allowance of 0–25 mm.');
 const layoutKey=[size,el('limit').value,[...cuts].join(','),[...forced].join(','),el('axis').value].join('|');
 if(prepared?.model!==current||prepared.key!==layoutKey){
 let axes=[0,1,2].map(k=>current.v.map(p=>p[k])),span=axes.map(a=>Math.max(...a)-Math.min(...a)),factor=size/Math.max(...span),center=axes.map(a=>(Math.max(...a)+Math.min(...a))/2);
 let m=meshData({v:current.v.map(p=>p.map((x,k)=>(x-center[k])*factor)),f:current.f});
  prepared={model:current,key:layoutKey,m,result:unfold(m,+el('limit').value,cuts,forced),info:analyzeParts(m)};
  mirrorInfo=bestReflection(m,prepared.result.panels,el('axis').value||'auto');
  assembly=assemblyGroups(m,prepared.result,prepared.info);
  focusGroup=-1;
 }
 const {m,result,info}=prepared,width=el('fabricWidth').valueAsNumber,length=el('fabricLength').valueAsNumber;
 const amount=Number(el('load').value)/100;
 const warp=el('warp').valueAsNumber,weft=el('weft').valueAsNumber,density=el('density').valueAsNumber;
 if(![warp,weft].every(v=>v>=0&&v<=200)||!(density>=.1&&density<=1000))throw Error('Enter stretch from 0–200% and packed density from 0.1–1000 g/L.');
 const planKey=[width,gap,el('turn').value,JSON.stringify([...locks])].join('|');
 if(prepared.planKey!==planKey){
  prepared.plan=packPanels(result.panels,gap,width,el('turn').value,locks);
  prepared.planKey=planKey;
 }
 const plan=prepared.plan;
 let shell=m;
 if(amount>0){
  const settings=[layoutKey,amount,warp,weft,planKey].join('|');
  if(lastPreview?.model!==current||lastPreview.settings!==settings)lastPreview={model:current,settings,shell:inflate(m,result,amount,warp,weft,false,info)};
  shell=lastPreview.shell;
 }
 const litres=filledLitres(shell,info);
 el('volume').textContent=litres?litres.toFixed(3)+' L · '+(litres*density).toFixed(1)+' g estimated for closed parts only. Overlapping volumes count separately.':'Open surfaces have no reliable fill weight.';
 selected=Math.min(selected,result.panels.length-1);
 const colors=[],panelIndex=[],surfaces=[];
 result.panels.forEach((p,j)=>p.faces.forEach(i=>{
  colors[i]=pieceColor(p)||blank;panelIndex[i]=j;
  if(el('textures').checked&&!pieceColor(p))surfaces[i]=current.surfaces?.[i];
 }));
 const exploded=mode==='explode';
 const display=exploded?explodeMesh(shell,assembly,+el('spread').value/100,size):shell;
 const focus=exploded&&focusGroup>=0?assembly.groups[focusGroup]?.faces:result.panels[selected].faces;
 const options={pitch:Number(el('tilt').value),zoom:Number(el('zoom').value)/100,surfaces,
  selected,panelIndex,assembly,exploded,forced,base:m,hideEdges:el('hideEdges').checked&&mode!=='seam',arrows:el('arrows').checked,focus:new Set(focus),
  edit:editEdge,pick:face=>{
   selected=panelIndex[face];
   if(mode==='grain')rotateSelected();
   else{focusGroup=assembly.ofFace[face];render()}
  }};
 paintModel(el('model'),display,colors,result,cuts,+el('rotation').value,mode==='seam',options);
 el('joinValue').textContent=el('merge').value+'% · '+Number(el('limit').value).toFixed(0)+'° · '+result.panels.length+' pieces';
 const partner=mirrorInfo.pairs[selected];
 el('panelLine').textContent='P'+(selected+1)+' · '+result.panels[selected].angle+'° · '+(partner?(el('mirror').checked?'linked to ':'matches ')+'P'+(partner.j+1):'no paired panel')+' · '+['X','Y','Z'][mirrorInfo.axis]+' plane';
 if(el('paint')!==document.activeElement)el('paint').value=pieceColor(result.panels[selected])||blank;
 if(exploded)showAssembly();
 el('toggleFill').textContent=amount?'Show unstuffed model':'Preview stuffing';
 el('fillLevel').textContent=Math.round(amount*100)+'%';
 el('fillStatus').textContent=(amount?'Stuffed preview · '+Math.round(amount*100)+'% loading. ':'Unstuffed model · seams are editable. ')+(info.parts.length-info.open)+' closed part'+(info.parts.length-info.open===1?'':'s')+'. '+(info.open?info.open+(info.open===1?' open part uses':' open parts use')+' approximate bulging.':'');
 el('modelNote').textContent=[...(current.warnings||[]),!el('textures').checked?'Showing pattern colors.':current.surfaces?.some(s=>s?.coords)?'Base-color texture available.':current.surfaces?.some(Boolean)?'Material colors available.':'Showing pattern colors.'].join(' ');
 if(prepared.optionsFor!==result){
  el('piece').innerHTML=result.panels.map((p,i)=>'<option value="'+i+'">P'+(i+1)+'</option>').join('');
  prepared.optionsFor=result;
 }
 selected=Math.min(selected,result.panels.length-1);
 const panel=result.panels[selected],item=plan.items.find(o=>o.i===selected);
 el('piece').value=String(selected);
 const locked=String(locks.get(panel.faces.join(','))??'free');
 const picker=el('lock');
 if(picker.options&&![...picker.options].some(o=>o.value===locked))picker.add(new Option('Lock '+locked+'°',locked));
 picker.value=locked;
 el('direction').textContent='P'+(selected+1)+' · '+item.angle+'° · across '+weft+'% · down '+warp+'%'+panelStretch(panel,m,shell);
 el('usage').textContent='Layout length '+Math.ceil(plan.used)+' mm plus 32 mm for the scale check. '+plan.items.filter(o=>locks.has(result.panels[o.i].faces.join(','))).length+' locked.';
 if(el('flat').getContext){
  const center=item.points.reduce((sum,p)=>sum.map((x,j)=>x+p[j]/item.points.length),[0,0]);
  const flat={v:item.points.map(([x,y])=>[x-center[0],y-center[1],0]),f:panel.faces.map(i=>m.f[i].map(id=>panel.ids.indexOf(id)))};
  paintModel(el('flat'),flat,panel.faces.map(i=>colors[i]),{joined:new Set()},new Set(),0,false,{pitch:90,flat:true,surfaces:panel.faces.map(i=>surfaces?.[i])});
 }
 el('title').textContent=name;
 if(![width,length].every(v=>v>=40&&v<=20000))throw Error('Fabric dimensions must be 40–20,000 mm.');
 const sheetKey=[planKey,length,JSON.stringify([...painted])].join('|');
 if(exported?.layout!==result||exported.key!==sheetKey){
  let sheet;
  try{
   sheet=drawing(m,result,gap,width,length,false,plan);
  }catch(error){
   exported={layout:result,key:sheetKey,error:error.message};
   el('preview').innerHTML='';
   pattern='';
  }
  if(sheet){
  el('preview').setAttribute('viewBox',sheet.box);el('preview').innerHTML=sheet.body;pattern=sheet.source;
  exported={layout:result,key:sheetKey};
  }
 }
 if(exported.error){
  el('summary').textContent=result.panels.length+' pieces · '+exported.error;
  el('save').disabled=true;
  el('msg').textContent=exported.error;
  return;
 }
 el('preview').querySelectorAll?.('[data-piece]').forEach(g=>g.classList.toggle('chosen',+g.dataset.piece===selected));
 el('summary').textContent=result.panels.length+' pieces · '+gap+' mm allowance · '+width+' × '+length+' mm fabric';el('title').textContent=name;el('msg').textContent='';el('save').disabled=false;
 }catch(e){if(el('workflow').value==='plan')el('planStatus').textContent=e.message;if(el('workflow').value==='parts'){el('partStatus').textContent=e.message;el('preview').lastDraft=null}exported=null;el('fillStatus').textContent=e.message;el('msg').textContent=e.message;el('save').disabled=true;el('preview').innerHTML='';el('summary').textContent='Layout unavailable'}
}
const profiles={
 woven:[1,3,'Wovens usually give more on the bias. These straight-grain values are illustrative. Bias shear is outside this preview.'],
 minky:[0,15,'Classic Cuddle stretches across the width. The 15% value is an example; measure your backing and keep the nap consistent.'],
 jersey:[50,70,'Supplier example: Raspberry Creek four-way cotton/spandex jersey, 50% lengthwise and 70% crosswise. Test your own fabric at working load.'],
 custom:[0,0,'Enter the extension measured on your swatches.']
};
el('profileNote').textContent=profiles.woven[2];
el('material').onchange=()=>{
 const [warp,weft,note]=profiles[el('material').value];el('warp').value=warp;el('weft').value=weft;el('profileNote').textContent=note;render();
};
for(const id of ['warp','weft'])el(id).oninput=()=>{el('material').value='custom';el('profileNote').textContent=profiles.custom[2];render()};
el('reset').onclick=()=>{cuts.clear();forced.clear();el('feedback').textContent='';render()};
for(let id of ['rotation','limit','size','gap','fabricWidth','fabricLength','density','joins','turn'])el(id).oninput=render;
// Touch drags can send many inputs before the browser has painted a single frame.
let pendingFrame=0;
function queuePreview(){
 el('fillLevel').textContent=el('load').value+'%';
 if(!pendingFrame)pendingFrame=requestAnimationFrame(()=>{pendingFrame=0;render()});
}
el('load').oninput=el('load').onchange=queuePreview;
el('rotation').oninput=el('tilt').oninput=()=>{
 el('model').viewBasis=null;
 queuePreview();
};
el('toggleFill').onclick=()=>{el('load').value=Number(el('load').value)>0?'0':'50';queuePreview()};
el('shape').onchange=()=>{partState=null;planReset();name=el('shape').value;current=name==='Faceted sphere'?sphere():prism;cuts.clear();forced.clear();painted.clear();locks.clear();selected=0;el('feedback').textContent='';render()};
// Everything that belonged to the previous model is dropped.
function useModel(model,title){
 partState=null;planReset();
 current=model;
 name=title;
 el('shape').selectedIndex=-1;
 cuts.clear();forced.clear();painted.clear();locks.clear();
 selected=0;
 el('feedback').textContent='';
 el('model').viewBasis=null;
}
el('file').onchange=async e=>{
 const input=e.target;
 if(!input.files.length)return;
 input.disabled=true;
 el('msg').textContent='Reading model…';
 try{
  const imported=await importModel([...input.files],text=>{el('msg').textContent=text});
  useModel(imported.model,imported.name);
  const dense=current.f.length>1500;
  el('hideEdges').checked=dense;
  el('arrows').checked=!dense;
  el('rotation').value=current.rigged?165:25;
  el('tilt').value=current.rigged?8:27;
  el('zoom').value=100;
  useWorkflow(current.f.length>250?'plan':el('workflow').value);
  el('editor').scrollIntoView?.({block:'start'});
 }catch(err){
  el('msg').textContent=err.message;
 }finally{
  input.value='';
  input.disabled=false;
 }
};
el('save').onclick=()=>{let url=URL.createObjectURL(new Blob([pattern],{type:'image/svg+xml'})),a=document.createElement('a');a.href=url;a.download='selvedge-pattern.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
function selectPiece(i){selected=i;render()}
el('piece').onchange=()=>selectPiece(+el('piece').value);
el('preview').onclick=e=>{
 if(el('workflow').value==='plan'){pickPlanPiece(e.target.closest('[data-piece]')?.dataset.piece);return}
 const region=e.target.closest('[data-part]');
 if(region&&partState){partState.selected=+region.dataset.part;partState.note='';partState.anchor=null;render();return}
 const piece=e.target.closest('[data-piece]');
 if(piece)selectPiece(+piece.dataset.piece);
};
el('lock').onchange=()=>setAngle(el('lock').value);
function linked(){
 return el('mirror').checked?mirrorInfo.pairs[selected]:null;
}
function setAngle(value){
 const panels=prepared.result.panels;
 function apply(i,a){
  const k=panels[i].faces.join(',');
  if(value==='free')locks.delete(k);else locks.set(k,a);
 }
 apply(selected,Number(value));
 const pair=linked();
 if(pair)apply(pair.j,pair.mirror(Number(value)));
 render();
}
function rotateSelected(){setAngle((prepared.result.panels[selected].angle+90)%360)}
function paintSelected(color){
 const pair=linked();
 for(const i of pair?[selected,pair.j]:[selected]){
  const id=prepared.result.panels[i].faces.join(',');
  if(color)painted.set(id,color);else painted.delete(id);
 }
 render();
}
function editEdge(k){
 const {m,result}=prepared,edge=m.edges.get(k);
 const feedback=el('feedback');
 if(edge.faces.length<2){feedback.textContent='Outer edge. Select an edge shared by two faces.';return}
 const keys=new Set([k]);
 if(el('mirror').checked){
  const other=key(mirrorInfo.map[edge.a],mirrorInfo.map[edge.b]);
  if(m.edges.get(other)?.faces.length===2)keys.add(other);
 }
 const release=cuts.has(k)||forced.has(k),split=result.joined.has(k);
 const oldCuts=new Set(cuts),oldJoins=new Set(forced);
 for(const id of keys){
  cuts.delete(id);forced.delete(id);
  if(!release)(split?cuts:forced).add(id);
 }
 const trial=unfold(m,+el('limit').value,cuts,forced);
 if([...forced].some(id=>!trial.joined.has(id))){
  cuts=oldCuts;forced.clear();for(const id of oldJoins)forced.add(id);
  feedback.textContent='This join would conflict with another join or create a non-convex panel. Release a nearby join first.';
  return;
 }
 selected=trial.panels.findIndex(p=>p.faces.includes(edge.faces[0]));
 feedback.textContent=release?'Override released.':split?'Seam cut in red.':'Join locked in teal.';
 render();
}
function showAssembly(){
 const groups=assembly.groups;
 el('assemblyNote').textContent=assembly.separate?'Sew the smaller components first. Check their positions against the largest shell before closing it.':'One connected mesh. Prepare small panels first, then match numbered seams on the larger panels. Leave a turning gap.';
 if(prepared.list!==assembly){
  el('steps').innerHTML=groups.map((g,i)=>{
   const pieces=g.pieces.map(j=>'P'+(j+1)).join(', ');
   return '<li><button data-group="'+i+'">'+(assembly.separate?'Part '+(i+1)+' · ':'')+pieces+'</button></li>';
  }).join('');
  prepared.list=assembly;
 }
 for(const button of el('steps').querySelectorAll('[data-group]'))button.setAttribute('aria-pressed',+button.dataset.group===focusGroup);
}
el('steps').onclick=e=>{
 const button=e.target.closest('[data-group]');
 if(!button)return;
 focusGroup=+button.dataset.group;selected=assembly.groups[focusGroup].pieces[0];render();
};
const tips={
 pick:'Drag to orbit, pinch or scroll to zoom. Tap a face to edit its color or grain.',
 grain:'Tap a panel to turn its grain 90°. Arrows point along the fabric length.',
 seam:'Tap dashed edges to cut or solid edges to join. Tap red cuts or teal joins to release them.',
 explode:'Drag to orbit. Tap a numbered group or choose a step below to highlight it.'
};
for(const tool of Object.keys(tips))el(tool+'Mode').onclick=()=>{
 mode=tool;
 for(const id of Object.keys(tips))el(id+'Mode').setAttribute('aria-pressed',id===tool);
 el('guideText').textContent=tips[mode];
 el('feedback').textContent='';
 el('assembly').hidden=mode!=='explode';
 render();
};
el('merge').oninput=()=>{
 el('limit').value=1+1.74*Number(el('merge').value);
 queuePreview();
};
el('rotatePiece').onclick=rotateSelected;
el('applyPaint').onclick=()=>paintSelected(el('paint').value);
el('paint').onchange=el('applyPaint').onclick;
el('restorePaint').onclick=()=>paintSelected(null);
for(const id of ['mirror','axis','arrows','spread','hideEdges'])el(id).oninput=queuePreview;
el('optimize').onclick=()=>{el('turn').value='auto';render()};
el('homeView').onclick=()=>{const upright=current.rigged||el('workflow').value==='plan';el('model').viewBasis=null;el('rotation').value=upright?planYaw():25;el('tilt').value=upright?8:27;el('zoom').value=100;render()};
for(const id of ['zoom','textures'])el(id).oninput=queuePreview;
if(typeof bindParts==='function')bindParts();
if(typeof bindPlan==='function')bindPlan();
if(typeof bindOrbit==='function')bindOrbit(el('model'));
render();
