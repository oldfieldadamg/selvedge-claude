// The sewing guide: steps in a workable order, pages that fit, a true-scale PDF.
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const files=['geometry','shell','viewport','organic','surface','simplify','flatten','cut-lessons','shapes','plan','reduce','pieces','details','sewing','sheet','pdf','guide','pages','example','planner','sewn','remold','bulges','twins'];
// One plain function around the app's scripts: global lookups in a vm context are slow.
const env=new Function('document',files.map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n;\n')+'\n;return {PAPERS,TALL,COLUMN,PATTERN,SHARE,WORDS,stack,tooLarge,largestOnePage,startSize,inInches,runsOf,plushName,pdfPath,tilePiece,drawTemplate,stepBlocks,cutPages,wordsPage,coverPage,detailCards,patternSheets,guidePages,buildGuide,makePdf,exampleModel,buildPlan,planModel}')({getElementById:()=>null});
const inside=(p,l)=>{let c=false;for(let i=0,j=l.length-1;i<l.length;j=i++)if((l[i][1]>p[1])!==(l[j][1]>p[1])&&p[0]<(l[j][0]-l[i][0])*(p[1]-l[i][1])/(l[j][1]-l[i][1])+l[i][0])c=!c;return c};
(async()=>{
 const model=env.exampleModel(),plan=env.planModel(model),settings={size:env.startSize(plan),gap:6,colors:{},details:{},pairs:true};
 // Sewn on screen, the brown part still stands on the front instead of drowning in the puffed-up body.
 // It loses some height, since the body bulges most under its middle.
 {const M=plan.mesh,out=V=>{
   const group=M.f.map((_,i)=>M.centers[M.part[i]].part),mine=M.f.flatMap((t,i)=>group[i]?t:[]).map(k=>V[k]),mid=[0,2].map(k=>mine.reduce((n,p)=>n+p[k],0)/mine.length);
   const front=want=>{let far=-Infinity;M.f.forEach((t,i)=>{if(!!group[i]!==want)return;const [a,b,c]=t.map(k=>V[k]),d=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]),x=mid[0]+.013-a[0],z=mid[1]+.017-a[2],u=(x*(c[2]-a[2])-z*(c[0]-a[0]))/d,w=((b[0]-a[0])*z-(b[2]-a[2])*x)/d;if(u>=0&&w>=0&&u+w<=1)far=Math.max(far,plan.front*(a[1]+u*(b[1]-a[1])+w*(c[1]-a[1])))});return far};
   return front(true)-front(false)};
  const planned=out(M.v),sewn=out(M.sewn);assert(planned>1&&sewn>.4*planned,'The brown part should stand out: planned '+planned.toFixed(1)+', sewn '+sewn.toFixed(1))}
 // The example reads as intended: a face, a matching pair of sides, a pit with an outline.
 assert.deepEqual([...plan.details.filter(d=>d.used).map(d=>d.kind)].sort(),['cheek','eye','mouth']);
 assert(plan.pieces.some(p=>p.fold)&&plan.parts.length===2);
 for(const p of plan.pieces)for(const s of p.shape.sockets){const all=s.loops.flat();assert(all.filter(q=>inside(q,p.shape.outline)).length>=.5*all.length,'An outline lies beside its piece')}
 // Every opening is announced in the step that would close it, before turning.
 const guide=await env.buildGuide(plan,settings,'Avocado');let open=0;
 for(const s of guide.steps){
  if(s.stop){assert.equal(open,0);open=+s.stop.match(/Leave ([\d.]+) cm/)[1];assert(open>=2&&open<=7,'Opening of '+open+' cm')}
  if(s.kind==='turn'&&/close/.test(s.title)){assert(open>0,'Nothing was left open to turn through');open=0}
  assert(!/undefined|NaN|null/.test([s.title,...s.text,s.stop||'',s.flat||''].join(' ')),s.title);
 }
 assert.equal(open,0);
 const sewn=new Set(guide.steps.filter(s=>s.kind==='sew').flatMap(s=>s.title.match(/\b[A-Z]{1,2}\b/g)||[]));
 for(const p of plan.pieces)assert(sewn.has(p.letter),'Piece '+p.letter+' is never sewn');
 assert.equal(guide.steps.filter(s=>s.kind==='attach').length,1);
 // Numbers in the list of details are the ones printed on the pieces.
 const sheet=env.patternSheets(plan,settings).map(s=>s.body).join('');
 for(const d of env.detailCards(plan,settings).filter(d=>d.use!=='skip'))assert(sheet.includes('>'+d.tag+'<'),d.tag+' is missing on the pattern');
 // Nothing is taller than a page, and each paper has the same number of pattern pages.
 for(const b of [...env.stepBlocks(guide),env.stack(env.cutPages(guide,guide.steps[0])),env.stack(env.wordsPage(guide)),env.coverPage(guide)])assert(b.h<=env.TALL,'A block is '+b.h+' mm tall');
 const letter=env.guidePages(plan,settings,guide,'letter'),a4=env.guidePages(plan,settings,guide,'a4');
 assert.equal(letter.taped,0);assert.equal(letter.sheets,a4.sheets);assert.equal(letter.pages.length,a4.pages.length);
 for(const p of letter.pages)assert(!/NaN|undefined/.test(p));
 // Fabric is marked on its wrong side, so a face is reversed on the paper. Seen
 // from the front: blue low on the left, red high on the left, black low on the right.
 {
  const odd=env.exampleModel(),{data,width,height}=odd.surfaces.find(s=>s.image).image,ink=[[-12,4,'blue',[30,60,200]],[-10,24,'red',[200,30,30]],[12,4,'black',[38,33,30]]];
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){const x=(i+.5)/width*80-40,z=50-(j+.5)/height*100;data.set([...(ink.find(q=>Math.hypot(x-q[0],z-q[1])<4.5)?.[3]||[214,224,128]),255],4*(j*width+i))}
  const lone=env.planModel(odd,{mirror:'none'}),at={};
  for(const d of lone.details.filter(d=>d.used)){
   const hex=lone.palette[d.colors[0]].hex,rgb=[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)),name=ink.find(q=>q[3].every((x,k)=>Math.abs(x-rgb[k])<40))?.[2];
   const path=env.drawTemplate(lone,lone.pieces[d.pieces[0]],settings,false).body(0,0).match(new RegExp('<path d="([^"]+)" fill="'+hex+'" fill-opacity="[^"]+" fill-rule'))[1],n=path.match(/-?[\d.]+/g).map(Number),mean=k=>n.filter((_,i)=>i%2===k).reduce((s,x)=>s+x,0)/(n.length/2);
   at[name]=[mean(0),mean(1)];
  }
  const {blue,red,black}=at,turn=(black[0]-blue[0])*(red[1]-blue[1])-(black[1]-blue[1])*(red[0]-blue[0]);
  assert(turn>0,'Pieces are drawn for the right side of the fabric');
 }
 // The suggested size needs no tape; a large one is tiled without losing any edge.
 const start=env.startSize(plan);assert.equal(start%10,0);assert(start>=150&&start<=400);assert.equal(env.tooLarge(plan,Math.min(start,env.largestOnePage(plan,6)),6).length,0);
 assert(env.patternSheets(plan,{...settings,size:400}).some(s=>s.tiled));
 for(const p of plan.pieces){
  const t={...env.drawTemplate(plan,p,{...settings,size:400},false),letter:p.letter};if(t.w<=env.COLUMN&&t.h<=env.PATTERN)continue;
  const tiles=env.tilePiece(t).map(q=>q.body.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)),hit=(x,y)=>tiles.some(([a,b,w,h])=>x>=a-.01&&x<=a+w+.01&&y>=b-.01&&y<=b+h+.01),flat=t.edge.every(([x,y])=>hit(x,y)),side=t.edge.every(([x,y])=>hit(t.h-y,x));
  assert(flat||side,'Part of '+p.letter+' is on no page');
 }
 // PDF: readable structure, true size.
 for(const [set,name] of [[letter,'letter'],[a4,'a4']]){
  const {w,h}=env.PAPERS[name],bytes=Buffer.from(await env.makePdf(set.pages,{w,h,title:'Bär'})),text=bytes.toString('latin1');
  assert(text.startsWith('%PDF-1.5')&&text.trimEnd().endsWith('%%EOF'));
  const at=+text.match(/startxref\n(\d+)/)[1];assert.equal(text.slice(at,at+4),'xref');
  [...text.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m,i)=>assert.equal(text.slice(+m[1],+m[1]+String(i+1).length+6),(i+1)+' 0 obj'));
  assert.equal([...text.matchAll(/\/Type\/Page\/Parent/g)].length,set.pages.length);
  const box=text.match(/MediaBox\[0 0 ([\d.]+) ([\d.]+)\]/);assert(Math.abs(box[1]-w*72/25.4)<.01&&Math.abs(box[2]-h*72/25.4)<.01);
  const streams=[...text.matchAll(/<<\/Length (\d+)\/Filter\/FlateDecode>>\nstream\n/g)].map(m=>zlib.inflateSync(bytes.subarray(m.index+m[0].length,m.index+m[0].length+ +m[1])).toString('latin1')),first=streams[set.first];
  assert(first.startsWith('2.834646 0.000000 0.000000 -2.834646 0.000000 '),'Pages are not drawn in millimetres');
  assert(first.includes('0 0 m\n50 0 l\n50 50 l\n0 50 l\nh')&&first.includes('(Measure me)'));
  assert(streams.every(s=>(s.match(/^q$/gm)||[]).length===(s.match(/^Q$/gm)||[]).length));
 }
 assert.equal(env.pdfPath('M1 2h3v4l-1-1Z').split('\n').join('|'),'1 2 m|4 2 l|4 6 l|3 5 l|h');
 assert.equal(env.plushName('my_red-fox.v2.glb'),'My red fox v2');assert.equal(env.plushName('猫.glb'),'My');assert.equal(env.plushName('Bär.obj'),'Bär');assert.equal(env.plushName('…'),'My');
 assert.equal(env.inInches(180),'7 in');assert.equal(env.inInches(6),'¼ in');assert.equal(env.inInches(200),'7¾ in');
 assert.equal(env.runsOf([4,6,7,9,10,11]),'D4, D6, D7, D9–D11');
 console.log('PASS guide: '+guide.steps.length+' steps, '+letter.pages.length+' pages');
})().catch(e=>{console.error(e);process.exit(1)});
