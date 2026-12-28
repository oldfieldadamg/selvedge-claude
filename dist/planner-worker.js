importScripts(...['geometry','viewport','organic','surface','flatten','cut-lessons','shapes','plan','pieces','sewing'].map(n=>n+'.js?v=plan2'));
onmessage=({data})=>{
 try{
  postMessage({plan:buildPlan(data.model,data.options,text=>postMessage({text}))});
 }catch(error){postMessage({error:error.message})}
};
