importScripts(...['geometry','viewport','organic','surface','simplify','flatten','cut-lessons','shapes','plan','reduce','pieces','details','sewing','sewn','remold','bulges','twins'].map(n=>n+'.js?v=plan7'));
onmessage=({data})=>{
 try{
  postMessage({plan:planModel(data.model,data.options,text=>postMessage({text}))});
 }catch(error){postMessage({error:error.message})}
};
