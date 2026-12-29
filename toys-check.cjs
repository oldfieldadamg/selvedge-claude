// Classic toys, decomposed the way a sewer would. Run one with
// node toys-check.cjs teddy, or teddy@turn20 for a variant, or all without a name.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{toy}=require('./toys.cjs');
// The most patterns, pieces to cut and seams each toy may take, its separately
// stuffed parts, and how far the sewn shape may be off, in hundredths of its size.
const LIMITS={
 teddy:[12,18,13,7,1.3],
 ragdoll:[11,16,16,5,0.9],
 bunny:[12,19,12,8,1.1],
 elephant:[12,21,12,8,1.0],
 dog:[11,18,13,6,1.0],
 octopus:[12,21,11,9,1.8],
 whale:[8,11,7,4,1.1],
 fish:[1,2,1,1,2.3],
 bird:[8,12,12,3,1.6],
 longneck:[10,18,10,7,0.9],
 gingerbread:[2,2,1,1,2.2],
 star:[2,2,1,1,1.8],
 heart:[2,2,1,1,3.9],
 ball:[2,5,4,1,2.5],
 snake:[1,2,1,1,0.6],
};
// The same toy turned, built from other triangles, roughened or listed in another order.
const SAME=['teddy','ragdoll','elephant','whale','star'],HOW=['turn20','fine','noise','mix'];
function read(name){
 const [kind,how]=name.split('@'),model=toy(kind,how==='fine'?1.7:2);let seed=7;const chance=()=>(seed=seed*16807%2147483647)/2147483647-.5;
 if(how==='turn20'){const c=Math.cos(.35),s=Math.sin(.35);model.v=model.v.map(([x,y,z])=>[c*x-s*y,s*x+c*y,z])}
 if(how==='noise')model.v=model.v.map(p=>p.map(x=>x+.7*chance()));
 if(how==='mix'){const n=model.f.length,order=[...Array(n).keys()].sort((a,b)=>a*7919%n-b*7919%n);model.f=order.map(i=>model.f[i]);model.surfaces=order.map(i=>model.surfaces[i])}
 return model;
}
function crossing(l){
 const n=l.length,turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  if(!i&&j===n-1)continue;const a=l[i],b=l[i+1],c=l[j],d=l[(j+1)%n];
  if(turn(a,b,c)*turn(a,b,d)<-1e-9&&turn(c,d,a)*turn(c,d,b)<-1e-9)return true;
 }
 return false;
}
function check(name){
 const code=['geometry','shell','viewport','organic','surface','simplify','flatten','cut-lessons','shapes','plan','reduce','pieces','details','sewing','sewn','remold','bulges','sheet'].map(n=>fs.readFileSync(__dirname+'/dist/'+n+'.js','utf8')).join('\n;\n');
 // A plain function instead of a vm context: global lookups there are slow.
 const {planModel,draftSheet}=new Function('document',code+'\n;return {planModel,draftSheet}')({getElementById:()=>null});
 const plan=planModel(read(name)),[patterns,cut,seams,parts,off]=LIMITS[name.split('@')[0]],loose=name.includes('@')?1.35:1;
 const has=[plan.pieces.length,plan.pieces.reduce((n,p)=>n+p.copies,0),plan.seams.length,plan.parts.reduce((n,p)=>n+(p.pair?2:1),0),+plan.sewn.mean.toFixed(2)];
 const text=name.padEnd(18)+has[0]+' patterns, '+has[1]+' to cut, '+has[2]+' seams, '+has[3]+' parts, sewn shape off by '+has[4]+'%';
 assert.equal(plan.gap,0,text+' · part of the surface has no pattern');
 assert.equal(plan.mirror.axis,0,text+' · left and right should match');
 [patterns,cut,seams].forEach((most,k)=>assert(has[k]<=Math.ceil(most*loose),text+' · expected at most '+[patterns,cut,seams]));
 assert.equal(has[3],parts,text+' · expected '+parts+' parts');
 assert(has[4]<=off*loose,text+' · expected at most '+off+'%');
 for(const p of plan.pieces)assert(!crossing(p.shape.outline),text+' · '+p.name+' has an outline that crosses itself');
 // Two edges sewn together match within 1.5%, and the pages can be drawn.
 for(const s of plan.seams)if(s.sides[1])assert(Math.abs(s.sides[0].length-s.sides[1].length)<=Math.max(.35,.015*s.sides[0].length),text+' · seam '+s.id+' does not match');
 assert(draftSheet(plan,{size:250,gap:6,width:1500,height:3000}).source.length>1000);
 return text;
}
if(process.argv[2])console.log('PASS',check(process.argv[2]));
else{
 const todo=[...Object.keys(LIMITS),...SAME.flatMap(n=>HOW.map(h=>n+'@'+h))],next=()=>{const name=todo.shift();if(!name)return;const run=spawn(process.execPath,[__filename,name],{stdio:'inherit'});run.on('exit',code=>{if(code)process.exitCode=1;next()})};
 for(let i=0;i<Math.max(1,Math.min(4,require('node:os').cpus().length-1));i++)next();
}
