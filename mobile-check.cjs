const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('dist/index.html','utf8');
const ui = new Map();
for (const [,tag,id] of html.matchAll(/<([^>]*?\bid="([^"]+)"[^>]*)>/g)) {
 const value = tag.match(/value="?([\d.-]+)/)?.[1] || '';
 ui.set(id,{value, get valueAsNumber(){return Number(this.value)},setAttribute(){}});
}
const get = id=>ui.get(id);
get('limit').value='1';
get('turn').value='0';
let image;
const context={
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
 putImageData(frame){image=frame.data}
};
Object.assign(get('model'),{clientWidth:358,getContext:()=>context});
const frames=[];
const env=vm.createContext({window:{devicePixelRatio:3},document:{getElementById:get},requestAnimationFrame:fn=>frames.push(fn)});
for(const [,src] of html.matchAll(/<script src="([^"?]+)/g)){
 vm.runInContext(fs.readFileSync('dist/'+src,'utf8'),env);
}
assert(image,get('msg').textContent);
const original=image;
get('toggleFill').onclick();
frames.shift()();
assert.match(get('fillStatus').textContent,/50%/);
assert.notDeepEqual(image,original);
for(const value of ['65','80','95']){
 get('load').value=value;
 get('load').oninput();
}
assert.equal(frames.length,1);
frames.shift()();
assert.match(get('fillStatus').textContent,/95%/);
get('toggleFill').onclick();
frames.shift()();
assert.deepEqual(image,original);
get('axis').value='auto';
get('mirror').checked=true;
get('turn').value='auto';
get('arrows').checked=true;
get('model').setPointerCapture=()=>{};
get('model').onpointerdown({pointerId:1,clientX:10,clientY:30});
get('model').onpointermove({pointerId:1,clientX:55,clientY:45});
get('model').onpointerup({pointerId:1});
frames.shift()();
assert.match(get('panelLine').textContent,/linked to P2/);
get('paint').value='#fefefe';
get('applyPaint').onclick();
assert.equal(get('preview').innerHTML.split('#fefefe').length,3);
get('rotatePiece').onclick();
assert.match(get('usage').textContent,/2 locked/);
get('toggleFill').onclick();frames.shift()();
vm.runInContext("editEdge('0-4')",env);
assert.match(get('summary').textContent,/6 pieces/);
vm.runInContext("editEdge('0-4')",env);
assert.match(get('summary').textContent,/5 pieces/);
vm.runInContext("editEdge('1-4')",env);
assert.match(get('summary').textContent,/4 pieces/);
get('model').getBoundingClientRect=()=>({left:0,top:0,width:358,height:310});
get('model').dragged=false;
get('reset').onclick();
vm.runInContext("mode='seam';render()",env);
let hit=false;
for(let y=15;y<300&&!hit;y+=4){
 for(let x=15;x<345;x+=4){
  if(!image[(Math.floor(y*get('model').height/310)*get('model').width+Math.floor(x*get('model').width/358))*4+3])continue;
  get('model').onclick({clientX:x,clientY:y});
  if(get('feedback').textContent){hit=true;break}
 }
}
assert(hit);
