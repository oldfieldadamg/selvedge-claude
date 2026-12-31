// The page itself: the open model, the file picker and the test shapes. What
// happens with the model is in planner.js, the simple steps are in easy.js.
const el=id=>document.getElementById(id);
const blank='#bfc6c7';
let current=null,name='',pattern='';

// Simple bodies to sew and measure before trusting a bigger pattern.
function testShape(kind){
 if(kind==='avocado')return {model:exampleModel(),title:'Avocado'};
 const v=[],f=[],box=kind==='box',n=box?10:40,m=box?10:24;
 if(box){
  // Six faces of small squares, 100 by 70 by 70, that share their edges.
  const at=new Map(),size=[50,35,35],point=p=>{const k=p.join();if(!at.has(k))at.set(k,v.push(p.map((x,i)=>(2*x/n-1)*size[i]))-1);return at.get(k)};
  for(let axis=0;axis<3;axis++)for(const end of [0,n])for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   const [a,b,c,d]=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([p,q])=>{const r=[0,0,0];r[axis]=end;r[(axis+1)%3]=p;r[(axis+2)%3]=q;return point(r)});
   f.push(...end?[[a,b,c],[a,c,d]]:[[a,c,b],[a,d,c]]);
  }
 }else{
  v.push([0,0,-50]);
  for(let j=1;j<m;j++)for(let i=0;i<n;i++){const a=2*Math.PI*i/n,b=Math.PI*j/m;v.push([50*Math.sin(b)*Math.sin(a),50*Math.sin(b)*Math.cos(a),-50*Math.cos(b)])}
  v.push([0,0,50]);const id=(j,i)=>1+(j-1)*n+i%n,top=v.length-1;
  for(let i=0;i<n;i++){f.push([0,id(1,i),id(1,i+1)],[top,id(m-1,i+1),id(m-1,i)]);for(let j=1;j<m-1;j++)f.push([id(j,i),id(j+1,i),id(j+1,i+1)],[id(j,i),id(j+1,i+1),id(j,i+1)])}
 }
 return {model:{v,f,surfaces:f.map(()=>({color:[226,196,150]})),up:2},title:box?'Test box':'Test ball'};
}
function render(){
 if(easyMode()){drawEasy();return}
 try{drawPlan()}
 catch(error){el('msg').textContent=error.message;el('save').disabled=true}
}
// Dragging can send many events before the browser has painted a single frame.
let pendingFrame=0;
function queuePreview(){
 if(!pendingFrame)pendingFrame=requestAnimationFrame(()=>{pendingFrame=0;render()});
}
// Everything that belonged to the previous model is dropped.
function useModel(model,title){
 planReset();current=model;name=title;
 el('model').viewBasis=null;el('planUp').value='auto';
}
function openAdvanced(model,title){useModel(model,title);el('homeView').onclick();el('editor').scrollIntoView?.({block:'start'})}
function bindPage(){
 for(const id of ['size','gap','fabricWidth','fabricLength'])el(id).oninput=render;
 el('rotation').oninput=el('tilt').oninput=()=>{el('model').viewBasis=null;queuePreview()};
 el('zoom').oninput=queuePreview;
 el('homeView').onclick=()=>{el('model').viewBasis=null;el('rotation').value=easyMode()?easyYaw():planYaw();el('tilt').value=8;el('zoom').value=100;render()};
 el('shape').onchange=()=>{if(!el('shape').value)return;const {model,title}=testShape(el('shape').value);openAdvanced(model,title)};
 el('file').onchange=async e=>{
  const input=e.target;if(!input.files.length)return;
  input.disabled=true;el('msg').textContent='Reading the model…';
  try{const opened=await importModel([...input.files],text=>{el('msg').textContent=text});el('shape').value='';el('msg').textContent='';openAdvanced(opened.model,opened.name)}
  catch(error){el('msg').textContent=error.message}
  finally{input.value='';input.disabled=false}
 };
 el('save').onclick=()=>saveFile(pattern,'image/svg+xml',fileName(plushName(name))+'-plush-pattern.svg');
 el('preview').onclick=e=>pickPlanPiece(e.target.closest('[data-piece]')?.dataset.piece);
 bindOrbit(el('model'));
}
bindPage();bindPlan();
