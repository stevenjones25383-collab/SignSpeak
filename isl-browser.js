// Browser-only inference for the user's exported ISL RandomForest.
// Expects isl-model.b64, generated from ISL.joblib by export_isl_browser.py.
// No webcam frames or landmarks leave the device.
const HOLISTIC_SOURCES=[
 'https://cdn.jsdelivr.net/npm/@mediapipe/holistic@0.5.1675471629',
 'https://unpkg.com/@mediapipe/holistic@0.5.1675471629'
];
const FACE_INDICES=[13,14,61,291,70,300,159,386];
function insertScript(src){
 return new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src=src;el.crossOrigin='anonymous';
  el.onload=()=>resolve();el.onerror=()=>{el.remove();reject(new Error('Could not fetch '+src));};
  document.head.append(el);
 });
}
async function makeHolistic(){
 let previousError;
 for(const base of HOLISTIC_SOURCES){
  try{
   if(!window.Holistic)await insertScript(base+'/holistic.js');
   if(typeof window.Holistic!=='function')throw new Error('Holistic script did not register');
   const holistic=new window.Holistic({locateFile:file=>base+'/'+file});
   holistic.setOptions({modelComplexity:0,smoothLandmarks:true,
     enableSegmentation:false,refineFaceLandmarks:false,
     minDetectionConfidence:0.5,minTrackingConfidence:0.5});
   if(typeof holistic.initialize==='function')await holistic.initialize();
   return holistic;
  }catch(e){previousError=e;console.error('ISL Holistic initialization:',base,e);}
 }
 throw new Error('ISL body/hand model could not initialize: '+(previousError?.message||'unknown error'));
}
async function loadForest(){
 const response=await fetch('./isl-model.b64?v=1');
 if(!response.ok)throw new Error('Missing isl-model.b64 in GitHub repository ('+response.status+')');
 const b64=(await response.text()).trim();
 const raw=atob(b64);
 const bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 if(!('DecompressionStream' in window))throw new Error('This browser needs gzip DecompressionStream support');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const forest=JSON.parse(await new Response(stream).text());
 if(forest.format!=='signspeak-randomforest-v1'||forest.n_features!==5976||forest.classes?.length!==61)
  throw new Error('Invalid ISL browser model');
 return forest;
}
function vector(result){
 const parts=[
  [result.poseLandmarks,33,null],
  [result.leftHandLandmarks,21,null],
  [result.rightHandLandmarks,21,null],
  [result.faceLandmarks,8,FACE_INDICES]
 ];
 const extract=(points,n,indices)=>{
  const result=new Float32Array(n*3);
  if(!points)return result;
  for(let i=0;i<n;i++){
   const p=points[indices?indices[i]:i];
   if(p){result[i*3]=p.x||0;result[i*3+1]=p.y||0;result[i*3+2]=p.z||0;}
  }
  return result;
 };
 const pose=extract(result.poseLandmarks,33,null);
 const origin=[(pose[33]+pose[36])/2,(pose[34]+pose[37])/2,(pose[35]+pose[38])/2];
 const scale=Math.max(Math.hypot(pose[33]-pose[36],pose[34]-pose[37]),0.1);
 const out=new Float32Array(249);let offset=0;
 for(const [points,n,indices] of parts){
  const data=extract(points,n,indices);
  let any=false;
  for(let i=0;i<data.length;i++){if(data[i]!==0){any=true;break;}}
  for(let i=0;i<data.length;i++)
   out[offset+i]=any?(data[i]-origin[i%3])/scale:data[i];
  offset+=data.length;
 }
 return out;
}
function classify(model,features){
 const scores=new Float64Array(model.classes.length);
 for(const [nodes,leafValues] of model.trees){
  let n=0,steps=0;
  while(nodes[n][0]!==-1){
   const [feature,threshold,right]=nodes[n];
   n=features[feature]<=threshold?n+1:right;
   if(++steps>80)throw new Error('Corrupt forest tree');
  }
  const leaf=leafValues[nodes[n][1]];
  for(let i=0;i<leaf[0];i++)scores[leaf[1+2*i]]+=leaf[2+2*i];
 }
 const count=model.trees.length;let best=0,second=0,index=-1;
 for(let i=0;i<scores.length;i++){
  const score=scores[i]/count;
  if(score>best){second=best;best=score;index=i;}
  else if(score>second)second=score;
 }
 return {candidate:model.classes[index],confidence:best,margin:best-second};
}
export async function createBrowserISL(){
 const model=await loadForest();
 const holistic=await makeHolistic();
 let result=null;
 holistic.onResults(r=>{result=r;});
 const canvas=document.createElement('canvas');canvas.width=480;canvas.height=360;
 const ctx=canvas.getContext('2d');
 const buffer=[];let misses=0;let lastCandidate='',stableCount=0;
 return {
  async predict(video){
   if(!video.videoWidth||!video.videoHeight)return {status:'Waiting for camera',name:null};
   ctx.drawImage(video,0,0,480,360);
   result=null;
   await holistic.send({image:canvas});
   if(!result)throw new Error('MediaPipe Holistic returned no result');
   const hands=[result.leftHandLandmarks,result.rightHandLandmarks].filter(Boolean);
   const detected=hands.length>0;
   if(!detected){
    if(++misses>=12){buffer.length=0;stableCount=0;lastCandidate='';}
    return {name:null,status:'No hands detected by ISL AI',frames:buffer.length,hand_detected:false,hands};
   }
   misses=0;
   buffer.push(vector(result));
   if(buffer.length>24)buffer.shift();
   if(buffer.length<24)
    return {name:null,status:'Collecting ISL movement',frames:buffer.length,hand_detected:true,hands};
   const features=new Float32Array(5976);
   for(let i=0;i<24;i++)features.set(buffer[i],i*249);
   const score=classify(model,features);
   // Only emit text after the same label repeats across multiple
   // independent model evaluations; prevent random gesture labels.
   const eligible=score.confidence>=0.20&&score.margin>=0.03;
   stableCount=eligible?(score.candidate===lastCandidate?stableCount+1:1):0;
   lastCandidate=score.candidate;
   const accepted=eligible&&stableCount>=4;
   return {name:accepted?score.candidate:null,
    status:accepted?'ISL translated':eligible?'Confirming ISL sign':'Uncertain ISL prediction',
    ...score,stableCount,accepted,frames:24,hand_detected:true,hands};
  },
  reset(){buffer.length=0;misses=0;lastCandidate='';stableCount=0;},
  close(){holistic.close();}
 };
}
