const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=['geometry','shell','viewport','import'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+`
const one=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],faces=[[0,2,1],[0,1,3],[1,2,3],[0,3,2]];
const mesh=meshData({v:[...one,...one.map(([x,y,z])=>[x+2,y,z]),[6,0,0],[7,0,0],[6,1,0]],
 f:[...faces,...faces.map(t=>t.map(i=>i+4).reverse()),[8,9,10]]});
const info=analyzeParts(mesh),layout=unfold(mesh,1,new Set());
assert.equal(info.parts.length,3);
assert.equal(info.open,1);
assert(Math.abs(filledLitres(mesh,info)*1e6-1/3)<1e-7);
const p=layout.panels[0],lock=new Map([[p.faces.join(','),45]]);
packPanels(layout.panels,1,90,'auto',lock);
assert.equal(p.angle,45);
const shell=inflate(mesh,layout,.6,1,15,false,info);
assert(filledLitres(shell,info)>filledLitres(mesh,info));
assert(shell.v[8][2]>0);
assert(panelStretch(p,mesh,shell).includes('%'));
const uv=[[0,0],[1,0],[0,1]];
assert.equal(triangleUV(uv,3)[0][0],.5);
let frame;
const canvas={clientWidth:320,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(img){frame=img.data}})};
paintModel(canvas,{v:[[-1,-1,0],[1,-1,0],[0,1,0]],f:[[0,1,2]]},['#ffffff'],{joined:new Set()},new Set(),0,false,{pitch:90,surfaces:[{coords:uv,color:[255,255,255],image:{width:1,height:1,data:[15,120,210,255]}}]});
const at=(155*320+160)*4;
assert.equal(frame[at],15);assert.equal(frame[at+2],210);
`,{assert,window:{devicePixelRatio:1}});
