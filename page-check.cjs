// The page: one shared scope, the 3D view, and planning in background workers
// with the test shapes. Run: node page-check.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync('dist/'+n,'utf8'),html=read('index.html'),scripts=[...html.matchAll(/<script src="([^"?]+)\?v=(\w+)"/g)];
const say=text=>console.log('PASS '+text);

// Every file shares one scope, so no two may define the same name.
const owner=new Map(),all=scripts.map(([,file])=>read(file)).join('\n;\n');
for(const [,file] of scripts)for(const m of read(file).matchAll(/^(?:async )?(?:function\*?|const|let|class) +([\w$]+)/gm)){assert(!owner.has(m[1])||owner.get(m[1])===file,m[1]+' is defined in both '+owner.get(m[1])+' and '+file);owner.set(m[1],file)}
// One version everywhere, or browsers mix old and new files.
const versions=new Set([...html.matchAll(/\?v=(\w+)/g),...all.matchAll(/\?v=(\w+)/g),...read('planner-worker.js').matchAll(/\?v=(\w+)/g)].map(m=>m[1]));
assert.equal(versions.size,1,'versions differ: '+[...versions]);
// Every element the scripts ask for exists on the page or in a simple screen.
const ids=new Set([...(html+all).matchAll(/\bid=\\?"([\w-]+)/g)].map(m=>m[1]));
for(const [,id] of all.matchAll(/\bel\('([\w-]+)'\)/g))assert(ids.has(id),'no element '+id);
say('names, versions and elements agree');

const view=['geometry','viewport'].map(n=>read(n+'.js')).join('\n');
vm.runInNewContext(view+`
const box={v:[],f:[]};
for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])box.v.push([x*30,y*20,z*25]);
for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])box.f.push([a,b,c],[a,c,d]);
let rgba,size;
const canvas={clientWidth:300,getContext:()=>({createImageData:(w,h)=>{size=[w,h];return {data:new Uint8ClampedArray(w*h*4)}},putImageData(img){rgba=img.data}}),getBoundingClientRect:()=>({left:0,top:0,width:300,height:310})};
const colors=box.f.map((_,i)=>'#'+(i*20+16).toString(16).padStart(2,'0')+'8877');
for(const yaw of [-150,-45,0,25,90,160]){
 paintModel(canvas,box,colors,{yaw});const normal=rgba.slice();
 paintModel(canvas,{...box,f:box.f.slice().reverse()},colors.slice().reverse(),{yaw});
 let different=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i]!==normal[i])different++;
 assert(different<12,'Visible surfaces depend on draw order');
}
// A tap names the face, and the seam when it is close to one. Red marks it.
let hit=null;const seam=key(6,7),show=marked=>paintModel(canvas,box,colors,{pitch:0,joined:new Set(),marked,tap:x=>{hit=x}});
show(new Set([seam]));let red=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i]===192&&rgba[i+1]===47)red++;assert(red>0,'the marked seam is red');
canvas.onclick({clientX:150,clientY:160});assert(hit&&box.f[hit.face]);assert(!hit.edge||hit.edge.includes('-'));
hit=null;canvas.onclick({clientX:2,clientY:2});assert.equal(hit,null,'taps beside the model do nothing');
canvas.dragged=true;canvas.onclick({clientX:150,clientY:160});assert.equal(hit,null,'turning the model is not a tap');
// Textures are read at the right place.
paintModel(canvas,{v:[[-1,-1,0],[1,-1,0],[0,1,0]],f:[[0,1,2]]},['#ffffff'],{pitch:90,surfaces:[{coords:[[0,0],[1,0],[0,1]],color:[255,255,255],image:{width:1,height:1,data:[15,120,210,255]}}]});
const mid=(155*size[0]+150)*4;assert.equal(rgba[mid],15);assert.equal(rgba[mid+2],210);
// A front-facing marker travels along with the finger, even over the poles.
for(const tilt of [-90,-70,0,27,90]){
 let basis=initialView(25,tilt);
 for(const [dx,dy] of [[-35,0],[0,40],[40,0],[0,-50],[0,250],[-25,0]]){
  const marker=basis[2];basis=swipeView(basis,dx,dy,115);
  const x=dot(basis[0],marker),y=dot(basis[1],marker);
  assert(x*dx+y*dy>0);assert(Math.abs(x*dy-y*dx)<1e-9);for(const row of basis)assert(Math.abs(len(row)-1)<1e-10);
 }
}`,{assert,window:{devicePixelRatio:1}});
say('3D view: draw order, taps, textures, swipes');

// The browser's database, reduced to what the page uses.
function shelf(){
 const data=new Map(),later=f=>setImmediate(f);
 const at=n=>{const m=data.get(n),ask=result=>({result});return {put:x=>(m.set(x.id,structuredClone(x)),ask()),get:id=>ask(structuredClone(m.get(id))),getAll:()=>ask([...m.values()].map(x=>structuredClone(x))),delete:id=>(m.delete(id),ask())}};
 return {open(){const ask={result:{createObjectStore:n=>data.set(n,new Map()),transaction:()=>{const t={objectStore:at};later(()=>t.oncomplete());return t}}};later(()=>{ask.onupgradeneeded();ask.onsuccess()});return ask}};
}
// The real worker file, with the scripts it loads put in front of it.
const [,list]=read('planner-worker.js').match(/^importScripts\(\.\.\.\[([^\]]+)\]/),workerCode=list.match(/[\w-]+/g).map(n=>read(n+'.js')).join('\n;\n')+'\n;'+read('planner-worker.js').replace(/^importScripts.*$/m,'');
const workerFile=post=>new Function('postMessage','let onmessage;'+workerCode+'\n;return data=>onmessage({data})')(post);
// The advanced page with a stand-in for the browser. `helpers` says whether
// background workers exist; they run the real worker file.
function openPage(helpers){
 const ui=new Map(),jobs={started:0,open:0};
 for(const [,tag,id] of html.matchAll(/<(\w+[^>]*?\bid="([^"]+)"[^>]*)>/g)){
  const pick=tag.startsWith('select')&&html.split('id="'+id+'"')[1].split('</select>')[0].match(/value="([^"]*)" selected/)?.[1]||tag.startsWith('select')&&html.split('id="'+id+'"')[1].match(/value="([^"]*)"/)?.[1]||undefined;
  ui.set(id,{value:pick??tag.match(/value="?([\d.-]+)/)?.[1]??'',get valueAsNumber(){return Number(this.value)},clientWidth:300,lastChild:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},querySelectorAll:()=>[],querySelector:()=>null,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
 }
 // Like a real menu, these forget a value they do not offer.
 for(const id of ['planUp','cloth','level','planMirror']){
  const offered=[...html.split('id="'+id+'"')[1].split('</select>')[0].matchAll(/value="([^"]*)"/g)].map(m=>m[1]),box=ui.get(id);let now=box.value;assert(offered.includes(now),id);
  Object.defineProperty(box,'value',{get:()=>now,set:v=>{now=offered.includes(String(v))?String(v):''}});
 }
 ui.get('easy').addEventListener=null;
 class Worker{
  constructor(){
   jobs.started++;jobs.open++;this.take=workerFile(data=>{const copy=structuredClone(data);setImmediate(()=>this.dead||this.onmessage({data:copy}))});
  }
  postMessage(data){const copy=structuredClone(data);setImmediate(()=>this.dead||this.take(copy))}
  terminate(){if(!this.dead)jobs.open--;this.dead=true}
 }
 const nothing=()=>{},classes={toggle:nothing,add:nothing,remove:nothing},canvas=()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:nothing}),toDataURL:()=>'data:,'});
 const browser={requestAnimationFrame:f=>setImmediate(f),window:{devicePixelRatio:1},navigator:{hardwareConcurrency:4},location:{protocol:helpers?'https:':'file:',hash:''},history:{pushState:nothing},localStorage:{getItem:()=>null,setItem:nothing,removeItem:nothing},indexedDB:shelf(),document:{body:{classList:classes},getElementById:id=>ui.get(id)??null,createElement:canvas},Worker:helpers?Worker:undefined};
 // As plain functions, because a vm context makes every shared name slow.
 const inside=new Function(...Object.keys(browser),all+'\n;return code=>eval(code)')(...Object.values(browser));
 const run=inside,wait=async test=>{const end=Date.now()+90000;while(!run(test)){assert(Date.now()<end,'timed out: '+test);await new Promise(done=>setTimeout(done,15))}};
 return {ui,jobs,run,wait,set(id,value,event='onchange'){ui.get(id).value=String(value);ui.get(id)[event]?.({target:ui.get(id)})}};
}
const mm=t=>+t.match(/width="([\d.]+)mm"/)[1];
(async()=>{
 // Test shapes come out in the size asked for, with and without workers.
 for(const [kind,helpers] of [['box',false],['ball',true]]){
  const p=openPage(helpers);p.set('fabricLength',2500,'oninput');p.set('shape',kind);await p.wait('planState?.plan||planState?.error');
  assert(!p.run('planState.error'),p.run('planState.error'));assert.equal(p.ui.get('save').disabled,false,p.ui.get('msg').textContent);
  assert.equal(p.jobs.started>0,helpers);
  const plan=p.run('planState.plan'),wide=k=>{const x=plan.mesh.v.map(q=>q[k]);return Math.max(...x)-Math.min(...x)},around=[0,1,2].map(wide).sort((a,b)=>b-a);
  assert(Math.abs(around[0]-100)<3&&Math.abs(around[2]-(kind==='box'?70:100))<4,kind+' measures '+around.map(x=>x.toFixed(1)));
  assert.equal(mm(p.run('pattern')),+p.ui.get('fabricWidth').value);
  // Impossible fabric is refused in words, and a wider one works again.
  p.set('fabricWidth',30,'oninput');assert.equal(p.ui.get('save').disabled,true);assert.match(p.ui.get('msg').textContent+p.ui.get('summary').textContent,/wid|fabric/i);
  p.set('fabricLength',2500,'oninput');p.set('fabricWidth',1500,'oninput');assert.equal(p.ui.get('save').disabled,false);assert.equal(mm(p.run('pattern')),1500);
  say(kind+(helpers?' with':' without')+' workers: '+plan.pieces.length+' pieces, measures '+around.map(x=>x.toFixed(0)).join(' × '));
 }
 // Levels are planned once each, and going back to one is instant.
 const p=openPage(true);p.set('shape','avocado');p.run('planning.all=true');await p.wait('planLevels().every(o=>o.state?.plan)');
 assert(p.jobs.open<=2,'at most two workers on a four-core machine');const before=p.run('planning.task');
 for(const level of ['easy','detailed','medium']){p.set('level',level);assert(p.run('planState.plan&&planState.options.level')===level,'instant change to '+level)}
 // Chosen colors stay when the plan changes.
 p.run("chooseColor(0,'#123456')");p.set('level','easy');assert(Object.values(p.run('planState.colors')).includes('#123456'),'the color follows');
 assert.equal(p.run('planning.task'),before,'nothing was planned twice');
 // The fabric sets the seam allowance until someone types another one.
 p.set('cloth','cotton');assert.equal(+p.ui.get('gap').value,8);p.set('cloth','jersey');assert.equal(+p.ui.get('gap').value,6);p.ui.get('gap').value='10';p.set('cloth','minky');assert.equal(+p.ui.get('gap').value,10);
 // A saved project comes back as it was: model, choices, plan and sewing place.
 p.run("newProject();planning.wishes=[];easy.sized=true;easy.sewing={version:1,project:project.id,id:'x',at:3,steps:[1,2,3,4,5,6],ticks:{A:true},title:'Avocado'}");p.set('size',230,'oninput');await p.wait('planState.plan');
 const kept=JSON.parse(p.run("JSON.stringify([project.id,planState.id,cutCount(planState.plan),planState.colors,name,current.f.length,+el('size').value])"));
 await p.run('saveProject()');p.run("planReset();useModel(testShape('box').model,'Box');easy.sewing=null;el('size').value='100'");await p.run('openProject('+JSON.stringify(kept[0])+')');
 assert.deepEqual(JSON.parse(p.run("JSON.stringify([project.id,planState.id,cutCount(planState.plan),planState.colors,name,current.f.length,+el('size').value])")),kept,'the project changed');
 assert.equal(p.run('easy.sewing.at'),3);assert.equal(p.run("onShelf(['projects'],'readonly',at=>at('projects').getAll())").constructor.name,'Promise');
 await p.run("sewnProject(project.id)");await p.run('showProjects()');assert.equal(p.run('easy.projects.length'),1);assert.equal(p.run('easy.projects[0].sewing'),null);assert.equal(p.run('easy.projects[0].choices.screen'),'make');await p.run("dropProject(easy.projects[0].id)");await p.run('showProjects()');assert.equal(p.run('easy.projects.length'),0);
 // A model opened while the last one is still being saved is not taken for saved.
 p.run('newProject()');const saving=p.run('saveProject()');p.run('newProject()');await saving;assert(!p.run('project.stored'),'the new project still has to be stored');
 say('projects open as they were saved');
 // A change that leaves no pattern at all is taken back with a reason.
 p.run("(easy.was=planState.plan,easy.trying=0,planning.wishes=[{do:'join',a:[0,0,0],b:[1,0,0]}],planState=planFor(),planState.tried=[{failed:'no pattern'}],finishPlan(planState))");
 assert.equal(p.run('planning.wishes.length'),0);assert.match(p.run('easy.said'),/stay as they were/);assert(p.run('planState.plan'),'the old plan is back');
 // Every way a model can stand can be chosen, also by turning it around.
 p.run('planReset()');
 for(let up=0;up<12;up++){p.run('chooseUp('+up+')');assert.equal(p.run('upChosen()'),up);assert.equal(p.run('planState.up'),up)}
 const nose=()=>p.run('standing().v[0]'),from=nose();p.run('chooseUp((upChosen()+6)%12)');const to=nose();assert(Math.abs(from[1]+to[1])<1e-6&&Math.abs(from[2]-to[2])<1e-6,'turned around, still upright');
 say('all 12 ways to stand');
 // Changing the choice stops work nobody waits for, and a new model stops all.
 p.run('planReset()');assert.equal(p.jobs.open,0);
 say('levels, colors, allowance and workers');
})().catch(e=>{console.error(e);process.exit(1)});
