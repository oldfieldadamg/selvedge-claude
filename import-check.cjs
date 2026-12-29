const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {importModel}=vm.runInNewContext(fs.readFileSync('dist/geometry.js','utf8')+fs.readFileSync('dist/import.js','utf8')+';({importModel})',{DataView,TextDecoder,Uint8Array,atob});
function file(name,bytes){let b=Buffer.from(bytes);return {name,size:b.length,text:async()=>b.toString(),arrayBuffer:async()=>Uint8Array.from(b).buffer}}
async function check(){
 const positions=Buffer.from(new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]).buffer);
 const bin=Buffer.concat([positions,Buffer.from([0,1,2,0,2,3])]);
 const doc={asset:{version:'2.0'},buffers:[{byteLength:bin.length,uri:'data.bin'}],bufferViews:[{buffer:0,byteLength:48},{buffer:0,byteOffset:48,byteLength:6}],accessors:[{bufferView:0,type:'VEC3',componentType:5126,count:4},{bufferView:1,type:'SCALAR',componentType:5121,count:6}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],nodes:[{translation:[4,0,0],children:[1]},{mesh:0,scale:[2,1,1]}],scenes:[{nodes:[0]}]};
 async function square(files){let {model}=await importModel(files);assert.equal(model.f.length,2);assert.equal(model.v.length,4);assert.equal(model.v[2][0],6)}
 const gltf=()=>file('square.gltf',JSON.stringify(doc));
 await assert.rejects(importModel([gltf()]),/companion/);
 await square([gltf(),file('data.bin',bin)]);
 doc.buffers[0].uri='data:application/octet-stream;base64,'+bin.toString('base64');await square([gltf()]);
 delete doc.buffers[0].uri;
 function chunk(type,data,pad){const n=Math.ceil(data.length/4)*4,b=Buffer.alloc(8+n,pad);b.writeUInt32LE(n);b.writeUInt32LE(type,4);data.copy(b,8);return b}
 const glb=Buffer.concat([Buffer.alloc(12),chunk(0x4e4f534a,Buffer.from(JSON.stringify(doc)),32),chunk(0x004e4942,bin,0)]);
 glb.write('glTF');glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);await square([file('mesh.glb',glb)]);
 const stl=Buffer.alloc(134);stl.writeUInt32LE(1,80);stl.writeFloatLE(1,108);stl.writeFloatLE(1,124);
 // A triangle without area is left out instead of stopping the import.
 {const {model}=await importModel([file('flat.obj','v 0 0 0\nv 1 0 0\nv 0 1 0\nv .5 0 0\nf 1 2 3\nf 1 4 2')]);assert.equal(model.f.length,1)}
 for(const data of [stl,'solid sample\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid']){
  assert.equal((await importModel([file('triangle.stl',data)])).model.f.length,1);
 }
}
check().catch(e=>{console.error(e);process.exitCode=1});

async function texturedModel(){
 const context={DataView,Uint8Array,TextDecoder,atob,Blob,URL,
  Image:class{width=2;height=2;async decode(){}},
  document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData(){return {width:2,height:2,data:new Uint8Array(16)}}})})}};
 const read=vm.runInNewContext(fs.readFileSync('dist/geometry.js','utf8')+fs.readFileSync('dist/import.js','utf8')+';readGLTF',context);
 const data=new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1,0,0,1]);
 const model=await read({asset:{version:'2.0'},buffers:[{byteLength:60}],
  bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:24}],
  accessors:[{type:'VEC3',componentType:5126,bufferView:0,count:3},{type:'VEC2',componentType:5126,bufferView:1,count:3}],
  meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},material:0}]}],
  images:[{uri:'data:image/png;base64,AA=='}],textures:[{source:0}],
  materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}]},data.buffer,[]);
 assert.equal(model.surfaces[0].coords[2][1],1);
}
texturedModel().catch(e=>{console.error(e);process.exitCode=1});

// A sibling joint visited after the mesh must still affect its default pose.
async function riggedModel(){
 const data=new Float32Array([
  0,0,0, 1,0,0, 0,1,0,
  0,0,0,
  1,0,0,0, 1,0,0,0, 1,0,0,0,
  1,0,0,0, 0,1,0,0, 0,0,1,0, -2,0,0,1
 ]);
 const json={asset:{version:'2.0'},buffers:[{uri:'rig.bin',byteLength:data.byteLength}],
  bufferViews:[[0,36],[36,12],[48,48],[96,64]].map(([byteOffset,byteLength])=>({buffer:0,byteOffset,byteLength})),
  accessors:['VEC3','VEC4','VEC4','MAT4'].map((type,i)=>({type,bufferView:i,count:i===3?1:3,componentType:i===1?5121:5126})),
  nodes:[{mesh:0,skin:0},{translation:[5,0,0]}],skins:[{joints:[1],inverseBindMatrices:3}],
  meshes:[{primitives:[{attributes:{POSITION:0,JOINTS_0:1,WEIGHTS_0:2}}]}]};
 const {model}=await importModel([file('rig.gltf',JSON.stringify(json)),file('rig.bin',Buffer.from(data.buffer))]);
 assert.equal(model.v[1][0],4);
 assert.equal(model.v[2][2],1);
}
riggedModel().catch(e=>{console.error(e);process.exitCode=1});
// A model with too many triangles is simplified instead of refused.
(async()=>{
 const context=vm.createContext({DataView,TextDecoder,Uint8Array,Uint8ClampedArray,atob,setTimeout});
 vm.runInContext(['geometry','viewport','organic','surface','simplify','flatten','plan','reduce','import'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n;\n')+';globalThis.open=importModel',context);
 const n=68,faces=[],at=(i,j)=>{const a=2*Math.PI*(i%n)/n,b=2*Math.PI*(j%n)/n;return [(10+4*Math.cos(b))*Math.cos(a),(10+4*Math.cos(b))*Math.sin(a),4*Math.sin(b)]};
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)faces.push([at(i,j),at(i+1,j),at(i+1,j+1)],[at(i,j),at(i+1,j+1),at(i,j+1)]);
 const view=new DataView(new ArrayBuffer(84+50*faces.length));view.setUint32(80,faces.length,true);
 faces.forEach((t,i)=>t.flat().forEach((x,k)=>view.setFloat32(84+50*i+12+4*k,x,true)));
 const said=[],{model}=await context.open([{name:'ring.stl',size:view.byteLength,arrayBuffer:async()=>view.buffer}],text=>said.push(text));
 assert(faces.length>9000&&model.f.length<=5000&&model.f.length>4000,'Got '+model.f.length);
 assert.match(said.join(),/Simplifying 9,248 triangles/);assert.match(model.warnings.join(),/9,248/);
 assert(Math.abs(Math.max(...model.v.map(p=>p[0]))-14)<.1,'The size changed');
 const far=Math.max(...model.v.map(([x,y,z])=>Math.abs(Math.hypot(Math.hypot(x,y)-10,z)-4)));assert(far<.15,'The ring moved by '+far);
 console.log('PASS detailed import');
})().catch(error=>{console.error(error);process.exitCode=1});
