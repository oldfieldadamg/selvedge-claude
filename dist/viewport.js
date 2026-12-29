// Bound raster work on high-density displays with per-pixel depth and a matching edge hit buffer.
function paintModel(canvas,mesh,colors,layout,cuts,angle,showJoins,options={}){
 const wide=Math.max(1,options.wide||canvas.clientWidth),tall=options.tall||310,scale=options.sharp||Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(175000/(wide*tall))),w=Math.max(1,Math.round(wide*scale)),h=Math.round((options.flat?215:tall)*scale);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h),depth=new Float32Array(w*h).fill(-Infinity),hits=new Int32Array(w*h).fill(-1),keys=[];
 const faces=new Int32Array(w*h).fill(-1);
 const basis=canvas.viewBasis||initialView(angle,options.pitch??27);
 const project=mesh.v.map(vertex=>basis.map(row=>dot(row,vertex)));
 // Keep magnification constant while turning the object.
 const extent=options.flat?Math.max(...project.map(p=>Math.max(Math.abs(p[0])/w,Math.abs(p[1])/h))):
  Math.max(...mesh.v.map(len))/Math.min(w,h);
 const zoom=(options.zoom||1)*(options.flat ? .42 : .46)/(extent||1);
 const marks=new Map(),candidates=[];
 const coords=project.map(([x,y,z])=>[w/2+x*zoom,h/2+y*zoom,z]);
 mesh.f.forEach((tri,i)=>{
  const p=tri.map(id=>coords[id]),[a,b,c]=p,area=det(sub(b,a),sub(c,a));if(Math.abs(area)<1e-5)return;
  const rgb=colors[mesh.parents?.[i]??i].slice(1).match(/../g).map(s=>parseInt(s,16));
  const face=mesh.parents?.[i]??i,material=options.surfaces?.[face];
  const uv=material?.coords&&triangleUV(material.coords,mesh.parents?i%4:null);
  const base=material?.color||rgb;
  const shade=mesh.parents?0.7+0.3*Math.abs(area)/len(cross(sub(b,a),sub(c,a))):1;
  const original=options.base?.f[face]||tri;
  // Subdivision generates three corner triangles and a central one.
  // Only the two outside edges of a corner triangle follow original seams.
  const child=mesh.parents?i%4:null;
  const lines=p.map((q,j)=>{
   if(options.flat||options.hideEdges||child===3)return null;
   const opposite=child==null?j:[[null,1,2],[0,null,2],[0,1,null]][child][j];
   if(opposite==null)return null;
   const k=key(original[(opposite+1)%3],original[(opposite+2)%3]),joined=layout.joined.has(k);
   if(joined&&!showJoins)return null;
   const index=keys.push(k)-1;return {index,locked:cuts.has(k),joined,height:Math.abs(area)/Math.hypot(...sub(p[(j+1)%3],p[(j+2)%3]).slice(0,2))}});
  if(options.panelIndex && (options.arrows||options.exploded)){
   const group=options.exploded?options.assembly.ofFace[face]:options.panelIndex[face];
   {
    const panel=layout.panels[options.panelIndex[face]];
    const uv=triangleUV(original.map(id=>panel.points[panel.ids.indexOf(id)]),child);
    const axis=panel.angle*Math.PI/180;
    const dir=[Math.sin(axis),Math.cos(axis)],ab=sub(uv[1],uv[0]),ac=sub(uv[2],uv[0]);
    const den=det(ab,ac),x=det(dir,ac)/den,y=det(ab,dir)/den;
    const theta=Math.atan2(x*(b[1]-a[1])+y*(c[1]-a[1]),x*(b[0]-a[0])+y*(c[0]-a[0]));
    candidates.push({group,area:Math.abs(area),face,theta,x:Math.round((a[0]+b[0]+c[0])/3),y:Math.round((a[1]+b[1]+c[1])/3)});
   }
  }
  const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
  const top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),bottom=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  const du=(b[1]-c[1])/area,dv=(c[1]-a[1])/area;
  for(let y=top;y<=bottom;y++){
   let u=((b[0]-left)*(c[1]-y)-(b[1]-y)*(c[0]-left))/area;
   let v=((c[0]-left)*(a[1]-y)-(c[1]-y)*(a[0]-left))/area;
   for(let x=left;x<=right;x++,u+=du,v+=dv){
    const s=1-u-v;
    if(u<-.0000001||v<-.0000001||s<-.0000001)continue;
    const z=u*a[2]+v*b[2]+s*c[2],n=y*w+x;if(z<depth[n])continue;
    depth[n]=z;hits[n]=-1;faces[n]=face;
    let ink=base,nearest=Infinity;
    if(uv){
     const {image,sampler}=material;
     const tx=wrapUV(u*uv[0][0]+v*uv[1][0]+s*uv[2][0],sampler?.wrapS);
     const ty=wrapUV(u*uv[0][1]+v*uv[1][1]+s*uv[2][1],sampler?.wrapT);
     const at=4*(Math.min(image.width-1,Math.floor(tx*image.width))+image.width*Math.min(image.height-1,Math.floor(ty*image.height)));
     ink=[image.data[at]*base[0]/255,image.data[at+1]*base[1]/255,image.data[at+2]*base[2]/255];
    }
    for(let j=0;j<3;j++){
     const line=lines[j];if(!line)continue;
     const dist=(j===0?u:j===1?v:s)*line.height;
     if(dist<nearest&&dist<(showJoins?11:5)*scale){
      nearest=dist;hits[n]=line.index;
      if(dist<1.3*scale&&(!line.joined||(x+y)%(10*scale)<5*scale))ink=line.locked?[192,47,38]:options.forced?.has(keys[line.index])?[5,142,115]:[40,70,60];
     }
    }
    if(options.focus?.has(face)&&nearest>2*scale)ink=[ink[0]*.65+80,ink[1]*.65+54,ink[2]*.65+15];
    pixels.data[4*n]=ink[0]*shade;pixels.data[4*n+1]=ink[1]*shade;pixels.data[4*n+2]=ink[2]*shade;pixels.data[4*n+3]=255;
   }
  }
 });
 ctx.putImageData(pixels,0,0);
 for(const candidate of candidates){
  const {x,y,face,group,area}=candidate;
  if(x<0||x>=w||y<0||y>=h||faces[y*w+x]!==face)continue;
  if(!marks.has(group)||marks.get(group).area<area)marks.set(group,candidate);
 }
 if(ctx.save)for(const [group,mark] of marks){
  const {x,y,face,theta}=mark;
  if(x<0||x>=w||y<0||y>=h||faces[y*w+x]!==face)continue;
  if(!options.exploded&&mark.area<400*scale*scale&&group!==options.selected)continue;
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  if(options.exploded){
   ctx.fillStyle='#173f35';ctx.beginPath();ctx.arc(0,0,12,0,2*Math.PI);ctx.fill();
   ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(group+1,0,4);
  }else{
   ctx.rotate(theta);ctx.beginPath();ctx.moveTo(-13,0);ctx.lineTo(13,0);ctx.lineTo(6,-5);ctx.moveTo(13,0);ctx.lineTo(6,5);
   ctx.strokeStyle='white';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle=options.selected===group?'#ab341b':'#142f28';ctx.lineWidth=2.5;ctx.stroke();
  }
  ctx.restore();
 }
 canvas.onclick=e=>{if(canvas.dragged)return;const b=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-b.left)*w/b.width),y=Math.floor((e.clientY-b.top)*h/b.height);const k=keys[hits[y*w+x]];if(k&&showJoins){options.edit?.(k)}else if(faces[y*w+x]>=0)options.pick?.(faces[y*w+x])};
}

