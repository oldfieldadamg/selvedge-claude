// Standard sewing cuts for basic shapes. A cut set is a few straight cuts made
// together: two halves, a center strip between two sides, wedges around a ball.
// Many of them only pay off once every cut is made, so a search that adds one
// seam at a time does not find them. train-cuts.cjs measures every set on
// generated balls, tubes, cones, boxes and domes; CUT_LESSONS keeps the results,
// and a new region tries the sets that worked best on the shapes most like it.
const WEDGE=Math.PI/180;
// Directions are written in the region's own frame: across (left to right),
// long (its longest direction) and deep (the remaining one). `at` is a share of
// the reach from the middle; `end` takes a flat piece off one end first.
const CUT_SETS=(()=>{
 const around=t=>[Math.cos(t*WEDGE),0,Math.sin(t*WEDGE)],sets={};
 // Regions on the mirror line hold the right half; each cut is also made on the left.
 const center={
  'front and back':[{n:[0,0,1]}],'top and bottom':[{n:[0,1,0]}],
  'sides and strip':[{n:[1,0,0],at:.34}],'sides and wide strip':[{n:[1,0,0],at:.52}],
  'sides and strip, wide above':[{n:[.94,-.34,0],at:.3}],'sides and strip, wide below':[{n:[.94,.34,0],at:.3}],
  'front, back and sides':[{n:around(45)},{n:around(-45)}],'front, back and wide sides':[{n:around(32)},{n:around(-32)}],
  'six wedges':[{n:around(30)},{n:[0,0,1]},{n:around(-30)}],
 };
 const single={
  'halves':[{n:[0,0,1]}],'halves, turned':[{n:[1,0,0]}],'halves, slanted':[{n:around(45)}],'halves, slanted back':[{n:around(-45)}],
  'crosswise':[{n:[0,1,0]}],
  'quarters':[{n:[1,0,0]},{n:[0,0,1]}],'quarters, turned':[{n:around(45)},{n:around(-45)}],
  'sides and strip':[{n:[1,0,0],at:.36},{n:[1,0,0],at:-.36}],'front, back and strip':[{n:[0,0,1],at:.36},{n:[0,0,1],at:-.36}],
  'six wedges':[{n:[1,0,0]},{n:around(60)},{n:around(-60)}],
 };
 for(const [kind,list] of Object.entries({center,single}))for(const [name,planes] of Object.entries(list)){
  sets[kind+': '+name]={kind,name,planes};
  if(planes[0].n[1]===0)for(const end of [1,-1])sets[kind+': '+name+(end>0?', far end':', near end')]={kind,name:name+' with an end piece',planes,end};
 }
 return sets;
})();
const CUT_NAMES=Object.keys(CUT_SETS);
// Middle, directions and reach of a region, weighted by area.
function regionFrame(s,faces,center){
 let total=0;const mid=[0,0,0],spread=[[0,0,0],[0,0,0],[0,0,0]],spots=faces.map(i=>[average(s.f[i].map(k=>s.v[k])),triangleArea(s,i)]);
 for(const [p,a] of spots){total+=a;for(let k=0;k<3;k++)mid[k]+=a*p[k]}
 for(let k=0;k<3;k++)mid[k]/=total;
 if(center)mid[0]=0;
 for(const [p,a] of spots)for(let i=0;i<3;i++)for(let j=0;j<3;j++)spread[i][j]+=a*(p[i]-mid[i])*(p[j]-mid[j])/total;
 let across=[1,0,0],long;
 if(center){
  const t=.5*Math.atan2(2*spread[1][2],spread[1][1]-spread[2][2]);long=[0,Math.cos(t),Math.sin(t)];
 }else{
  const strongest=(m,skip)=>{let d=unit3([.31,.52,.79]);for(let i=0;i<60;i++){if(skip)d=sub(d,skip.map(x=>x*dot(d,skip)));d=unit3(m.map(r=>dot(r,d)))}return d};
  long=strongest(spread);across=strongest(spread,long);across=unit3(sub(across,long.map(x=>x*dot(across,long))));
 }
 const deep=cross(across,long),axes=[across,long,deep],used=new Set(faces.flatMap(i=>s.f[i]));
 const low=[1e9,1e9,1e9],high=[-1e9,-1e9,-1e9];
 for(const k of used){const d=sub(s.v[k],mid);axes.forEach((x,j)=>{const t=dot(d,x);low[j]=Math.min(low[j],t);high[j]=Math.max(high[j],t)})}
 return {mid,axes,low,high,area:total,center};
}
// The open edge marks the near end; closed shapes use their fuller end.
function orientFrame(s,faces,frame){
 const rim=new Map();
 for(const i of faces)for(let j=0;j<3;j++){const a=s.f[i][j],b=s.f[i][(j+1)%3],k=edgeId(a,b);rim.set(k,(rim.get(k)||0)+1)}
 let open=0,lean=0;const [,long]=frame.axes;
 for(const [k,n] of rim){
  if(n!==1)continue;
  const a=s.v[Math.floor(k/EDGE)],b=s.v[k%EDGE];if(frame.center&&a[0]===0&&b[0]===0)continue;
  const l=len(sub(a,b));open+=l;lean+=l*dot(sub(mix(a,b,.5),frame.mid),long);
 }
 frame.open=open;
 if(!open){let up=0;for(const i of faces){const t=dot(sub(average(s.f[i].map(k=>s.v[k])),frame.mid),long);up+=triangleArea(s,i)*Math.sign(t)*t*t}lean=up}
 if(lean>0){
  frame.axes[1]=long.map(x=>-x);frame.axes[2]=frame.axes[2].map(x=>-x);
  for(const j of [1,2]){const t=frame.low[j];frame.low[j]=-frame.high[j];frame.high[j]=-t}
 }
 return frame;
}
// Ten numbers that say which basic shape a region resembles, whatever its size.
function describeRegion(s,faces,frame){
 const [across,long,deep]=frame.axes,n=8,girth=new Array(n).fill(0),mx=new Array(n).fill(0),mz=new Array(n).fill(0),span=frame.high[1]-frame.low[1]||1,twice=frame.center?2:1;
 const wide=frame.center?2*frame.high[0]:frame.high[0]-frame.low[0],thick=frame.high[2]-frame.low[2];let corner=0;
 for(const i of faces){
  // Four samples to a triangle keep the slices even on a coarse mesh.
  const c=average(s.f[i].map(k=>s.v[k])),a=triangleArea(s,i)/4;
  for(const p of [c,...s.f[i].map(k=>mix(c,s.v[k],.5))]){
   const d=sub(p,frame.mid),j=Math.max(0,Math.min(n-1,Math.floor(n*(dot(d,long)-frame.low[1])/span)));
   girth[j]+=twice*a;mx[j]+=a*dot(d,across);mz[j]+=a*dot(d,deep);
   corner+=a*Math.min(1,Math.abs(2*dot(d,across)/wide))*Math.min(1,Math.abs(2*(dot(d,deep)-(frame.low[2]+frame.high[2])/2)/thick));
  }
 }
 const most=Math.max(...girth),at=j=>[frame.center?0:mx[j]*twice/girth[j]||0,mz[j]*twice/girth[j]||0],a=at(1),b=at(n-2);let bend=0;
 for(let j=2;j<n-2;j++){const t=(j-1)/(n-3),c=at(j);bend=Math.max(bend,Math.hypot(c[0]-a[0]-t*(b[0]-a[0]),c[1]-a[1]-t*(b[1]-a[1])))}
 const middle=girth.slice(1,-1),waist=middle.reduce((w,g,j)=>Math.min(w,g/Math.min(Math.max(...middle.slice(0,j+1)),Math.max(...middle.slice(j)))),1);
 return [Math.log(wide/span),Math.log(thick/span),2.5*bend/Math.max(1e-6,Math.min(wide,thick)),girth[0]/most,girth[n-1]/most,(girth[1]+girth[2])/most/2,(girth[n-2]+girth[n-3])/most/2,Math.min(1.5,twice*frame.open*span/n/most),1.6*(1-waist),3*corner/frame.area].map(x=>+x.toFixed(3));
}
function placeCuts(set,frame){
 const turn=n=>frame.axes.reduce((v,axis,j)=>v.map((x,k)=>x+n[j]*axis[k]),[0,0,0]),out=[];
 if(set.end){
  // Take a flat piece off one end: a base, sole or crown.
  const n=turn([0,set.end,0]),far=set.end>0?frame.high[1]:-frame.low[1];
  out.push({n,level:dot(frame.mid,n)+far-Math.max(1.7,.1*(frame.high[1]-frame.low[1])),alone:true});
 }
 for(const p of set.planes){
  const n=unit3(turn(p.n)),reach=frame.center?frame.high[0]:(frame.high[0]-frame.low[0])/2,deep=(frame.high[2]-frame.low[2])/2;
  const mid=frame.mid.map((x,k)=>x+(frame.center?0:(frame.low[0]+frame.high[0])/2*frame.axes[0][k]*(p.at==null?0:1)));
  out.push({n,level:dot(mid,n)+(p.at||0)*(Math.abs(p.n[0])>.5?reach:deep)});
 }
 return out;
}
// Cut a trial copy and return its connected pieces, or null if one is a scrap.
function cutTrial(base,planes,smallest=.035){
 const t={...base,v:base.v.slice()};let part=t.f.map(()=>1);
 for(const p of planes){
  const faces=[];part.forEach((x,i)=>{if(x>0)faces.push(i)});
  const {origin,side}=cutSurface(t,k=>dot(t.v[k],p.n)-p.level,faces),old=part;
  part=origin.map((o,i)=>old[o]<0?old[o]:p.alone?(side[i]>0?-1:1):2*old[o]+(side[i]>0?1:0));
 }
 const groups=facePatches(t,part).groups,area=groups.map(g=>g.reduce((a,i)=>a+triangleArea(t,i),0)),total=area.reduce((a,b)=>a+b,0);
 return groups.length<2||area.some(a=>a<smallest*total)?null:{trial:t,parts:groups};
}
// Strain left by a cut set, and what it costs in pieces to sew.
function scoreCuts(cut,context,options){
 const results=[];let worst=0,sum=0,area=0,pieces=0;
 for(const faces of cut.parts){
  const r=assessPanel(cut.trial,faces,context(faces,cut.trial),options);if(!r||r.flat.flips>.02)return null;
  results.push(r);const strain=r.strain+(r.broken?.5:0);
  worst=Math.max(worst,strain);sum+=r.area*strain;area+=r.area;pieces+=r.fold||!context.center?1:2;
 }
 return {results,worst,mean:sum/area,pieces,cost:.75*worst+.25*sum/area+.02*pieces};
}
// Every set, those that worked on the most similar training shapes first.
function suggestCuts(kind,shape,count=99,lessons=typeof CUT_LESSONS==='undefined'?null:CUT_LESSONS){
 const all=CUT_NAMES.filter(k=>CUT_SETS[k].kind===kind),known=lessons?.[kind];
 if(!known?.length)return all;
 const near=known.map(([d,best])=>({gap:d.reduce((g,x,i)=>g+(x-shape[i])**2,0),best})).sort((a,b)=>a.gap-b.gap).slice(0,7),votes=new Map();
 const vote=(best,weight)=>best.forEach(([k,loss])=>votes.set(k,(votes.get(k)||0)+weight*Math.max(0,1-loss/8)));
 for(const {gap,best} of near)vote(best,1/(.05+gap));
 // Sets that suit most shapes stay in the running when nothing is very similar.
 for(const {best} of near.length?known.map(([,best])=>({best})):[])vote(best,1.2/known.length);
 const ranked=[...votes].sort((a,b)=>b[1]-a[1]).map(([k])=>all[k]);
 return ranked.concat(all.filter(k=>!ranked.includes(k))).slice(0,count);
}
