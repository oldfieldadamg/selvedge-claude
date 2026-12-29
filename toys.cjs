// Classic toys made from formulas, for tests. Each is a blend of balls and tubes
// turned into triangles, so no one's model or pattern is involved. x is
// left-right, z is up, and the figure looks along -y.
const hypot=Math.hypot,sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Distance to an egg shape (approximate) and to a tube with two end sizes.
const egg=(c,r)=>p=>{const q=sub(p,c),k=hypot(q[0]/r[0],q[1]/r[1],q[2]/r[2]),g=hypot(q[0]/r[0]**2,q[1]/r[1]**2,q[2]/r[2]**2);return g<1e-9?-Math.min(...r):k*(k-1)/g};
const tube=(a,b,r,s=r)=>p=>{const d=sub(b,a),q=sub(p,a),t=Math.max(0,Math.min(1,dot(q,d)/dot(d,d)));return hypot(...q.map((x,k)=>x-t*d[k]))-(r+t*(s-r))};
const both=(make)=>{const l=make(1),r=make(-1);return p=>Math.min(l(p),r(p))};
const path=(pts,radii)=>{const list=pts.slice(1).map((b,i)=>tube(pts[i],b,radii[i],radii[i+1]));return p=>Math.min(...list.map(f=>f(p)))};
const C={brown:[176,122,74],cream:[240,226,196],pink:[238,160,170],gray:[140,150,162],white:[245,245,242],black:[35,32,34],blue:[70,120,190],green:[96,160,92],yellow:[245,205,80],red:[200,60,60],skin:[242,205,175],orange:[236,140,60],purple:[150,110,190]};
// parts: [distance, color, blend]; marks: [test, color]
const TOYS={
 teddy:{parts:[[egg([0,0,30],[21,17,24]),C.brown,4],[egg([0,-1,70],[20,18,18]),C.brown,3],[both(s=>egg([17*s,1,86],[8,4,8])),C.brown,1.5],[egg([0,-17,65],[9,8,7]),C.cream,2],[both(s=>tube([18*s,-2,44],[35*s,-6,28],7,6.5)),C.brown,2],[both(s=>tube([12*s,-4,12],[19*s,-22,6],9,8.5)),C.brown,2]],
  marks:[[p=>hypot(Math.abs(p[0])-8,p[2]-74)<2.6&&p[1]<-8,C.black],[p=>hypot(p[0]/1.4,p[2]-68)<2.4&&p[1]<-20,C.black]]},
 ragdoll:{parts:[[egg([0,0,82],[16,15,17]),C.skin,1],[tube([0,0,66],[0,0,60],5),C.skin,2],[egg([0,0,46],[14,9,19]),C.blue,2],[both(s=>tube([12*s,0,58],[33*s,0,40],5,4.5)),C.skin,1.5],[both(s=>tube([7*s,0,30],[9*s,0,4],6,5.5)),C.skin,1.5]],
  marks:[[p=>p[2]>86||p[1]>3&&p[2]>70,C.brown],[p=>hypot(Math.abs(p[0])-6,p[2]-82)<2&&p[1]<0,C.black]]},
 bunny:{parts:[[egg([0,0,24],[17,15,21]),C.white,3],[egg([0,-2,56],[15,14,14]),C.white,3],[both(s=>tube([7*s,1,68],[11*s,3,96],4.5,5)),C.white,1.5],[both(s=>tube([14*s,-3,34],[22*s,-11,22],5,4.8)),C.white,2],[both(s=>tube([10*s,-3,7],[13*s,-20,5],7,6)),C.white,2],[egg([0,16,14],[6,6,6]),C.white,1]],
  marks:[[p=>hypot(Math.abs(p[0])-6,p[2]-58)<2&&p[1]<-9,C.black]]},
 elephant:{parts:[[egg([0,6,38],[20,28,21]),C.gray,4],[egg([0,-26,52],[16,15,16]),C.gray,4],[path([[0,-38,50],[0,-46,38],[0,-48,24],[0,-54,16]],[7,6,5,4.5]),C.gray,3],[both(s=>egg([19*s,-22,54],[12,3,14])),C.gray,1.2],[both(s=>tube([11*s,-12,22],[11*s,-13,4],7,7)),C.gray,3],[both(s=>tube([11*s,24,22],[11*s,25,4],7,7)),C.gray,3]],
  marks:[[p=>hypot(p[1]+34,p[2]-56)<2&&Math.abs(p[0])>8,C.black]]},
 dog:{parts:[[egg([0,4,36],[14,27,14]),C.brown,4],[egg([0,-27,56],[13,13,13]),C.brown,3],[egg([0,-40,52],[7,8,6]),C.cream,2],[tube([0,-16,42],[0,-25,52],9),C.brown,3],[both(s=>egg([14*s,-24,56],[3.5,6,11])),C.brown,1],[both(s=>tube([8*s,-13,28],[8*s,-14,4],5.5,5.5)),C.brown,2],[both(s=>tube([8*s,22,28],[8*s,23,4],5.5,5.5)),C.brown,2],[tube([0,30,42],[0,44,56],4,3.2),C.brown,2]],
  marks:[[p=>hypot(Math.abs(p[0])-6,p[2]-60)<1.9&&p[1]<-30,C.black]]},
 whale:{parts:[[egg([0,-8,24],[25,36,23]),C.blue,4],[tube([0,20,24],[0,46,32],11,4.5),C.blue,6],[both(s=>tube([4*s,46,33],[17*s,55,36],5,4)),C.blue,2],[both(s=>egg([27*s,-8,14],[12,6,3.5])),C.blue,1.5]],marks:[[p=>p[2]<17&&p[1]<26&&Math.abs(p[0])<24.5,C.white],[p=>hypot(p[1]+30,p[2]-25)<2&&Math.abs(p[0])>8,C.black]]},
 fish:{parts:[[egg([0,0,26],[12,30,20]),C.orange,3],[tube([0,28,26],[0,42,38],6,5),C.orange,2],[tube([0,28,26],[0,42,14],6,5),C.orange,2],[egg([0,2,48],[3.2,12,8]),C.orange,1.5]],marks:[[p=>hypot(p[1]+18,p[2]-30)<2.6&&Math.abs(p[0])>3,C.black]]},
 snake:{parts:[[path([[0,-44,8],[0,-30,9],[0,0,8],[0,28,7],[0,50,5]],[7,8,8,6.5,3]),C.green,2],[egg([0,-46,10],[9,11,8]),C.green,3]],marks:[[p=>hypot(p[1]+48,p[2]-13)<1.7,C.black]]},
 octopus:{parts:[[egg([0,0,48],[22,22,24]),C.purple,3],...[22.5,67.5,112.5,157.5].map(a=>[both(s=>{const x=Math.sin(a*Math.PI/180),y=-Math.cos(a*Math.PI/180);return path([[s*x*13,y*13,28],[s*x*26,y*26,14],[s*x*42,y*42,7]],[7,6,4.5])}),C.purple,2])],marks:[[p=>hypot(Math.abs(p[0])-8,p[2]-50)<2.6&&p[1]<0,C.black]]},
 bird:{parts:[[egg([0,2,26],[18,24,20]),C.yellow,4],[egg([0,-12,54],[14,14,13]),C.yellow,4],[egg([0,-28,52],[6,7,3]),C.orange,.6],[both(s=>egg([18*s,6,28],[4,14,9])),C.yellow,1.2],[tube([0,22,32],[0,34,40],7,4),C.yellow,3]],marks:[[p=>hypot(Math.abs(p[0])-6,p[2]-58)<1.9&&p[1]<-18,C.black]]},
 longneck:{parts:[[egg([0,6,30],[16,26,17]),C.green,4],[path([[0,-14,36],[0,-26,54],[0,-30,76]],[10,7,6]),C.green,4],[egg([0,-35,80],[8,11,7.5]),C.green,2],[path([[0,28,30],[0,44,20],[0,60,10]],[10,6,3]),C.green,4],[both(s=>tube([10*s,-9,20],[10*s,-10,4],6.5,6.5)),C.green,2.5],[both(s=>tube([10*s,20,20],[10*s,21,4],6.5,6.5)),C.green,2.5]],marks:[[p=>hypot(p[1]+38,p[2]-83)<1.6&&Math.abs(p[0])>3,C.black]]},
 gingerbread:{parts:[[egg([0,0,78],[18,7,18]),C.brown,1.5],[egg([0,0,42],[17,7,24]),C.brown,3],[both(s=>tube([10*s,0,54],[36*s,0,52],7,7)),C.brown,2],[both(s=>tube([9*s,0,24],[17*s,0,7],7.5,7)),C.brown,2]],marks:[[p=>hypot(Math.abs(p[0])-7,p[2]-82)<2&&p[1]<0,C.black]]},
 star:{parts:[...[0,72,144,216,288].map(a=>[(p=>{const x=Math.sin(a*Math.PI/180),z=Math.cos(a*Math.PI/180);return tube([0,0,45],[x*36,0,45+z*36],12,5)(p)}),C.yellow,3])],flat:.62},
 heart:{parts:[[both(s=>tube([15*s,0,62],[1*s,0,24],19,6)),C.red,4]],flat:.7},
 ball:{parts:[[egg([0,0,30],[30,30,30]),C.blue,0]]},
};
// Surface nets: one point in every cell the surface passes through.
function build(toy,cell=2){
 const blend=(a,b,k)=>{if(!k)return Math.min(a,b);const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k/4};
 const squash=toy.flat||1,field=p=>{const q=[p[0],p[1]/squash,p[2]];let d=1e9;for(const [f,,k] of toy.parts)d=blend(d,f(q),k);return d};
 const N=[62,66,60],at=(i,j,k)=>[(i-N[0]/2)*cell,(j-N[1]/2)*cell,(k-4)*cell],id=(i,j,k)=>(i*(N[1]+1)+j)*(N[2]+1)+k,val=new Float32Array((N[0]+1)*(N[1]+1)*(N[2]+1));
 for(let i=0;i<=N[0];i++)for(let j=0;j<=N[1];j++)for(let k=0;k<=N[2];k++)val[id(i,j,k)]=field(at(i,j,k))||1e-6;
 const v=[],cells=new Map(),f=[],E=[];for(let a=0;a<8;a++)for(const b of [1,2,4])if(!(a&b))E.push([a,a|b]);
 for(let i=0;i<N[0];i++)for(let j=0;j<N[1];j++)for(let k=0;k<N[2];k++){
  const c=[0,1,2,3,4,5,6,7].map(a=>val[id(i+(a&1),j+(a>>1&1),k+(a>>2&1))]);if(c.every(x=>x>0)||c.every(x=>x<0))continue;
  const sum=[0,0,0];let n=0;for(const [a,b] of E)if(c[a]<0!==c[b]<0){const t=c[a]/(c[a]-c[b]),p=q=>[i+(q&1),j+(q>>1&1),k+(q>>2&1)],A=p(a),B=p(b);n++;for(let x=0;x<3;x++)sum[x]+=A[x]+t*(B[x]-A[x])}
  const g=sum.map(x=>x/n);cells.set(id(i,j,k),v.length);v.push([(g[0]-N[0]/2)*cell,(g[1]-N[1]/2)*cell,(g[2]-4)*cell]);
 }
 const quad=(a,b,c,d,turn)=>{const q=[a,b,c,d].map(x=>cells.get(x));if(q.some(x=>x==null))throw Error('toy touches the edge of its grid');if(turn)q.reverse();
  // The shorter diagonal, chosen alike on the left and the right.
  if(hypot(...sub(v[q[0]],v[q[2]]))<=hypot(...sub(v[q[1]],v[q[3]]))+1e-6)f.push([q[0],q[1],q[2]],[q[0],q[2],q[3]]);else f.push([q[0],q[1],q[3]],[q[1],q[2],q[3]])};
 for(let i=1;i<N[0];i++)for(let j=1;j<N[1];j++)for(let k=1;k<N[2];k++){
  const o=val[id(i,j,k)]<0;
  if(o!==val[id(i+1,j,k)]<0)quad(id(i,j-1,k-1),id(i,j,k-1),id(i,j,k),id(i,j-1,k),!o);
  if(o!==val[id(i,j+1,k)]<0)quad(id(i-1,j,k-1),id(i-1,j,k),id(i,j,k),id(i,j,k-1),!o);
  if(o!==val[id(i,j,k+1)]<0)quad(id(i-1,j-1,k),id(i,j-1,k),id(i,j,k),id(i-1,j,k),!o);
 }
 const surfaces=f.map(t=>{
  const p=[0,1,2].map(x=>(v[t[0]][x]+v[t[1]][x]+v[t[2]][x])/3),q=[p[0],p[1]/squash,p[2]];
  for(const [test,color] of toy.marks||[])if(test(q))return {color};
  let best=toy.parts[0][1],d=1e9;for(const [g,color] of toy.parts){const x=g(q);if(x<d){d=x;best=color}}return {color:best};
 });
 return {v,f,surfaces};
}
module.exports={TOYS,toy:(name,cell)=>build(TOYS[name],cell)};