function wrapUV(x,mode){
 if(mode===33071)return Math.max(0,Math.min(1,x));
 if(mode===33648)return 1-Math.abs(1-(x-2*Math.floor(x/2)));
 return x-Math.floor(x);
}
function triangleUV(coords,child){
 if(child==null)return coords;
 const [a,b,c]=coords,mid=(x,y)=>[(x[0]+y[0])/2,(x[1]+y[1])/2];
 const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
 return [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]][child];
}
function initialView(yaw,tilt){
 const a=yaw*Math.PI/180,b=tilt*Math.PI/180;
 return [
  [Math.cos(a),-Math.sin(a),0],
  [Math.sin(a)*Math.sin(b),Math.cos(a)*Math.sin(b),-Math.cos(b)],
  [Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b)]
 ];
}

// Rotate in the plane spanned by the swipe direction and the screen normal.
// Positive depth faces the user, so front-facing points travel with the finger.
function swipeView(basis,dx,dy,radius){
 const distance=Math.hypot(dx,dy);
 if(!distance)return basis;
 const x=dx/distance,y=dy/distance;
 const c=Math.cos(distance/radius),s=Math.sin(distance/radius);
 const [right,down,front]=basis;
 const along=right.map((v,i)=>x*v+y*down[i]);
 const delta=along.map((v,i)=>(c-1)*v+s*front[i]);
 return [
  right.map((v,i)=>v+x*delta[i]),
  down.map((v,i)=>v+y*delta[i]),
  front.map((v,i)=>c*v-s*along[i])
 ];
}

function bindOrbit(canvas){
 const pointers=new Map();
 let start;
 function distance(){
  const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1;
 }
 function zoom(value){
  el('zoom').value=Math.max(50,Math.min(350,value));queuePreview();
 }
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,e);
  if(pointers.size===1){
   start={x:e.clientX,y:e.clientY};
   canvas.dragged=false;
  }else{
   canvas.dragged=true;
   start={distance:distance(),zoom:+el('zoom').value};
  }
 };
 canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,e);
  if(pointers.size>1){zoom(start.zoom*distance()/start.distance);return}
  if(start.distance)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!canvas.dragged&&Math.hypot(dx,dy)<5)return;
  canvas.dragged=true;
  const basis=canvas.viewBasis||initialView(+el('rotation').value,+el('tilt').value);
  const radius=.42*Math.min(canvas.clientWidth,canvas.clientHeight||310)*Number(el('zoom').value)/100;
  canvas.viewBasis=swipeView(basis,dx,dy,Math.max(60,radius));
  start={x:e.clientX,y:e.clientY};
  const front=canvas.viewBasis[2];
  el('rotation').value=Math.atan2(front[0],front[1])*180/Math.PI;
  el('tilt').value=Math.atan2(front[2],Math.hypot(front[0],front[1]))*180/Math.PI;
  queuePreview();
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(!pointers.delete(e.pointerId)||pointers.size!==1)return;
  const [remaining]=pointers.values();
  start={x:remaining.clientX,y:remaining.clientY};
 };
 canvas.onwheel=e=>{e.preventDefault();zoom(+el('zoom').value*Math.exp(-e.deltaY*.0015))};
 canvas.ondblclick=()=>el('homeView').click();
}
