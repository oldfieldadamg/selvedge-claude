importScripts(...['geometry','viewport','organic','surface','simplify','flatten','cut-lessons','shapes','plan','pieces','details','sewing'].map(n=>n+'.js?v=plan4'));
onmessage=({data})=>{
 try{
  postMessage({plan:buildPlan(data.model,data.options,text=>postMessage({text}))});
 }catch(error){postMessage({error:error.message})}
};
