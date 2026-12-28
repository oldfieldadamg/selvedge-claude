importScripts('geometry.js?v=plan1','shell.js?v=plan1','organic.js?v=plan1');
onmessage=({data})=>{
 try{
  const m=meshData(data);
  const graph=regionGraph(m,analyzeParts(m));
  postMessage({graph,history:mergeTree(graph)});
 }catch(err){postMessage({error:err.message})}
};
