importScripts(...['geometry','viewport','organic','surface','flatten','plan','pieces','sewing'].map(n=>n+'.js?v=plan1'));
onmessage=({data})=>{
 try{
  postMessage({plan:buildPlan(data.model,data.options,text=>postMessage({text}))});
 }catch(error){postMessage({error:error.message})}
};
