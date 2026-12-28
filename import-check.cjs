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
