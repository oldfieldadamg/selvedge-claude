importScripts('geometry.js?v=plan4','shell.js?v=plan4','organic.js?v=plan4');
onmessage=({data})=>{
 try{
  const m=meshData(data);
  const graph=regionGraph(m,analyzeParts(m));
  postMessage({graph,history:mergeTree(graph)});
 }catch(err){postMessage({error:err.message})}
};
