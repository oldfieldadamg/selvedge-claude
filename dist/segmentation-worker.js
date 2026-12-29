importScripts('geometry.js?v=plan7','shell.js?v=plan7','organic.js?v=plan7');
onmessage=({data})=>{
 try{
  const m=meshData(data);
  const graph=regionGraph(m,analyzeParts(m));
  postMessage({graph,history:mergeTree(graph)});
 }catch(err){postMessage({error:err.message})}
};
