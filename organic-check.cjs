const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
// Two lobes and a narrow waist, with no materials, joints, or scene hierarchy.
const v=[],f=[],n=16;
[.4,1,.82,.25,.82,1,.4].forEach((r,j)=>{
 for(let i=0;i<n;i++){
  const t=2*Math.PI*i/n,a=j*n+i,b=j*n+(i+1)%n;
  v.push([20*(j-3),20*r*Math.cos(t),20*r*Math.sin(t)]);
  if(j)f.push([a-n,b-n,a],[b-n,b,a]);
 }
});
for(let i=0;i<n;i++){
 const b=(i+1)%n;
 f.push([112,b,i],[113,96+i,96+b]);
}
v.push([-65,0,0],[65,0,0]);
let cache;
const ctx=vm.createContext({postMessage:data=>cache=structuredClone(data)});
function run(file){vm.runInContext(fs.readFileSync('dist/'+file.split('?')[0],'utf8'),ctx)}
ctx.importScripts=(...paths)=>paths.forEach(run);
run('segmentation-worker.js');
ctx.onmessage({data:{v,f}});
assert(!cache.error,cache.error);
const m=ctx.meshData({v,f}),info=ctx.analyzeParts(m);
const labels=ctx.segmentSurface(m,info,2,cache);
const groups=ctx.regionList(labels);
assert.equal(groups.length,2);
assert.notEqual(labels[0],labels[191]);
for(const g of groups){
 assert.equal(g.faces.length,112);
 g.profile=ctx.sectionProfile(m,g.faces);
 g.count=4;
}
const single=ctx.segmentSurface(m,info,1,cache);
assert.equal(new Set(single).size,1);
assert.equal(new Set(ctx.splitPart(cache.graph,single,0,191)).size,2);
const draft=ctx.draftParts(groups,600,1000,6);
assert.equal(draft.count,8);
assert.match(draft.source,/ Q/);
assert.doesNotMatch(draft.source,/NaN|Infinity/);
assert(draft.wide<=600&&draft.required<=1000);
