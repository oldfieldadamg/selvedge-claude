// Small vector helpers used everywhere. Points are plain arrays of two or three
// numbers; these run millions of times, so they avoid general array methods.
const sub=(a,b)=>a.length===2?[a[0]-b[0],a[1]-b[1]]:[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a.length===2?a[0]*b[0]+a[1]*b[1]:a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=a=>Math.sqrt(dot(a,a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const det=(a,b)=>a[0]*b[1]-a[1]*b[0],key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
function unit3(d){const l=len(d)||1;return [d[0]/l,d[1]/l,d[2]/l]}
function average(points){
 let x=0,y=0,z=0;for(const p of points){x+=p[0];y+=p[1];z+=p[2]}
 const n=points.length;return [x/n,y/n,z/n];
}
// Models above the first limit are simplified when opened; above the second they are refused.
const MODEL_LIMIT=6000,MODEL_MOST=250000;
function meshData(mesh){
 const {v,f}=mesh,edges=new Map();
 const normals=f.map((tri,i)=>{
 let [a,b,c]=tri.map(k=>v[k]),n=cross(sub(b,a),sub(c,a)),size=len(n);
 if(!(size>1e-24))throw Error('Degenerate triangle in model');
 tri.forEach((a,j)=>{let b=tri[(j+1)%3],k=key(a,b);if(!edges.has(k))edges.set(k,{k,a,b,faces:[]});edges.get(k).faces.push(i)});
 return n.map(x=>x/size)});
 for(let e of edges.values()){if(e.faces.length>2)throw Error('Non-manifold edge. Repair the OBJ before import.');
 e.angle=e.faces.length===2?Math.acos(Math.max(-1,Math.min(1,dot(...e.faces.map(i=>normals[i])))))*180/Math.PI:180}
 return {...mesh,edges};
}
