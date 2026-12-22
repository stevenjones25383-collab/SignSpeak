export const poses={Closed_Fist:['Fist','✊','Close all fingers into a fist.'],Open_Palm:['Open palm','✋','Extend all five fingers, palm toward camera.'],Pointing_Up:['Point up','☝️','Extend index finger upward; fold the others.'],Thumb_Down:['Thumb down','👎','Close fingers and point thumb down.'],Thumb_Up:['Thumb up','👍','Close fingers and point thumb up.'],Victory:['Victory','✌️','Extend index and middle fingers in a V.'],ILoveYou:['I love you','🤟','Extend thumb, index and little finger.']};
export function feature(hands, handedness=[]){return hands.map((h,i)=>({side:handedness[i]?.[0]?.categoryName||'',h})).sort((a,b)=>a.side.localeCompare(b.side)||a.h[0].x-b.h[0].x).flatMap(({h},i,all)=>{let w=h[0],s=Math.max(...h.map(p=>Math.hypot(p.x-w.x,p.y-w.y,p.z-w.z)),.001);let out=h.flatMap(p=>[(p.x-w.x)/s,(p.y-w.y)/s,(p.z-w.z)/s]);if(all.length===2){let q=all[1-i].h[0];out.push((q.x-w.x)/s,(q.y-w.y)/s)}return out})}
export function distance(a,b){return a.length===b.length&&a.length?Math.sqrt(a.reduce((s,x,i)=>s+(x-b[i])**2,0)/a.length):Infinity}
export function match(f,library){let scores=library.map(s=>({name:s.name,d:Math.min(...s.examples.map(e=>distance(f,e)))})).sort((a,b)=>a.d-b.d);let a=scores[0],b=scores[1];return a&&a.d<.13&&(!b||b.d-a.d>.025)?a.name:null}
export const bones=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];

// Geometry fallback: joint straightness plus distance from wrist.
export function geometricPose(h){
 if(!h||h.length!==21)return null;
 const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
 const straight=(a,b,c)=>{let u=[a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0)],v=[c.x-b.x,c.y-b.y,(c.z||0)-(b.z||0)];return u.reduce((s,x,i)=>s+x*v[i],0)/(Math.hypot(...u)*Math.hypot(...v)||1)<-.72};
 const f=[5,9,13,17].map(i=>straight(h[i],h[i+1],h[i+3])&&d(h[0],h[i+3])>d(h[0],h[i+1])*1.13);
 const thumb=straight(h[2],h[3],h[4])&&d(h[4],h[5])>d(h[5],h[17])*.65;
 const bits=f.map(Number).join('');
 if(bits==='1111'&&thumb)return 'Open_Palm';
 if(bits==='1001'&&thumb)return 'ILoveYou';
 if(bits==='1100')return 'Victory';
 if(bits==='1000'&&!thumb)return 'Pointing_Up';
 if(bits==='0000'){if(!thumb)return 'Closed_Fist';let dy=h[4].y-h[2].y,dx=h[4].x-h[2].x;if(Math.abs(dy)>Math.abs(dx)*1.1)return dy<0?'Thumb_Up':'Thumb_Down';}
 return null;
}
// Local vector hand diagrams, independent of emoji fonts or internet.
export function handDiagram(key){
 const patterns={Closed_Fist:[0,0,0,0,0],Open_Palm:[1,1,1,1,1],Pointing_Up:[0,1,0,0,0],Thumb_Down:[1,0,0,0,0],Thumb_Up:[1,0,0,0,0],Victory:[0,1,1,0,0],ILoveYou:[1,1,0,0,1]};
 const p=patterns[key]; if(!p)return '';
 let fingers=''; const xs=[65,87,109,131],tops=[32,18,29,49];
 for(let i=0;i<4;i++){let x=xs[i];fingers+=p[i+1]?`<path d="M${x} 115 L${x} ${tops[i]+10} Q${x} ${tops[i]} ${x+9} ${tops[i]} Q${x+18} ${tops[i]} ${x+18} ${tops[i]+10} L${x+18} 115"/>`:`<rect x="${x}" y="91" width="19" height="38" rx="9"/>`;}
 let thumb=p[0]?(key==='Thumb_Up'||key==='Thumb_Down'?'<path d="M64 146 L42 115 L42 65 Q42 52 53 52 Q64 52 64 65 L77 116"/>':'<path d="M67 155 L30 113 Q22 102 32 94 Q40 88 49 99 L78 126"/>'):'<path d="M65 151 Q39 139 48 120 L83 103 Q96 99 100 110 Q104 121 89 129 L76 139"/>';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 210" role="img" aria-label="${key.replaceAll('_',' ')} hand diagram"><g transform="${key==='Thumb_Down'?'rotate(180 100 105)':''}" fill="#e9b58a" stroke="#784d3b" stroke-width="2.5" stroke-linejoin="round"><path d="M65 105 Q62 93 76 93 L138 93 Q151 93 151 110 L151 146 Q151 164 133 178 L133 198 L83 198 L83 178 Q65 166 65 145 Z"/>${fingers}${thumb}</g></svg>`;
}