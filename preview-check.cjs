const fs=require('node:fs'), vm=require('node:vm'),assert=require('node:assert/strict');
const scripts=['geometry','shell','viewport'].map(name=>fs.readFileSync('dist/'+name+'.js','utf8')).join('\n');
const fixture=fs.readFileSync('dist/app.js','utf8').split('const prism=')[1].split('function sphere')[0];
vm.runInNewContext(scripts+'\nconst prism='+fixture+`
const m=meshData(prism),r=unfold(m,1,new Set()),vol=shellVolume(m);
assert(Math.abs(vol-100*900*Math.sqrt(3))<1e-6);
assert.equal(shellVolume({...m,f:m.f.slice(1)}),0);
const p=inflate(m,r,.5,0,15,false,vol),turned=inflate(m,r,.5,0,15,true,vol);
assert(shellVolume(p)>vol);assert.notDeepEqual(p.v,turned.v);assert(p.v.flat().every(Number.isFinite));
let rgba;
const canvas={clientWidth:300,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(img){rgba=img.data}})};
const colors=m.f.map((_,i)=>['#aa8877','#bb9977','#ccaa77','#ccaa77','#ddaa77','#ddaa77','#eeaa77','#eeaa77'][i]);
for(const angle of [-150,-45,0,25,90,160]){
 paintModel(canvas,m,colors,r,new Set(),angle,false);const normal=rgba.slice();
 paintModel(canvas,{...m,f:m.f.slice().reverse()},colors.slice().reverse(),r,new Set(),angle,false);
 let different=0;for(let i=0;i<rgba.length;i+=4)if(rgba[i]!==normal[i])different++;
 assert(different<12,'Visible surfaces depend on draw order');
}
`,{assert,window:{devicePixelRatio:1}});

// A front-facing marker must travel along the screen drag even over the poles.
vm.runInNewContext(scripts+`
for(const tilt of [-90,-70,0,27,90]){
 let basis=initialView(25,tilt);
 for(const [dx,dy] of [[-35,0],[0,40],[40,0],[0,-50],[0,250],[-25,0]]){
  const marker=basis[2];
  basis=swipeView(basis,dx,dy,115);
  const x=dot(basis[0],marker),y=dot(basis[1],marker);
  assert(x*dx+y*dy>0);
  assert(Math.abs(x*dy-y*dx)<1e-9);
  for(const row of basis)assert(Math.abs(len(row)-1)<1e-10);
 }
}
`,{assert});
