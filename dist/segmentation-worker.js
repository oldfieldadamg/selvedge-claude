importScripts('geometry.js?v=plan2','shell.js?v=plan2','organic.js?v=plan2');
onmessage=({data})=>{
 try{
  const m=meshData(data);
  const graph=regionGraph(m,analyzeParts(m));
  postMessage({graph,history:mergeTree(graph)});
 }catch(err){postMessage({error:err.message})}
};
