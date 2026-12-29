// Static geometry only. Weld matching positions so normals and UV splits do not become cuts.
function triangleBuilder(limit=MODEL_MOST) {
 const v=[], f=[], positions=new Map();
 function add(points) {
  if(f.length>=limit) throw Error('This model has more than '+limit.toLocaleString('en-US')+' triangles. Reduce it in a 3D editor first.');
  const face=points.map(p=>{
   if(p.length!==3 || !p.every(Number.isFinite)) throw Error('Invalid vertex coordinates.');
   const k=p.join(',');
   if(!positions.has(k)){positions.set(k,v.length);v.push(p)}
   return positions.get(k);
  });
  f.push(face);
 }
 return {add,finish(){if(!f.length) throw Error('No triangles found.');return {v,f}}};
}
function readSTL(bytes){
 const view=new DataView(bytes), mesh=triangleBuilder();
 if(bytes.byteLength>=84 && 84+50*view.getUint32(80,true)===bytes.byteLength){
  for(let i=84;i<bytes.byteLength;i+=50) mesh.add([12,24,36].map(offset=>[0,4,8].map(axis=>view.getFloat32(i+offset+axis,true))));
 }else{
  const data=new TextDecoder().decode(bytes);
  if(!/^\s*solid\b/i.test(data))throw Error('Invalid binary STL length or ASCII STL header.');
  for(const facet of data.matchAll(/\bfacet\b([\s\S]*?)\bendfacet\b/gi)){
   const pts=Array.from(facet[1].matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi),m=>m.slice(1).map(Number));
   if(pts.length!==3)throw Error('Expected three vertices per STL facet.');
   mesh.add(pts);
  }
 }
 return mesh.finish();
}
// Colors in an OBJ come from a material file, from a picture chosen with it, or
// from numbers behind each corner. `images` maps file names to pixels.
function readMTL(text){
 const list=new Map();let m=null;
 for(const line of text.split(/\r?\n/)){
  const [,tag,rest]=line.trim().match(/^(\S+)\s+(.*)$/)||[];
  if(tag==='newmtl')list.set(rest.trim(),m={color:[255,255,255],map:null});
  else if(m&&tag==='Kd'){const c=rest.trim().split(/\s+/).map(Number);if(c.length>2&&c.every(Number.isFinite))m.color=c.slice(0,3).map(x=>Math.round(255*Math.max(0,Math.min(1,x))**(1/2.2)))}
  // Options such as "-s 1 1 1" stand before the file name.
  else if(m&&/^map_Kd$/i.test(tag||''))m.map=rest.replace(/^(-\w+(\s+[-\d.]+|\s+on|\s+off)*\s+)*/,'').trim().split(/[\\/]/).pop();
 }
 return list;
}
function readOBJ(text,{materials=new Map(),images=new Map()}={}){
 const v=[],vt=[],tint=[],mesh=triangleBuilder(),surfaces=[],only=images.size===1?[...images.values()][0]:null;let current=null,colored=false;
 for(const line of text.split(/\r?\n/)){
  const w=line.split('#')[0].trim().split(/\s+/),tag=w.shift();
  if(tag==='v'){
   const p=w.map(Number);if(p.length<3||!p.slice(0,3).every(Number.isFinite))throw Error('A corner in this OBJ has no valid position.');
   v.push(p.slice(0,3));tint.push(p.length>=6&&p.slice(3,6).every(Number.isFinite)?p.slice(3,6):null);
  }else if(tag==='vt')vt.push(w.slice(0,2).map(Number));
  else if(tag==='usemtl')current=materials.get(line.trim().replace(/^usemtl\s+/,''))||null;
  else if(tag==='f'){
   const ids=w.map(t=>{const [a,b]=t.split('/').map(Number);return [a<0?v.length+a:a-1,b?(b<0?vt.length+b:b-1):-1]});
   if(ids.length<3||ids.some(([a])=>!v[a]))throw Error('A face in this OBJ points to a missing corner.');
   const image=current?.map&&images.get(current.map.toLowerCase())||(!current?.map?null:only)||(!current?only:null);
   for(let j=1;j+1<ids.length;j++){
    const three=[ids[0],ids[j],ids[j+1]],coords=image&&three.every(([,b])=>vt[b])?three.map(([,b])=>[vt[b][0],1-vt[b][1]]):null,own=three.map(([a])=>tint[a]);
    let surface=null;
    if(coords)surface={image,coords,color:[255,255,255]};
    else if(own.every(Boolean)){const k=Math.max(...own.flat())>1?1:255;surface={color:average(own).map(x=>Math.round(k*x))}}
    else if(current&&!current.map)surface={color:current.color};
    if(surface)colored=true;
    surfaces.push(surface);mesh.add(three.map(([a])=>v[a]));
   }
  }
 }
 const model=mesh.finish(),split=separateSheets(model);
 return {...model,...(colored?{surfaces}:{}),warnings:split?[split+' edges shared by more than two faces were split for pattern editing.']:[]};
}
function unpackGLB(bytes){
 const v=new DataView(bytes);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength)throw Error('It isn’t a complete GLB file (glTF 2.0).');
 let json,bin;
 for(let i=12;i<bytes.byteLength;){
  const n=v.getUint32(i,true),type=v.getUint32(i+4,true);i+=8;
  if(i+n>bytes.byteLength)throw Error('Incomplete GLB chunk.');
  if(type===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(bytes.slice(i,i+n)));
  if(type===0x004e4942)bin=bytes.slice(i,i+n);
  i+=n;
 }
 return {json,bin};
}
function nodeMatrix(n){
 if(n.matrix)return n.matrix;
 const [x,y,z,w]=n.rotation||[0,0,0,1],s=n.scale||[1,1,1],t=n.translation||[0,0,0];
 return [(1-2*y*y-2*z*z)*s[0],(2*x*y+2*z*w)*s[0],(2*x*z-2*y*w)*s[0],0,
 (2*x*y-2*z*w)*s[1],(1-2*x*x-2*z*z)*s[1],(2*y*z+2*x*w)*s[1],0,
 (2*x*z+2*y*w)*s[2],(2*y*z-2*x*w)*s[2],(1-2*x*x-2*y*y)*s[2],0,...t,1];
}
async function readGLTF(json,bin,files){
 if(json?.asset?.version!=='2.0')throw Error('Expected glTF 2.0.');
 if(json.extensionsRequired?.some(x=>!x.startsWith('KHR_materials_')&&x!=='KHR_texture_transform'))throw Error('Export an uncompressed, standard glTF 2.0 mesh.');
 const buffers=await Promise.all((json.buffers||[]).map(async (b,i)=>{
  if(!b.uri&&i===0&&bin)return bin;
  if(/^data:.*;base64,/i.test(b.uri))return Uint8Array.from(atob(b.uri.split(',')[1]),c=>c.charCodeAt(0)).buffer;
  const base=decodeURIComponent(b.uri||'').split('/').pop(),matches=files.filter(f=>f.name===base);
  if(matches.length!==1)throw Error('Select the glTF and its companion '+base+' file together.');
  return matches[0].arrayBuffer();
 }));
 function accessor(index,type){
  const a=json.accessors[index],v=json.bufferViews?.[a.bufferView];
  if(!v||a.sparse||a.type!==type)throw Error('Unsupported geometry accessor.');
  const spec={5121:[1,'getUint8'],5123:[2,'getUint16'],5125:[4,'getUint32'],5126:[4,'getFloat32']}[a.componentType];
  if(!spec||(type==='VEC3'&&a.componentType!==5126))throw Error('Unsupported position or index data type.');
  const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type],stride=v.byteStride||spec[0]*n,dv=new DataView(buffers[v.buffer],v.byteOffset||0,v.byteLength);
  return {count:a.count,get(i){if(!Number.isInteger(i)||i<0||i>=a.count)throw Error('Invalid geometry index.');
   return Array.from({length:n},(_,j)=>dv[spec[1]]((a.byteOffset||0)+i*stride+j*spec[0],true)/(a.normalized?2**(8*spec[0])-1:1))}};
 }
 const mesh=triangleBuilder(),surfaces=[],images=new Map(),warnings=new Set();
 for(const material of json.materials||[]){
  const ref=material.pbrMetallicRoughness?.baseColorTexture;
  const source=json.textures?.[ref?.index]?.source;
  if(source==null||images.has(source))continue;
  try{
   if(images.size>=12)throw Error('Preview limited to 12 images.');
   images.set(source,await texturePixels(json.images[source],json,buffers,files));
  }catch(err){warnings.add(err.message)}
 }
 function multiply(parent,local){
  return local.map((_,k)=>[0,1,2,3].reduce((sum,j)=>sum+parent[k%4+4*j]*local[k-k%4+j],0));
 }
 function transformPoint(matrix,[x,y,z]){
  return [0,1,2].map(k=>matrix[k]*x+matrix[4+k]*y+matrix[8+k]*z+matrix[12+k]);
 }
 function emit(index,matrix,skin){
  // Evaluate the skeleton in its default scene pose. Joint matrices already include world transforms.
  const inverse=skin?.inverseBindMatrices!=null?accessor(skin.inverseBindMatrices,'MAT4'):null;
  const joints=skin?.joints.map((id,i)=>{
   if(!worlds.has(id))throw Error('Missing joint in the active scene.');
   return multiply(worlds.get(id),inverse?inverse.get(i):identity);
  });
  if(joints)warnings.add('Rig loaded in its default pose.');

  for(const p of json.meshes[index].primitives){
   if((p.mode??4)!==4||p.targets?.length)throw Error('Export static triangle primitives without morph targets.');
   const pos=accessor(p.attributes.POSITION,'VEC3'),idx=p.indices==null?null:accessor(p.indices,'SCALAR'),count=idx?.count??pos.count;
   const influences=[];
   if(joints){
    for(let set=0;p.attributes['JOINTS_'+set]!=null;set++){
     influences.push([accessor(p.attributes['JOINTS_'+set],'VEC4'),accessor(p.attributes['WEIGHTS_'+set],'VEC4')]);
    }
    if(!influences.length)throw Error('Skin has no joint attributes.');
   }
   const cache=new Map();
   function vertex(id){
    if(cache.has(id))return cache.get(id);
    const position=pos.get(id),sum=[0,0,0];
    let total=0;
    for(const [indices,weights] of influences){
     const bones=indices.get(id);
     weights.get(id).forEach((weight,k)=>{
      if(!weight)return;
      const bone=joints[bones[k]];
      if(!bone)throw Error('Invalid skin joint index.');
      const point=transformPoint(bone,position);
      for(let j=0;j<3;j++)sum[j]+=weight*point[j];
      total+=weight;
     });
    }
    const result=total?sum.map(v=>v/total):transformPoint(matrix,position);
    cache.set(id,result);
    return result;
   }
   if(count%3)throw Error('Incomplete triangle.');
   const mat=json.materials?.[p.material]?.pbrMetallicRoughness,ref=mat?.baseColorTexture;
   const texture=json.textures?.[ref?.index],image=images.get(texture?.source);
   const transform=ref?.extensions?.KHR_texture_transform||{};
   const coord=p.attributes['TEXCOORD_'+(transform.texCoord??ref?.texCoord??0)];
   const uv=image&&coord!=null?accessor(coord,'VEC2'):null;
   const color=(mat?.baseColorFactor||[1,1,1]).slice(0,3).map(v=>Math.round(255*Math.pow(v,1/2.2)));
   for(let i=0;i<count;i+=3){
    const ids=[0,1,2].map(j=>idx?idx.get(i+j)[0]:i+j);
    const coords=uv&&ids.map(id=>{
     const [x,y]=uv.get(id).map((x,j)=>x*(transform.scale?.[j]??1));
     const angle=transform.rotation||0,c=Math.cos(angle),s=Math.sin(angle);
     return [x*c-y*s+(transform.offset?.[0]||0),x*s+y*c+(transform.offset?.[1]||0)];
    });
    surfaces.push(mat?{image,coords,color,sampler:json.samplers?.[texture?.sampler]}:null);
    mesh.add(ids.map(vertex));
   }
  }
 }
 const nodes=json.nodes||[],worlds=new Map(),identity=nodeMatrix({});
 function walk(i,parent){
  if(worlds.has(i)||!nodes[i])throw Error('Invalid scene hierarchy.');
  const n=nodes[i],world=multiply(parent,nodeMatrix(n));
  worlds.set(i,world);
  for(const child of n.children||[])walk(child,world);
 }
 const children=new Set(nodes.flatMap(n=>n.children||[]));
 const roots=json.scenes?.[json.scene??0]?.nodes??nodes.map((_,i)=>i).filter(i=>!children.has(i));
 for(const root of roots)walk(root,identity);
 for(const [id,world] of worlds){
  const node=nodes[id];
  if(node.mesh!=null)emit(node.mesh,world,node.skin==null?null:json.skins[node.skin]);
 }
 if(!nodes.length&&!json.scenes)for(let i=0;i<(json.meshes||[]).length;i++)emit(i,identity);
 const model=mesh.finish();
 // Convert the glTF rig's upright Y axis into the editor's upright Z axis.
 if([...worlds.keys()].some(i=>nodes[i].skin!=null)){
  model.rigged=true;
  model.v=model.v.map(([x,y,z])=>[x,-z,y]);
 }else model.up=1;
 const split=separateSheets(model);
 if(split)warnings.add(split+' edges shared by more than two faces were split for pattern editing.');
 return {...model,surfaces,warnings:[...warnings]};
}

