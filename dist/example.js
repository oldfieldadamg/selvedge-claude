// The example on the first screen: an avocado with a face, built from formulas.
// Front is -y and up is z, as in every opened model.
function exampleModel(){
 const v=[],f=[],surfaces=[],W=320,H=400,data=new Uint8ClampedArray(4*W*H);
 const near=(x,z,a,b,r)=>Math.hypot(Math.abs(x)-a,z-b)<r;
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const x=(i+.5)/W*80-40,z=50-(j+.5)/H*100;
  const ink=near(x,z,9,15,2.5)?[38,33,30]:near(x,z,15,9.5,2.7)?[240,150,140]:Math.abs(x)<4.6&&Math.abs(z-(8.6+.13*x*x))<.6?[38,33,30]:[214,224,128];
  data.set([...ink,255],4*(j*W+i));
 }
 const image={width:W,height:H,data},flesh=t=>({image,color:[255,255,255],coords:t.map(k=>[(v[k][0]+40)/80,(50-v[k][2])/100])});
 // Rings from bottom to top between two end points.
 const solid=(rows,around,at,look)=>{
  const base=v.length,id=(r,k)=>base+1+(r-1)*around+(k+around)%around,add=t=>{f.push(t);surfaces.push(look(t))};
  v.push(at(0,0));for(let r=1;r<rows;r++)for(let k=0;k<around;k++)v.push(at(r/rows,2*Math.PI*k/around));v.push(at(1,0));
  const last=v.length-1;
  for(let k=0;k<around;k++){
   add([base,id(1,k),id(1,k+1)]);add([last,id(rows-1,k+1),id(rows-1,k)]);
   for(let r=1;r<rows-1;r++){add([id(r,k),id(r+1,k),id(r+1,k+1)]);add([id(r,k),id(r+1,k+1),id(r,k+1)])}
  }
 };
 const skin={color:[72,116,38]},stone={color:[150,92,44]},snap=x=>Math.abs(x)<1e-9?0:x;
 solid(26,40,(t,a)=>{
  const u=-Math.cos(Math.PI*t),r=34*Math.sqrt(Math.max(0,1-u*u))*(1-.36*u),c=Math.cos(a);
  return [snap(r*Math.sin(a)),snap(r*c*(c>0?.86:.17)),50*u];
 },t=>t.reduce((s,k)=>s+v[k][1],0)<0?flesh(t):skin);
 solid(14,20,(t,a)=>{const u=-Math.cos(Math.PI*t),r=Math.sqrt(Math.max(0,1-u*u));return [snap(13.5*r*Math.sin(a)),-5.5+11*r*Math.cos(a),-16+16*u]},()=>stone);
 return {v,f,surfaces};
}
