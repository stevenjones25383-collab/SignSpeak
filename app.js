import {poses,feature,match,bones,geometricPose,handDiagram} from './engine.js';
const $=id=>document.getElementById(id),video=$('video'),canvas=$('overlay'),ctx=canvas.getContext('2d');let recognizer,stream,raf,epoch=0,latest=null,examples=[],library=[],candidate='',since=0,locked='',lastVideo=-1,frames=0,clock=performance.now();try{library=JSON.parse(localStorage.getItem('signspeak-v3')||'[]')}catch{};
let trainedLanguage='', trainedResult=null, pending=false, lastRequest=0, session=crypto.randomUUID();
const isGitHubPages=location.hostname.endsWith('.github.io');
let browserISLPromise=null;
let islErrorCount=0;
const selector=document.createElement('select'); selector.setAttribute('aria-label','Recognition language'); selector.append(new Option('Basic gestures','')); $('voice').parentElement.after(selector);
if(isGitHubPages){
 selector.append(new Option('ISL • 61 trained signs (browser)','ISL'));
 selector.value='ISL';trainedLanguage='ISL';
 $('detail').textContent='ISL browser model selected • start camera to load trained AI';
}else{
 fetch('/api/models').then(r=>r.json()).then(langs=>{for(const lang of langs)selector.append(new Option(lang,lang)); if(!langs.length)$('detail').textContent='No trained language models installed; basic gestures only.'}).catch(()=>{});
}
selector.onchange=()=>{trainedLanguage=selector.value;trainedResult=null;candidate=locked='';session=crypto.randomUUID();browserISLPromise?.then(engine=>engine.reset()).catch(()=>{})};
const captureCanvas=document.createElement('canvas');captureCanvas.width=480;captureCanvas.height=360;
function requestPrediction(now){
 if(isGitHubPages && trainedLanguage==='ISL'){
  if(pending||now-lastRequest<100)return;
  if(!trainedResult)trainedResult={status:'Loading trained ISL model...',time:now};
  pending=true;lastRequest=now;
  const token=session;
  if(!browserISLPromise)browserISLPromise=import('./isl-browser.js?v=6').then(m=>m.createBrowserISL());
  // Show model initialization failures immediately, instead of only showing
  // a hand skeleton from the unrelated basic gesture tracker.
  browserISLPromise.then(engine=>engine.predict(video))
   .then(result=>{if(token===session){islErrorCount=0;trainedResult={...result,time:performance.now()};$('error').textContent='';}})
   .catch(e=>{if(token===session){islErrorCount++;trainedResult={error:e.message,status:'ISL browser AI error',time:performance.now()};$('error').textContent='ISL translation failed: '+e.message+' — Tracking works separately; the trained AI is not running.';console.error('ISL browser recognition:',e)}})
   .finally(()=>{pending=false});
  return;
 }
 if(!trainedLanguage||pending||now-lastRequest<110)return;
 pending=true;lastRequest=now;
 const token=session;
 const context=captureCanvas.getContext('2d');
 context.drawImage(video,0,0,480,360);
 const image=captureCanvas.toDataURL('image/jpeg',.6).split(',')[1];
 fetch('/api/predict',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({language:trainedLanguage,session:token,image})})
 .then(async response=>{const result=await response.json();if(!response.ok)throw new Error(result.error||'Server returned '+response.status);return result})
 .then(result=>{if(token===session)trainedResult={...result,time:performance.now()}})
 .catch(e=>{if(token===session)trainedResult={error:e.message,status:'Connection error',time:performance.now()}})
 .finally(()=>{pending=false});
}
function say(text){if(!text||!window.speechSynthesis)return;let u=new SpeechSynthesisUtterance(text);u.voice=speechSynthesis.getVoices().find(v=>v.name===$('voice').value)||null;speechSynthesis.speak(u)}function voices(){if(!window.speechSynthesis)return;$('voice').replaceChildren(...speechSynthesis.getVoices().map(v=>new Option(v.name,v.name)))}voices();if(window.speechSynthesis)speechSynthesis.onvoiceschanged=voices;
function tab(name){for(let s of document.querySelectorAll('main>section'))s.hidden=s.id!==name;for(let b of document.querySelectorAll('[data-tab]'))b.classList.toggle('active',b.dataset.tab===name)}document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));tab('live');
function svg(hands){let ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 320 240');for(let h of hands){for(let [a,b] of bones){let l=document.createElementNS(ns,'line');for(let [k,v] of Object.entries({x1:h[a].x*320,y1:h[a].y*240,x2:h[b].x*320,y2:h[b].y*240,stroke:'#69e4ce','stroke-width':4,'stroke-linecap':'round'}))l.setAttribute(k,v);s.append(l)}for(let p of h){let c=document.createElementNS(ns,'circle');c.setAttribute('cx',p.x*320);c.setAttribute('cy',p.y*240);c.setAttribute('r',4);c.setAttribute('fill','#f5c77a');s.append(c)}}return s}
function render(){let cards=$('cards');cards.replaceChildren();for(let [key,[name,emoji,desc]] of Object.entries(poses)){let a=document.createElement('article'),v=document.createElement('div'),h=document.createElement('h3'),p=document.createElement('p');a.className='gesture';v.className='symbol';v.innerHTML=handDiagram(key);h.textContent=name;p.textContent=desc;a.append(v,h,p);cards.append(a)}$('saved').replaceChildren();for(let item of library){let a=document.createElement('article'),h=document.createElement('h3');h.textContent=item.name;a.append(svg(item.hands),h);cards.append(a);let b=document.createElement('button');b.textContent='Delete '+item.name;b.onclick=()=>{library=library.filter(x=>x!==item);persist();render()};$('saved').append(b)}}function persist(){try{localStorage.setItem('signspeak-v3',JSON.stringify(library))}catch(e){$('trainMessage').textContent='Storage unavailable: '+e.message}}render();
function stop(){session=crypto.randomUUID();trainedResult=null;epoch++;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;latest=null;candidate=locked='';ctx.clearRect(0,0,canvas.width,canvas.height);$('placeholder').hidden=false;$('status').textContent='Camera off';$('prediction').textContent='Waiting for a sign';$('captureStatus').textContent='No hand detected';$('preview').replaceChildren();$('start').disabled=false}
// Camera selection and diagnostics; leave recognition and layout unchanged.
const cameraChoice=document.createElement('select');
cameraChoice.setAttribute('aria-label','Camera device');
cameraChoice.title='Choose a webcam';
const cameraLabel=document.createElement('label');
cameraLabel.textContent='Camera ';
cameraLabel.append(cameraChoice);
$('start').parentElement.append(cameraLabel);
let cameras=[];
async function refreshCameras(){
  try{
    const devices=await navigator.mediaDevices.enumerateDevices();
    const selected=cameraChoice.value;
    cameras=devices.filter(d=>d.kind==='videoinput');
    cameraChoice.replaceChildren(new Option('Default camera',''));
    for(let i=0;i<cameras.length;i++){
      const device=cameras[i];
      cameraChoice.add(new Option(device.label||'Camera '+(i+1),device.deviceId));
    }
    if([...cameraChoice.options].some(o=>o.value===selected))cameraChoice.value=selected;
  }catch(e){console.warn('Camera enumeration error',e)}
  return cameras.length;
}
if(navigator.mediaDevices?.enumerateDevices){
  refreshCameras();
  navigator.mediaDevices.addEventListener?.('devicechange',()=>{refreshCameras()});
}
async function openWebcam(){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera API unavailable. Use HTTPS in Chrome or Edge.');
  await refreshCameras();
  const chosen=cameraChoice.value;
  const requests=chosen?[
    {video:{deviceId:{exact:chosen}},audio:false},
    {video:true,audio:false}
  ]:[
    {video:{width:{ideal:640},height:{ideal:480}},audio:false},
    {video:true,audio:false}
  ];
  let error;
  for(const constraints of requests){
    try {return await navigator.mediaDevices.getUserMedia(constraints)}
    catch(e){
      error=e;
      if(e.name==='NotAllowedError'||e.name==='SecurityError')break;
    }
  }
  if(error?.name==='NotFoundError'||error?.name==='DevicesNotFoundError') {
    throw new Error('No webcam was found. Connect or enable the camera in Windows, close other camera apps, then choose a camera above and retry. Windows: Settings → Privacy & security → Camera.');
  }
  if(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError') {
    throw new Error('Camera permission denied. Enable the camera for this site in the browser address bar and in Windows camera privacy settings.');
  }
  if(error?.name==='NotReadableError'||error?.name==='TrackStartError') {
    throw new Error('Camera is detected but cannot start. Close Zoom, Teams and other camera apps, then retry.');
  }
  throw error||new Error('Unable to open the webcam.');
}
async function start(){
  if(stream)return;
  const token=++epoch;
  $('start').disabled=true;
  $('error').textContent='';
  $('status').textContent='Connecting camera…';
  try{
    // Request the webcam before downloading AI files, so device failures are reported correctly.
    const s=await openWebcam();
    if(token!==epoch){s.getTracks().forEach(t=>t.stop());return}
    stream=s;
    video.srcObject=s;
    await video.play();
    if(token!==epoch)return;
    $('placeholder').hidden=true;
    $('status').textContent='Loading gesture AI…';
    if(!recognizer){
      let vision;
      try{vision=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs')}
      catch{vision=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm')}
      let {FilesetResolver,GestureRecognizer,HandLandmarker}=vision;
      let files=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      try{
        recognizer=await GestureRecognizer.createFromOptions(files,{
          baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task'},
          runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minTrackingConfidence:.5
        });
      }catch{
        let tracker=await HandLandmarker.createFromOptions(files,{
          baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},
          runningMode:'VIDEO',numHands:2
        });
        recognizer={recognizeForVideo:(v,t)=>tracker.detectForVideo(v,t)};
      }
    }
    if(token!==epoch)return;
    if(isGitHubPages&&trainedLanguage==='ISL'){
      $('detail').textContent='Loading trained ISL model (separate from basic hand tracking)...';
      if(!browserISLPromise)browserISLPromise=import('./isl-browser.js?v=6').then(m=>m.createBrowserISL());
      browserISLPromise.then(()=>{$('detail').textContent='Trained ISL model loaded. Collecting 24 frames...' })
       .catch(e=>{$('error').textContent='ISL translation initialization failed: '+e.message;
         $('detail').textContent='ISL AI error: '+e.message});
    }
    $('status').textContent=isGitHubPages&&trainedLanguage==='ISL'?'Live • ISL browser AI':'Live • local AI';
    lastVideo=-1;
    loop();
  }catch(e){
    if(token===epoch){
      stop();
      const reason=e.message||String(e);
      $('error').textContent='Startup failed: '+reason+( /load|fetch|network|model|wasm/i.test(reason)?' Check internet connection for AI model download.':'');
    }
  }
}
function loop(){if(!stream)return;try{if(video.readyState>=2&&video.currentTime!==lastVideo){lastVideo=video.currentTime;let now=performance.now(),r=recognizer.recognizeForVideo(video,now),hands=r.landmarks||[];canvas.width=video.videoWidth;canvas.height=video.videoHeight;ctx.strokeStyle='#69e4ce';ctx.lineWidth=3;for(let h of hands){for(let [a,b] of bones){ctx.beginPath();ctx.moveTo(h[a].x*canvas.width,h[a].y*canvas.height);ctx.lineTo(h[b].x*canvas.width,h[b].y*canvas.height);ctx.stroke()}}latest=hands.length?{hands,f:feature(hands,r.handedness)}:null;requestPrediction(now);let name=latest?match(latest.f,library):null;let g=r.gestures?.[0]?.[0];if(!name&&hands.length===1){let key=g?.score>=.50&&poses[g.categoryName]?g.categoryName:geometricPose(hands[0]);if(key&&poses[key])name=poses[key][0];}if(trainedLanguage)name=trainedResult&&now-trainedResult.time<1500?trainedResult.name:null;name=name||'';if(name!==candidate){candidate=name;since=now}if(now-since>=120){if(!name)locked='';else if(name!==locked){locked=name;if(!$('live').hidden){$('output').value+=($('output').value?' ':'')+name;if($('auto').checked)say(name)}}}$('prediction').textContent=name||(trainedLanguage&&trainedResult?.error?'ISL AI error':trainedLanguage&&trainedResult?.candidate?'Possible sign: '+trainedResult.candidate:trainedLanguage?'ISL model starting...':hands.length?'Unrecognized pose':'Waiting for a sign');$('detail').textContent=trainedLanguage?((trainedResult?.status||'Connecting to trained ISL model')+(trainedResult?.frames!=null?' • '+trainedResult.frames+'/24 frames':'')+(trainedResult?.candidate?' • Candidate: '+trainedResult.candidate+' ('+Math.round((trainedResult.confidence||0)*100)+'% confidence)':'')+(trainedResult?.stableCount!=null?' • Stability '+trainedResult.stableCount+'/3':'')+(trainedResult?.error?' • Error: '+trainedResult.error:'')):hands.length+' hand(s) detected • '+(g?.categoryName||'No model label')+' '+(g?Math.round(g.score*100)+'%':'');$('captureStatus').textContent=hands.length+' hand(s) tracked'+(isGitHubPages&&trainedLanguage==='ISL'?' • ISL model: '+(trainedResult?.status||'Loading'):'');if(!$('train').hidden)$('preview').replaceChildren(svg(hands));frames++;if(now-clock>=1000){$('fps').textContent=frames+' frames/s';frames=0;clock=now}}raf=requestAnimationFrame(loop)}catch(e){stop();$('error').textContent='Recognition error: '+e.message}}
$('start').onclick=start;$('stop').onclick=stop;$('speak').onclick=()=>say($('output').value);$('clear').onclick=()=>{$('output').value='';window.speechSynthesis?.cancel()};$('capture').onclick=()=>{if(!latest){$('trainMessage').textContent='Show a hand first.';return}if(examples.length&&examples[0].f.length!==latest.f.length){$('trainMessage').textContent='Keep the same number of hands.';return}examples.push(structuredClone(latest));$('samples').textContent=examples.length+' examples';$('trainMessage').textContent='Captured. Change angle slightly.'};$('reset').onclick=()=>{examples=[];$('samples').textContent='0 examples'};$('save').onclick=()=>{let name=$('word').value.trim();if(!name||examples.length<8){$('trainMessage').textContent='Enter a name and capture at least 8 examples.';return}library=library.filter(x=>x.name.toLowerCase()!==name.toLowerCase());library.push({name,examples:examples.map(x=>x.f),hands:examples[0].hands});persist();render();$('reset').click();$('trainMessage').textContent='Saved. Try the sign in Translator.'};window.addEventListener('pagehide',stop);
