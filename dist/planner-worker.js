importScripts(...['geometry','viewport','surface','simplify','flatten','cut-lessons','shapes','plan','reduce','pieces','details','sewing','sewn','remold','bulges','wishes','cloth','twins'].map(n=>n+'.js?v=plan8'));
// Keeps the model and its cleaned shapes, so later attempts start at once.
let model=null;const memos=new Map();
onmessage=({data})=>{
 if(data.model){model=data.model;return}
 const {number,up,options,soften}=data,k=up+'/'+options.mirror;if(!memos.has(k))memos.set(k,{});
 let result;try{result=tryPlan({...model,up},options,soften,text=>postMessage({number,text}),memos.get(k))}catch(error){result={soften,failed:error.message}}
 postMessage({number,result});
};
