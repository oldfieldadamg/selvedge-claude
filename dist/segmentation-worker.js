importScripts('geometry.js?v=plan6','shell.js?v=plan6','organic.js?v=plan6');
onmessage=({data})=>{
 try{
  const m=meshData(data);
  const graph=regionGraph(m,analyzeParts(m));
  postMessage({graph,history:mergeTree(graph)});
 }catch(err){postMessage({error:err.message})}
};
