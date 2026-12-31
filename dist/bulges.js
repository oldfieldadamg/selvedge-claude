// Which parts stick out? The body is seen as a pile of balls, each as large as
// fits inside. Balls of a certain size fill the trunk and the head but cannot
// enter an ear, a leg or a tail, so whatever they leave uncovered sticks out.
// Trying ever smaller balls finds thick legs first and thin ears later, and the
// edge of the covered part is where a sewer would attach the limb.
const SCAN=1.6;
function coverBy(g,least){
 const {d,dims:[nx,ny,nz],cell}=g,X=ny*nz,val=new Float32Array(d.length).fill(1e6),src=new Int32Array(d.length).fill(-1);
 for(let m=0;m<d.length;m++)if(-d[m]>=least){val[m]=d[m];src[m]=m}
 const px=m=>Math.floor(m/X),py=m=>Math.floor(m/nz)%ny,pz=m=>m%nz;
 const take=(n,m,i,j,k)=>{const o=src[m];if(o<0||o===src[n])return;const a=i-px(o),b=j-py(o),c=k-pz(o),x=cell*Math.sqrt(a*a+b*b+c*c)+d[o];if(x<val[n]){val[n]=x;src[n]=o}};
 for(let pass=0;pass<2;pass++){
  for(let i=0,n=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++,n++){if(i)take(n,n-X,i,j,k);if(j)take(n,n-nz,i,j,k);if(k)take(n,n-1,i,j,k)}
  for(let i=nx-1,n=d.length-1;i>=0;i--)for(let j=ny-1;j>=0;j--)for(let k=nz-1;k>=0;k--,n--){if(i<nx-1)take(n,n+X,i,j,k);if(j<ny-1)take(n,n+nz,i,j,k);if(k<nz-1)take(n,n+1,i,j,k)}
 }
 return val;
}
function findBulges(s,mirrored,notes,asks=[]){
 // Planning works on the right half; the grid needs the whole closed shape.
 const v=s.v.slice(),f=s.f.slice();
 if(mirrored){const twin=s.v.map((p,i)=>p[0]===0?i:v.push([-p[0],p[1],p[2]])-1);for(const [a,b,c] of s.f)f.push([twin[a],twin[c],twin[b]])}
 const g=distanceGrid(v,f,SCAN),{d,o,dims:[nx,ny,nz],cell}=g,X=ny*nz;let total=0,widest=0;
 for(const x of d)if(x<0){total++;if(-x>widest)widest=-x}
 const step=[-X,X,-nz,nz,-1,1],taken=new Uint8Array(d.length),found=[],around=vertexFaces(s),areas=s.f.map((_,i)=>triangleArea(s,i));
 const covers=new Map(),spots=w=>nearVertex(s,onHalf(w.at,mirrored)).k,kept=asks.filter(w=>w.do==='merge').map(w=>({w,k:spots(w)}));
 // A seam close to the body is best. Legs that share a web at their roots, like
 // the arms of an octopus, only come apart further out, so that is tried last.
 // `wish` is a place someone asked to be sewn on by itself: every cut that takes
 // it off counts there, and the one with the clearest crease wins.
 const scan=wish=>{
  const node=wish?inside(wish.at):-1,offers=[];if(wish&&node<0)return;
  for(const floors of [[1,3,5.5],[9,13]])for(let least=.8*widest;least>Math.max(1.9,.3*widest);least*=.87){
   if(!covers.has(least))covers.set(least,coverBy(g,least));
   const val=covers.get(least);let read=null;
   for(const floor of floors){
    const seen=new Uint8Array(d.length);
    for(let m=wish?node:0;m<(wish?node+1:d.length);m++){
     if(seen[m]||d[m]>=0||val[m]<floor)continue;
     const list=[m];seen[m]=1;let right=0,left=0,base=0,tip=m,hit=false,center=0;
     for(let q=0;q<list.length;q++){
      const n=list[q],x=o[0]+Math.floor(n/X)*cell;
      if(taken[n])hit=true;if(x>.5*cell)right++;else if(x<-.5*cell)left++;if(Math.abs(x)<=cell)center=Math.max(center,val[n]);
      if(val[n]>val[tip])tip=n;
      for(let z=0;z<6;z++){const w=n+step[z];if(d[w]>=0)continue;if(val[w]>=floor){if(!seen[w]){seen[w]=1;list.push(w)}}else base++}
     }
     if(hit)continue;
     const middle=mirrored&&right>0&&left>0,tall=val[tip]-floor+1,share=list.length/total,wide=Math.sqrt(base*.8)*cell;
     if(mirrored&&!middle&&left>right)continue;
     // Two legs joined at the crotch are not one part in the middle.
     if(middle&&center<.5*tall)continue;
     if(wish?share>.45||share<.002||tall<3:share>(middle?.12:.2)||share<.0035||tall<Math.max(4.2,.6*wide))continue;
     // A limb is suddenly thinner than what carries it. A pear only tapers.
     let deep=0;for(const n of list)if(val[n]>floor+Math.min(3,.3*tall))deep=Math.max(deep,-d[n]);
     const slim=tall/wide,ratio=deep/least;if(!wish&&(ratio>.8||middle&&(slim<1.7*ratio||ratio>.35&&slim<.9)))continue;
     read||=gridReader({...g,d:val});
     const cover=s.v.map(p=>read(...p)),at=[o[0]+Math.floor(tip/X)*cell,o[1]+(Math.floor(tip/nz)%ny)*cell,o[2]+(tip%nz)*cell];if(mirrored&&!middle)at[0]=Math.abs(at[0]);if(middle)at[0]=0;
     let nearest=-1,gap=Infinity;s.v.forEach((p,i)=>{if(middle&&p[0]>.01)return;const x=(p[0]-at[0])**2+(p[1]-at[1])**2+(p[2]-at[2])**2;if(x<gap){gap=x;nearest=i}});
     if(nearest<0||cover[nearest]<floor+.4)continue;
     // The seam goes around the narrowest place close to the body.
     const own=limbPatch(s,cover,nearest,floor-.3),size=own.reduce((a,i)=>a+areas[i],0),stump=own.reduce((a,i)=>a+(s.tag[i]>0?areas[i]:0),0)/size;
     // What remains of a limb that was just taken off stays on the body.
     if(stump>.1){if(!wish)for(const n of list)taken[n]=1;continue}
     const rows=sweep({v:s.v,f:own.map(i=>s.f[i])},cover.map(x=>-x),.5,own.map(i=>areas[i])).filter(r=>-r.x>=floor&&-r.x<floor+.4*tall&&r.rim>0);
     if(wish&&!rows.length)continue;
     const narrow=Math.min(...rows.map(r=>r.rim)),level=rows.length?Math.min(...rows.filter(r=>r.rim<=1.15*narrow+.5).map(r=>-r.x)):floor+.2;
     const inner=new Set(limbPatch(s,cover,nearest,level).flatMap(i=>s.f[i]));
     // How fast the outline widens just past the seam: a crease or a mere slope?
     const past=geodesic(s,inner,around),wider=sweep(s,past,1,areas).filter(r=>r.x>.5&&r.x<6.5),rim=rows.find(r=>-r.x===level)?.rim||narrow,growth=wider.length?wider.at(-1).rim/rim:9;
     notes?.push({least,floor,middle,share,tall,wide,ratio,growth,at,level});
     // Same meaning as a distance from the tip: below x lies the limb. Other limbs
     // at the same level belong to someone else.
     const limb={tip:nearest,middle,share,point:s.v[nearest],x:20,level,growth,wish:!!wish,field:cover.map((x,k)=>{const y=Math.max(-15,Math.min(15,x-level));return 20-(inner.has(k)?y:-Math.abs(y)-.01)})};
     if(wish){if(growth>1.03)offers.push({limb,list,score:Math.min(2.5,growth)-.5*ratio});continue}
     if(growth<(slim>1.25?1.1:1.22))continue;
     for(const n of list)taken[n]=1;
     const mine=kept.filter(q=>inner.has(q.k)||own.some(i=>s.f[i].includes(q.k)));
     if(mine.length){for(const q of mine)q.w.done=true;continue}
     found.push(limb);
    }
   }
  }
  const best=offers.sort((a,b)=>b.score-a.score)[0];
  if(best){for(const n of best.list)taken[n]=1;found.push(best.limb);wish.done=true}
 };
 // The grid point just under the skin at a tapped place.
 const inside=at=>{
  const p=s.v[nearVertex(s,onHalf(at,mirrored)).k],c=p.map((x,k)=>Math.round((x-o[k])/cell));let best=-1,gap=9;
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){const n=(c[0]+i)*X+(c[1]+j)*nz+c[2]+k,q=Math.hypot(i,j,k);if(d[n]<-.4&&q<gap){gap=q;best=n}}
  return best;
 };
 for(const w of asks)if(w.do==='split'&&!w.done)scan(w);
 scan(null);
 return found.filter(limb=>{
  if(limb.wish||!limb.middle)return true;
  return !inProfile(s,limb);
 });
}
// A back fin, a trunk or a tail on the center line shows its whole outline from
// the side. Sewing patterns cut it in one with the side pieces, which saves
// pieces and a seam all round. Flukes and beaks that spread sideways, and parts
// in another color, are still made on their own and sewn on.
const SPREAD=1.3;
function inProfile(s,limb){
 const own=s.f.map((t,i)=>t.every(k=>limb.field[k]<limb.x)?i:-1).filter(i=>i>=0),ids=[...new Set(own.flatMap(i=>s.f[i]))];if(ids.length<4)return false;
 if(s.label){
  const main=faces=>{const a=new Map();for(const i of faces)a.set(s.label[i],(a.get(s.label[i])||0)+triangleArea(s,i));return [...a].sort((p,q)=>q[1]-p[1])[0]?.[0]},on=new Set(own);
  if(main(own)!==main(s.f.map((_,i)=>i).filter(i=>!on.has(i))))return false;
 }
 // Its height is measured across its length, as seen from the side.
 const p=ids.map(k=>s.v[k]),c=average(p);let yy=0,yz=0,zz=0;for(const [,y,z] of p){yy+=(y-c[1])**2;yz+=(y-c[1])*(z-c[2]);zz+=(z-c[2])**2}
 const t=.5*Math.atan2(2*yz,yy-zz),across=p.map(q=>-Math.sin(t)*(q[1]-c[1])+Math.cos(t)*(q[2]-c[2])),high=Math.max(...across)-Math.min(...across);
 return 2*Math.max(...p.map(q=>q[0]))<SPREAD*high;
}
// Connected faces around the tip whose cover stays above a level.
function limbPatch(s,cover,tip,level){
 const up=s.f.map(t=>(cover[t[0]]+cover[t[1]]+cover[t[2]])/3>level),around=vertexFaces(s),seen=new Set(around[tip].filter(i=>up[i])),list=[...seen];
 while(list.length){for(const k of s.f[list.pop()])for(const i of around[k])if(up[i]&&!seen.has(i)){seen.add(i);list.push(i)}}
 return [...seen];
}
