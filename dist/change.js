// Changing the pieces by tapping the plush. A tap on a seam or a piece offers
// what can be done there; planning again keeps every wish that can be met.
const WISH_WORDS={join:'One piece instead of two',dart:'No dart here',merge:'Sewn in one with the body',split:'A separate part',same:'Same paper for both',own:'Its own paper'};
const faceSpot=(mesh,i)=>average(mesh.f[i].map(k=>mesh.v[k]));
// Everything along one seam: the edges between the same two pieces.
function seamAt(state,edge){
 const {mesh}=state.plan;
 if(!state.edges){const at=state.edges=new Map();mesh.f.forEach((t,i)=>t.forEach((a,j)=>{const k=key(a,t[(j+1)%3]);if(at.has(k))at.get(k).push(i);else at.set(k,[i])}))}
 const faces=state.edges.get(edge)||[],[i,j]=faces;if(faces.length<2){
  // Limbs are sewn on, so their rim has cloth on one side only.
  return i==null||mesh.piece[i]<0?null:{kind:state.plan.parts[mesh.centers[mesh.part[i]].part].role==='limb'?'limb':'rim',i,j:i,line:rimOf(state,i)};
 }
 const p=mesh.piece[i],q=mesh.piece[j],slit=new Set(mesh.darts.map(e=>key(...e)));if(p<0||q<0)return null;
 if(p===q&&slit.has(edge))return {kind:'dart',i,j,line:slit};
 if(p===q)return {kind:'middle',i,j,line:new Set([edge])};
 const line=new Set();for(const [k,l] of state.edges)if(l.length===2){const a=mesh.piece[l[0]],b=mesh.piece[l[1]];if((a===p&&b===q||a===q&&b===p)&&mesh.part[l[0]]===mesh.part[i]&&mesh.side[l[0]]===mesh.side[i])line.add(k)}
 return {kind:'join',i,j,line};
}
const rimOf=(state,i)=>{const {mesh}=state.plan,out=new Set();for(const [k,l] of state.edges)if(l.length===1&&mesh.part[l[0]]===mesh.part[i])out.add(k);return out};
function drawChange(canvas,state,look){
 const {plan}=state,{mesh}=plan,{pick}=easy,tint=mesh.piece.map((p,i)=>mesh.trim[i]>=0?plan.trims[mesh.trim[i]].color:p<0?blank:pieceTints[paperOf(plan,p)%pieceTints.length]),focus=new Set();
 if(pick&&pick.state!==state)easy.pick=null;
 if(easy.pick?.face!=null){const p=mesh.piece[easy.pick.face];mesh.piece.forEach((q,i)=>{if(q>=0&&paperOf(plan,q)===paperOf(plan,p))focus.add(i)})}
 paintModel(canvas,mesh,tint,{...look,joined:state.joined,focus,marked:easy.pick?.seam?.line,shade:true,tap:({face,edge})=>tapPlush(state,face,edge)});
 const busy=!planState.plan&&!planState.error;el('easy').querySelector('.eStage').classList.toggle('waiting',busy);
 const html=busy?progressBar(planState):(easy.before?'<p class="good" role="status">'+easy.before+'</p>':'')+picked(state)+(easy.said?'<p class="care" role="alert">'+easy.said+'</p>':'');if(el('easyPicked').innerHTML!==html)el('easyPicked').innerHTML=html;
 const list=planning.wishes.length&&!busy?'<h3>Your changes</h3><ul class="eWishes">'+planning.wishes.map((w,i)=>'<li>'+WISH_WORDS[w.do]+(w.on?' · '+escapeText(w.on):'')+'<button class="link" data-undo="'+i+'">Undo</button></li>').join('')+'</ul>':'';if(el('easyWishes').innerHTML!==list)el('easyWishes').innerHTML=list;
}
function tapPlush(state,face,edge){
 if(!planState.plan)return;const {plan}=state,{mesh}=plan;easy.said=easy.before='';
 if(easy.pairing){
  // The second of two parts that should share their paper.
  const a=easy.pairing,part=mesh.centers[mesh.part[face]].part;easy.pairing=null;
  if(part!==a.part&&plan.parts[part].role==='limb'){makeWish('same',{a:a.at,b:faceSpot(mesh,face),on:partName(plan,easySettings(),a.part)});return}
  easy.said='Tap an arm, a leg or an ear to pair it with.';render();return;
 }
 const seam=edge&&seamAt(state,edge);easy.pick=seam?{state,seam}:mesh.piece[face]>=0?{state,face}:null;render();
}
const wishButton=(w,t)=>'<button class="btn" data-wish="'+w+'">'+t+'</button>';
// What was tapped, in words, and what can be done with it.
function picked(state){
 const {plan}=state,{mesh}=plan,{pick}=easy,settings=easySettings();
 if(easy.pairing)return '<p><b>Now tap the other part.</b> Both will use the same paper pieces.</p>';
 if(!pick)return '<p>Tap a seam to take it out, or tap a piece to see what you can change.</p>';
 if(pick.seam){
  const {kind,i,j}=pick.seam,L=k=>'<b>'+plan.pieces[mesh.piece[k]].letter+'</b>',part=mesh.centers[mesh.part[i]].part;
  if(kind==='join')return '<p>The seam between '+L(i)+' and '+L(j)+'.</p>'+wishButton('join','Take out this seam');
  if(kind==='dart')return '<p>A dart: a small fold that shapes piece '+L(i)+'.</p>'+wishButton('dart','Take out this dart');
  if(kind==='limb')return '<p>Here the '+partName(plan,settings,part).toLowerCase()+' is sewn on.</p>'+wishButton('merge','Make it one with the body');
  return '<p>'+(kind==='middle'?'This seam joins the left and right halves, so it has to stay.':'This part is separate in the 3D model, so it’s sewn on here.')+'</p>';
 }
 const piece=plan.pieces[mesh.piece[pick.face]],{part}=piece,p=plan.parts[part],shared=plan.pieces.some(q=>q.part!==part&&paperOf(plan,q.id)===paperOf(plan,piece.id)),limb=p.role==='limb',limbs=plan.parts.filter(q=>q.role==='limb'&&q.pair).length;
 return '<p>Piece <b>'+piece.letter+'</b>, '+escapeText(pieceName(plan,settings,piece).toLowerCase())+'.</p>'+(limb?wishButton('merge','Make it one with the body'):'')+(limb&&p.pair&&shared?wishButton('own','Give it its own paper'):limb&&p.pair&&limbs>1?wishButton('pair','Use the same paper as another part'):'')+(limb?'':wishButton('split','Make the spot I tapped a separate part'));
}
function makeWish(what,more){
 const {pick}=easy,{plan}=pick?.state||planning.last,{mesh}=plan,settings=easySettings();let wish;
 const partOf=i=>mesh.centers[mesh.part[i]].part,label=i=>partName(plan,settings,partOf(i));
 // The far end of a limb is the surest way to name it.
 const tip=i=>{const mine=[];mesh.f.forEach((t,k)=>{if(mesh.part[k]===mesh.part[i])mine.push(...t)});const rim=new Set([...rimOf(pick.state,i)].flatMap(k=>k.split('-').map(Number))),base=average((rim.size?[...rim]:mine).map(k=>mesh.v[k]));return mine.reduce((b,k)=>len(sub(mesh.v[k],base))>len(sub(mesh.v[b],base))?k:b,mine[0])};
 if(what==='pair'){easy.pairing={part:partOf(pick.face),at:faceSpot(mesh,pick.face)};render();return}
 if(what==='same')wish={do:'same',...more};
 else{
  const i=pick.seam?pick.seam.i:pick.face,at=faceSpot(mesh,i);if(!pick.state.edges)seamAt(pick.state,'');
  wish=what==='join'?{do:'join',a:at,b:faceSpot(mesh,pick.seam.j),on:[i,pick.seam.j].map(k=>plan.pieces[mesh.piece[k]].letter).join(' and ')}:what==='merge'?{do:'merge',at:mesh.v[tip(i)],on:label(i)}:{do:what,at,on:what==='split'?'':label(i)};
  // Taking off and putting back are opposites, not two wishes.
  const other={merge:'split',own:'same'}[what];
  if(other){const near=planning.wishes.findIndex(w=>w.do===other&&[w.at,w.a,w.b].some(p=>p&&len(sub(onHalf(p,plan.mirror.axis>=0),onHalf(at,plan.mirror.axis>=0)))<18));if(near>=0){chooseWishes(planning.wishes.filter((_,k)=>k!==near));return}}
 }
 easy.pick=null;easy.said=easy.before='';easy.was=plan;easy.trying=planning.wishes.length;chooseWishes([...planning.wishes,wish]);
}
// Called when a plan is ready: a wish that could not be met is taken back.
function answerWish(state){
 if(easy.trying==null||state!==planState)return;
 const n=easy.trying,answer=state.plan?state.plan.wishes?.[n]:{why:'That change leaves no pattern that can be sewn, so the pieces stay as they were.'};easy.trying=null;
 if(answer&&!answer.ok){easy.said=answer.why;planning.wishes=planning.wishes.filter((_,i)=>i!==n);startPlan();return}
 const now=[cutCount(state.plan),sewCount(state.plan)],was=[cutCount(easy.was),sewCount(easy.was)];
 easy.before='<b>Done.</b> '+(now.join()===was.join()?'Still '+count(now[0],'piece')+' and '+count(now[1],'seam')+'.':'Now '+count(now[0],'piece')+' and '+count(now[1],'seam')+'. Before: '+was[0]+' and '+was[1]+'.');
}
