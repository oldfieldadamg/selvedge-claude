// Draws the model with a depth value for every pixel, so nothing depends on the
// drawing order, and remembers which face and which seam each pixel shows.
//   joined    edges inside one piece, which get no line
//   focus     faces to tint, `marked` edges to draw in red
//   shade     light the shape, for models without colors
//   tap       called with {face,edge} when a finger or mouse picks a place
function paintModel(canvas,mesh,colors,{joined=new Set(),yaw=0,pitch=27,zoom:near=1,surfaces,focus,marked,hideEdges,shade,tap,wide:across,tall=310,sharp}={}){
 const wide=Math.max(1,across||canvas.clientWidth),scale=sharp||Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(175000/(wide*tall))),w=Math.max(1,Math.round(wide*scale)),h=Math.round(tall*scale);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h),depth=new Float32Array(w*h).fill(-Infinity),hits=new Int32Array(w*h).fill(-1),keys=[],faces=new Int32Array(w*h).fill(-1);
 const basis=canvas.viewBasis||initialView(yaw,pitch),project=mesh.v.map(vertex=>basis.map(row=>dot(row,vertex)));
 // The size on screen stays the same while the object turns.
 const extent=Math.max(...mesh.v.map(len))/Math.min(w,h),zoom=near*.46/(extent||1),coords=project.map(([x,y,z])=>[w/2+x*zoom,h/2+y*zoom,z]);
 mesh.f.forEach((tri,i)=>{
  const [a,b,c]=tri.map(id=>coords[id]),area=det(sub(b,a),sub(c,a));if(Math.abs(area)<1e-5)return;
  const material=surfaces?.[i],uv=material?.coords,base=material?.color||colors[i].slice(1).match(/../g).map(x=>parseInt(x,16)),p=[a,b,c];
  const light=shade?.62+.38*Math.abs(area)/Math.hypot(area,(b[1]-a[1])*(c[2]-a[2])*zoom-(b[2]-a[2])*(c[1]-a[1])*zoom,(b[2]-a[2])*(c[0]-a[0])*zoom-(b[0]-a[0])*(c[2]-a[2])*zoom):1;
  const lines=hideEdges?[]:tri.map((_,j)=>{
   const k=key(tri[(j+1)%3],tri[(j+2)%3]),red=marked?.has(k);if(joined.has(k)&&!red)return null;
   const q=sub(p[(j+1)%3],p[(j+2)%3]);return {index:keys.push(k)-1,red,height:Math.abs(area)/Math.hypot(q[0],q[1])};
  });
  const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
  const top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),bottom=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  const du=(b[1]-c[1])/area,dv=(c[1]-a[1])/area,tint=focus?.has(i);
  for(let y=top;y<=bottom;y++){
   let u=((b[0]-left)*(c[1]-y)-(b[1]-y)*(c[0]-left))/area;
   let v=((c[0]-left)*(a[1]-y)-(c[1]-y)*(a[0]-left))/area;
   for(let x=left;x<=right;x++,u+=du,v+=dv){
    const s=1-u-v;
    if(u<-.0000001||v<-.0000001||s<-.0000001)continue;
    const z=u*a[2]+v*b[2]+s*c[2],n=y*w+x;if(z<depth[n])continue;
    depth[n]=z;hits[n]=-1;faces[n]=i;
    let ink=base,nearest=Infinity;
    if(uv){
     const {image,sampler}=material;
     const tx=wrapUV(u*uv[0][0]+v*uv[1][0]+s*uv[2][0],sampler?.wrapS);
     const ty=wrapUV(u*uv[0][1]+v*uv[1][1]+s*uv[2][1],sampler?.wrapT);
     const at=4*(Math.min(image.width-1,Math.floor(tx*image.width))+image.width*Math.min(image.height-1,Math.floor(ty*image.height)));
     ink=[image.data[at]*base[0]/255,image.data[at+1]*base[1]/255,image.data[at+2]*base[2]/255];
    }
    for(let j=0;j<lines.length;j++){
     const line=lines[j];if(!line)continue;
     const dist=(j===0?u:j===1?v:s)*line.height;
     if(dist<nearest&&dist<(tap?9:5)*scale){
      nearest=dist;hits[n]=line.index;
      if(dist<(line.red?2.4:1.3)*scale)ink=line.red?[192,47,38]:[40,70,60];
     }
    }
    if(tint&&nearest>2*scale)ink=[ink[0]*.65+80,ink[1]*.65+54,ink[2]*.65+15];
    pixels.data[4*n]=ink[0]*light;pixels.data[4*n+1]=ink[1]*light;pixels.data[4*n+2]=ink[2]*light;pixels.data[4*n+3]=255;
   }
  }
 });
 ctx.putImageData(pixels,0,0);
 canvas.onclick=tap?e=>{
  if(canvas.dragged)return;
  const b=canvas.getBoundingClientRect(),n=Math.floor((e.clientY-b.top)*h/b.height)*w+Math.floor((e.clientX-b.left)*w/b.width);
  if(faces[n]>=0)tap({face:faces[n],edge:keys[hits[n]]??null});
 }:null;
}

function wrapUV(x,mode){
 if(mode===33071)return Math.max(0,Math.min(1,x));
 if(mode===33648)return 1-Math.abs(1-(x-2*Math.floor(x/2)));
 return x-Math.floor(x);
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
 canvas.ondblclick=()=>{canvas.viewBasis=null;el('homeView').click()};
}
