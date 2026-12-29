const fs=require('fs'),assert=require('assert'),vm=require('vm');
const ui=new Map();const document={getElementById(id){if(!ui.has(id))ui.set(id,{value:1,valueAsNumber:id.startsWith('fabric')?500:id==='size'?100:6,setAttribute(){}});return ui.get(id)}};
vm.runInNewContext(['geometry.js','shell.js','app.js'].map(f=>fs.readFileSync('dist/'+f,'utf8')).join('\n')+`
assert(!el('save').disabled);assert(pattern.includes('mm"'));
const m=meshData(prism),r=unfold(m,1,new Set());assert.equal(r.panels.length,5);
const sheet=drawing(m,r,6,450,500);
assert(sheet.source.includes('width="450mm" height="500mm"'));
assert.throws(()=>drawing(m,r,6,40,500),/width/);
assert.throws(()=>drawing(m,r,6,450,40),/length/);
for(const p of r.panels){p.points.forEach((q,i)=>{let j=(i+1)%p.ids.length;assert(Math.abs(len(sub(q,p.points[j]))-len(sub(m.v[p.ids[i]],m.v[p.ids[j]])))<1e-7)})}
assert.equal(unfold(m,1,new Set(r.joined)).panels.length,8);
assert.equal(parseOBJ('v 0 0 0\\nv 1 0 0\\nv 0 1 0\\nf -3 -2 -1').f.length,1);
assert.deepEqual(offset([[0,0],[100,0],[100,60],[0,60]],6),[[-6,-6],[106,-6],[106,66],[-6,66]]);
assert(unfold(meshData(sphere()),50,new Set()).panels.length>1);`,{document,assert,paintModel(){}});
// Every file shares one scope, so no two may define the same name.
const owner=new Map(),shared=fs.readFileSync('dist/index.html','utf8').match(/src="[\w-]+\.js/g).map(x=>x.slice(5));
for(const file of shared)for(const m of fs.readFileSync('dist/'+file,'utf8').matchAll(/^(?:async )?(?:function\*?|const|let|class) +([\w$]+)/gm)){assert(!owner.has(m[1])||owner.get(m[1])===file,m[1]+' is defined in both '+owner.get(m[1])+' and '+file);owner.set(m[1],file)}