// A welded render mesh can have several sheets meeting along one line.
// Connect face corners only through edges with exactly two adjacent faces.
function separateSheets(model){
 const edges=new Map();
 model.f.forEach((face,i)=>face.forEach((id,j)=>{
  const k=key(id,face[(j+1)%3]);
  if(!edges.has(k))edges.set(k,[]);
  edges.get(k).push(i);
 }));
 const shared=[...edges.values()].filter(faces=>faces.length>2);
 if(!shared.length)return 0;
 const parent=Array.from({length:model.f.length*3},(_,i)=>i);
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i;
 }
 for(const [k,faces] of edges){
  if(faces.length!==2)continue;
  for(const id of k.split('-').map(Number)){
   const [a,b]=faces.map(i=>root(3*i+model.f[i].indexOf(id)));
   parent[a]=b;
  }
 }
 const verts=[],lookup=new Map();
 model.f=model.f.map((face,i)=>face.map((id,j)=>{
  const group=root(3*i+j);
  if(!lookup.has(group)){lookup.set(group,verts.length);verts.push(model.v[id])}
  return lookup.get(group);
 }));
 model.v=verts;
 return shared.length;
}
// Triangles without any area carry no shape. Scans and exports often hold a few.
function dropFlat(model){
 let most=0;for(let k=0;k<3;k++){let lo=Infinity,hi=-Infinity;for(const p of model.v){if(p[k]<lo)lo=p[k];if(p[k]>hi)hi=p[k]}most=Math.max(most,hi-lo)}
 const keep=model.f.map((_,i)=>i).filter(i=>{const [a,b,c]=model.f[i].map(k=>model.v[k]);return len(cross(sub(b,a),sub(c,a)))>1e-10*most*most});
 if(keep.length===model.f.length)return model;
 if(!keep.length)throw Error('This model has no surface.');
 return {...model,f:keep.map(i=>model.f[i]),surfaces:model.surfaces&&keep.map(i=>model.surfaces[i])};
}
async function importModel(files,report=()=>{}){
 const models=files.filter(f=>/\.(obj|stl|glb|gltf)$/i.test(f.name));
 if(models.length!==1)throw Error('Select one model, plus any glTF buffer files.');
 if(files.reduce((n,f)=>n+f.size,0)>32e6)throw Error('Select files totalling less than 32 MB.');
 const file=models[0],ext=file.name.split('.').pop().toLowerCase();
 let model;
 if(ext==='obj'){
  const materials=new Map(),images=new Map();
  for(const f of files)if(/\.mtl$/i.test(f.name))for(const [k,m] of readMTL(await f.text()))materials.set(k,m);
  for(const f of files)if(/\.(png|jpe?g|webp)$/i.test(f.name))images.set(f.name.toLowerCase(),await imagePixels(f));
  model=readOBJ(await file.text(),{materials,images});
 }
 else if(ext==='stl')model=readSTL(await file.arrayBuffer());
 else{const {json,bin}=ext==='glb'?unpackGLB(await file.arrayBuffer()):{json:JSON.parse(await file.text())};model=await readGLTF(json,bin,files)}
 if(model.f.length>MODEL_LIMIT){report('Simplifying '+model.f.length.toLocaleString('en-US')+' triangles…');await new Promise(r=>setTimeout(r,40));model=reduceModel(model)}
 model=dropFlat(model);model.format=ext;meshData(model);return {model,name:file.name};
}

async function texturePixels(image,json,buffers,files){
 let blob;
 if(image.bufferView!=null){
  const view=json.bufferViews[image.bufferView],start=view.byteOffset||0;
  blob=new Blob([buffers[view.buffer].slice(start,start+view.byteLength)],{type:image.mimeType});
 }else if(/^data:image\/(png|jpeg|webp);base64,/i.test(image.uri)){
  blob=new Blob([Uint8Array.from(atob(image.uri.split(',')[1]),c=>c.charCodeAt(0))],{type:image.uri.split(';')[0].slice(5)});
 }else{
  const name=decodeURIComponent(image.uri).split('/').pop();
  blob=files.find(file=>file.name===name);
  if(!blob)throw Error('Select '+name+' with the glTF to display its texture.');
 }
 return imagePixels(blob);
}
async function imagePixels(blob){
 const url=URL.createObjectURL(blob);
 try{
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas'),ratio=Math.min(1,1024/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return ctx.getImageData(0,0,canvas.width,canvas.height);
 }finally{URL.revokeObjectURL(url)}
}
