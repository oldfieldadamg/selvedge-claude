// A small PDF writer, so a guide is saved at its true size without a print dialog.
// Pages are drawn as SVG in millimetres; the few SVG features used in this app
// are translated one to one. Text uses the fonts every PDF reader has built in.
const FACES=['sans','bold','serif'],FACE_WIDTHS={
 sans:'278278355556556889667191333333389584278333278278556556556556556556556556556556278278584584584556999667667722722667611778722278500667556833722778667778722667611722667944667667611278278278469556333556556500556556278556556222222500222833556556556556333500278556500722500500500334260334584',
 bold:'278333474556556889722238333333389584278333278278556556556556556556556556556556333333584584584611975722722722722667611778722278556722611833722778667778722667611722667944667667611333278333584556333556611556611556333611611278278556278889611611611611389556333611556778556556500389280389584',
 serif:'250333408500500833778180333333500564250333250278500500500500500500500500500500278278564564564444921722667667722611556722722333389722611889722722556722667556611722722944722722611333278333469500333444500444500444333500500278278500278778500500500500333389278500500722500500444480200480541'};
// Signs outside plain ASCII: PDF code and width in each face.
const SIGNS={'‘':[145,222,278,333],'’':[146,222,278,333],'“':[147,333,500,444],'”':[148,333,500,444],'•':[149,350,350,350],'–':[150,556,556,500],'—':[151,1000,1000,1000],'…':[133,1000,1000,1000],'°':[176,400,400,400],'·':[183,333,333,333],'¼':[188,834,834,750],'½':[189,834,834,750],'¾':[190,834,834,750],'×':[215,584,584,564]};
const canPrint=c=>{const k=c.codePointAt(0);return k>=32&&k<127||k>160&&k<256||!!SIGNS[c]};
function textWidth(text,size,face='sans'){
 let sum=0;const w=FACE_WIDTHS[face],n=FACES.indexOf(face)+1;
 for(const c of String(text)){const k=c.codePointAt(0);sum+=k>=32&&k<127?+w.substr(3*(k-32),3):SIGNS[c]?.[n]??556}
 return sum*size/1000;
}
const pdfText=t=>'('+[...t].map(c=>{const k=SIGNS[c]?.[0]??c.codePointAt(0);return !canPrint(c)?'?':k>126?'\\'+k.toString(8).padStart(3,'0'):'()\\'.includes(c)?'\\'+c:c}).join('')+')';
const pdfNum=x=>{const t=(+x).toFixed(3).replace(/\.?0+$/,'');return t==='-0'||t===''?'0':t};
const pdfNums=(...a)=>a.map(pdfNum).join(' ');
const unescapeText=t=>t.replace(/&(lt|gt|quot|amp|#39);/g,(_,k)=>({lt:'<',gt:'>',quot:'"',amp:'&','#39':"'"})[k]);
// SVG path data as PDF path operators.
function pdfPath(d){
 const t=d.match(/[a-df-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi)||[],out=[];let i=0,op='',x=0,y=0,sx=0,sy=0,qx=0,qy=0;
 const next=()=>+t[i++],curve=(a,b,p,q)=>{out.push(pdfNums(x+2/3*(a-x),y+2/3*(b-y),p+2/3*(a-p),q+2/3*(b-q),p,q)+' c');qx=a;qy=b;x=p;y=q};
 while(i<t.length){
  if(/^[a-z]/i.test(t[i]))op=t[i++];else if(op==='M')op='L';else if(op==='m')op='l';
  const k=op.toUpperCase(),rel=op!==k,ox=rel?x:0,oy=rel?y:0;
  if(k==='Z'){out.push('h');x=sx;y=sy;continue}
  if(k==='M'){x=ox+next();y=oy+next();sx=x;sy=y;out.push(pdfNums(x,y)+' m')}
  else if(k==='L'||k==='H'||k==='V'){if(k!=='V')x=ox+next();if(k!=='H')y=oy+next();out.push(pdfNums(x,y)+' l')}
  else if(k==='Q'){const a=ox+next(),b=oy+next();curve(a,b,ox+next(),oy+next())}
  else if(k==='T')curve(2*x-qx,2*y-qy,ox+next(),oy+next());
  else if(k==='C'){const p=[0,1,2].flatMap(()=>[ox+next(),oy+next()]);out.push(pdfNums(...p)+' c');x=p[4];y=p[5]}
  else throw Error('Path command '+op+' is not supported.');
  if(k!=='Q'&&k!=='T'){qx=x;qy=y}
 }
 return out.join('\n');
}
function roundRect(x,y,w,h,r=0){
 const [a,b,c,d]=[x+w,y+h,Math.min(r,w/2),Math.min(r,h/2)],p=pdfNums;
 return c?'M'+p(x+c,y)+'L'+p(a-c,y)+'Q'+p(a,y,a,y+d)+'L'+p(a,b-d)+'Q'+p(a,b,a-c,b)+'L'+p(x+c,b)+'Q'+p(x,b,x,b-d)+'L'+p(x,y+d)+'Q'+p(x,y,x+c,y)+'Z':'M'+p(x,y)+'L'+p(a,y)+'L'+p(a,b)+'L'+p(x,b)+'Z';
}
function circlePath(x,y,r){const k=.5523*r,p=pdfNums;return 'M'+p(x+r,y)+'C'+p(x+r,y+k,x+k,y+r,x,y+r)+'C'+p(x-k,y+r,x-r,y+k,x-r,y)+'C'+p(x-r,y-k,x-k,y-r,x,y-r)+'C'+p(x+k,y-r,x+r,y-k,x+r,y)+'Z'}
function pdfColor(c){
 const hex={black:'#000000',white:'#ffffff'}[c]||c,h=hex.length===4?[...hex.slice(1)].map(x=>x+x):hex.slice(1).match(/../g);
 return pdfNums(...h.map(x=>parseInt(x,16)/255));
}
const DRAWING={fill:'#000000',stroke:'none','stroke-width':1,'stroke-dasharray':'none','stroke-linecap':'butt','stroke-linejoin':'miter','fill-opacity':1,'stroke-opacity':1,'fill-rule':'nonzero','font-size':4,'font-family':'','font-weight':'400','text-anchor':'start'};
// One page of drawing operators. Pictures and opacities are shared by all pages.
function pdfPage(svg,height,shared){
 const unit=72/25.4,out=[[unit,0,0,-unit,0,height*unit].map(x=>x.toFixed(6)).join(' ')+' cm'],tag=/<(\/?)([a-z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/gi,stack=[];
 let now=DRAWING,text=null,first=true;
 const fade=s=>{const k=pdfNum(s['fill-opacity'])+' '+pdfNum(s['stroke-opacity']);if(!shared.fades.has(k))shared.fades.set(k,'G'+shared.fades.size);return '/'+shared.fades.get(k)+' gs'};
 const pen=s=>pdfColor(s.stroke)+' RG '+pdfNum(s['stroke-width'])+' w '+({butt:0,round:1,square:2})[s['stroke-linecap']]+' J '+({miter:0,round:1,bevel:2})[s['stroke-linejoin']]+' j ['+(s['stroke-dasharray']==='none'?'':s['stroke-dasharray'].split(/[ ,]+/).map(pdfNum).join(' '))+'] 0 d';
 const matrix=m=>out.push(m.map(x=>(+x).toFixed(6)).join(' ')+' cm');
 const paint=(path,s)=>{
  const fill=s.fill!=='none',line=s.stroke!=='none'&&+s['stroke-width']>0;if(!fill&&!line)return;
  out.push(fade(s));if(fill)out.push(pdfColor(s.fill)+' rg');if(line)out.push(pen(s));
  out.push(path,(fill&&line?'B':fill?'f':'S')+(fill&&s['fill-rule']==='evenodd'?'*':''));
 };
 const move=t=>{for(const [,k,a] of (t||'').matchAll(/(\w+)\(([^)]*)\)/g)){
  const n=a.trim().split(/[ ,]+/).map(Number);
  if(k==='translate')matrix([1,0,0,1,n[0],n[1]||0]);
  if(k==='scale')matrix([n[0],0,0,n[1]??n[0],0,0]);
  if(k==='rotate'){const r=n[0]*Math.PI/180;matrix([Math.cos(r),Math.sin(r),-Math.sin(r),Math.cos(r),0,0])}
 }};
 for(const [,close,name,list,self,words] of svg.matchAll(tag)){
  if(words!=null){if(text)text.t+=unescapeText(words);continue}
  if(close){
   if(name==='text'){
    const s=text.s,size=+s['font-size'],face=/Georgia|Times/.test(s['font-family'])?'serif':+s['font-weight']>=600?'bold':'sans',w=textWidth(text.t,size,face),x=+(s.x||0)-(s['text-anchor']==='middle'?w/2:s['text-anchor']==='end'?w:0);
    const show=mode=>'BT /'+face+' '+pdfNum(size)+' Tf '+mode+' Tr '+pdfNums(1,0,0,-1,x,+(s.y||0))+' Tm '+pdfText(text.t)+' Tj ET';
    // A pale rim keeps labels readable on top of lines.
    if(s.stroke!=='none')out.push(fade(s),pen(s),show(1));
    if(s.fill!=='none')out.push(fade(s),pdfColor(s.fill)+' rg',show(0));
    text=null;
   }
   if(name==='g'||name==='svg'){out.push('Q');now=stack.pop()}
   continue;
  }
  const own={};for(const [,k,v] of list.matchAll(/([\w:-]+)="([^"]*)"/g))own[k]=v;
  const s={...now,...own};
  if(name==='g'||name==='svg'){
   stack.push(now);out.push('q');now={...now};for(const k of Object.keys(DRAWING))if(own[k]!=null)now[k]=own[k];
   if(name==='g')move(own.transform);
   else if(!first&&own.viewBox){
    const [a,b,c,d]=own.viewBox.split(/[ ,]+/).map(Number),x=+(own.x||0),y=+(own.y||0),w=+own.width,h=+own.height,z=Math.min(w/c,h/d);
    out.push(pdfNums(x,y,w,h)+' re W n');matrix([z,0,0,z,x+(w-c*z)/2-a*z,y+(h-d*z)/2-b*z]);
   }
   first=false;if(self){out.push('Q');now=stack.pop()}
  }else if(name==='text')text={s,t:''};
  else if(name==='path')paint(pdfPath(own.d||''),s);
  else if(name==='rect')paint(pdfPath(roundRect(+(own.x||0),+(own.y||0),+own.width,+own.height,+(own.rx||0))),s);
  else if(name==='circle')paint(pdfPath(circlePath(+(own.cx||0),+(own.cy||0),+own.r)),s);
  else if(name==='image'){
   if(!shared.images.has(own.href))shared.images.set(own.href,'I'+shared.images.size);
   out.push('q');matrix([+own.width,0,0,-own.height,+own.x,+own.y+ +own.height]);out.push('/'+shared.images.get(own.href)+' Do','Q');
  }
 }
 return out.join('\n');
}
const latinBytes=t=>Uint8Array.from(t,c=>c.charCodeAt(0));
function jpegSize(b){
 for(let i=2;i<b.length-8;){
  if(b[i]!==255||b[i+1]===255){i++;continue}
  const k=b[i+1];
  if(k>=192&&k<=207&&k!==196&&k!==200&&k!==204)return {height:b[i+5]<<8|b[i+6],width:b[i+7]<<8|b[i+8]};
  i+=k===1||k>=208&&k<=217?2:2+(b[i+2]<<8|b[i+3]);
 }
 throw Error('A picture in the guide could not be read.');
}
async function squeeze(bytes){
 if(typeof CompressionStream==='undefined')return null;
 try{return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())}catch{return null}
}
// pages: SVG text in millimetres. Returns the bytes of a finished PDF.
async function makePdf(pages,{w,h,title='Guide'}){
 const shared={images:new Map(),fades:new Map()},parts=[],offsets=[];let size=0;
 const put=x=>{const b=typeof x==='string'?latinBytes(x):x;parts.push(b);size+=b.length};
 const object=(id,body,stream)=>{offsets[id]=size;put(id+' 0 obj\n'+body+'\n');if(stream){put('stream\n');put(stream);put('\nendstream\n')}put('endobj\n')};
 const drawn=pages.map(p=>pdfPage(p,h,shared)),images=[...shared.images],fades=[...shared.fades];
 // 1 catalog, 2 page list, 3-5 fonts, 6 resources, 7 title, then pictures and pages.
 const firstImage=8,firstPage=firstImage+images.length,count=firstPage+2*pages.length;
 put('%PDF-1.5\n%\u00e2\u00e3\u00cf\u00d3\n');
 object(1,'<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>');
 object(2,'<</Type/Pages/Count '+pages.length+'/Kids['+pages.map((_,i)=>firstPage+2*i+' 0 R').join(' ')+']>>');
 ['Helvetica','Helvetica-Bold','Times-Roman'].forEach((n,i)=>object(3+i,'<</Type/Font/Subtype/Type1/BaseFont/'+n+'/Encoding/WinAnsiEncoding>>'));
 object(6,'<</Font<<'+FACES.map((n,i)=>'/'+n+' '+(3+i)+' 0 R').join('')+'>>/ExtGState<<'+fades.map(([k,n])=>{const [a,b]=k.split(' ');return '/'+n+'<</ca '+a+'/CA '+b+'>>'}).join('')+'>>/XObject<<'+images.map(([,n],i)=>'/'+n+' '+(firstImage+i)+' 0 R').join('')+'>>>>');
 object(7,'<</Title<FEFF'+Array.from({length:title.length},(_,i)=>title.charCodeAt(i).toString(16).padStart(4,'0')).join('')+'>/Producer(Selvedge Studio)>>');
 images.forEach(([url],i)=>{const b=latinBytes(atob(url.split(',')[1])),s=jpegSize(b);object(firstImage+i,'<</Type/XObject/Subtype/Image/Width '+s.width+'/Height '+s.height+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+b.length+'>>',b)});
 for(let i=0;i<pages.length;i++){
  const raw=latinBytes(drawn[i]),small=await squeeze(raw),data=small||raw;
  object(firstPage+2*i,'<</Type/Page/Parent 2 0 R/MediaBox['+pdfNums(0,0,w*72/25.4,h*72/25.4)+']/Resources 6 0 R/Contents '+(firstPage+2*i+1)+' 0 R>>');
  object(firstPage+2*i+1,'<</Length '+data.length+(small?'/Filter/FlateDecode':'')+'>>',data);
 }
 const xref=size;
 put('xref\n0 '+count+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size '+count+'/Root 1 0 R/Info 7 0 R>>\nstartxref\n'+xref+'\n%%EOF\n');
 const all=new Uint8Array(size);let at=0;for(const p of parts){all.set(p,at);at+=p.length}
 return all;
}
