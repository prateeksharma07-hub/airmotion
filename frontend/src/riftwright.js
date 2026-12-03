import { createHandTracker } from './utils/handTracker.js';
const get = id => document.getElementById(id);
const arena = get('arena'), ctx = arena.getContext('2d'), video = get('video');
const W = 960, H = 460, dt = 1/120, TAU = 2*Math.PI;
const source = {x:65,y:230}, relay = {x:839,y:108,r:26}, core = {x:839,y:344,r:41};
const bulkhead = {x:650,y:172,w:47,h:107};
const mirror = {x:440,y:230,a:0}, well = {x:390,y:365};
let pulse, time, stage, shots, paused, message, accumulator, preview, previewAt = 0;
let drag = null, tracker, stream, cameraMode = false, cameraBusy = false;
let lastVideoTime = -1, lastHandsAt = -Infinity, openSince = null, openArmed = true;
const hands = Object.fromEntries(['Left','Right'].map(side => [side,{seen:false,pinch:false,grab:null}]));
const clamp = (v,min,max) => Math.max(min,Math.min(v,max));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const angleDelta = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));
function place(tool,x,y){
  tool.x = clamp(x,130,768);
  tool.y = clamp(y,47,414);
}
function restart(){
  stage=0; shots=0; time=0; accumulator=0; pulse=null; paused=false;
  Object.assign(mirror,{x:440,y:230,a:0});
  Object.assign(well,{x:390,y:365});
  message='Aim above the bulkhead to power the shield relay.';
  previewAt=0;
  update();
}
function opening(t){return Math.PI + .95*Math.sin(t*1.65);}
function newPulse(){return {...source,vx:435,vy:0,age:0,reflected:false,trail:[]};}
function step(p,t){
  p.age += dt;
  const dx=well.x-p.x, dy=well.y-p.y, d=Math.hypot(dx,dy);
  if(d<135){
    const a=1250*(1-d/135);
    p.vx+=dx/Math.max(d,12)*a*dt;
    p.vy+=dy/Math.max(d,12)*a*dt;
  }
  const oldX=p.x,oldY=p.y;
  p.x+=p.vx*dt; p.y+=p.vy*dt;
  if(!p.reflected){
    const nx=-Math.sin(mirror.a),ny=Math.cos(mirror.a);
    const before=(oldX-mirror.x)*nx+(oldY-mirror.y)*ny;
    const after=(p.x-mirror.x)*nx+(p.y-mirror.y)*ny;
    // A pill-shaped reflector also catches a pulse skimming along its edge.
    const along=(p.x-mirror.x)*ny-(p.y-mirror.y)*nx;
    const swept=before*after<=0;
    const hitAlong=swept&&before!==after
      ? ((oldX-mirror.x)*ny-(oldY-mirror.y)*nx)*(after/(after-before))+along*(before/(before-after))
      : along;
    if(Math.abs(hitAlong)<=48&&(swept||Math.abs(after)<5)){
      const normalSpeed=p.vx*nx+p.vy*ny;
      p.vx-=2*normalSpeed*nx; p.vy-=2*normalSpeed*ny; p.reflected=true;
    }
  }
  if(p.x>=bulkhead.x&&p.x<=bulkhead.x+bulkhead.w&&p.y>=bulkhead.y&&p.y<=bulkhead.y+bulkhead.h) return 'bulkhead';
  const debris=debrisAt(t);
  if(distance(p,debris)<16) return 'debris';
  if(stage===0 && distance(p,relay)<relay.r) return 'hit';
  if(stage===1 && distance(p,core)<core.r){
    const entry=Math.atan2(p.y-core.y,p.x-core.x);
    return Math.abs(angleDelta(entry,opening(t)))<.35?'hit':'shield';
  }
  if(p.x<18||p.x>W-18||p.y<18||p.y>H-18||p.age>5) return 'miss';
  return '';
}
function debrisAt(t){return {x:746+16*Math.cos(t*1.8),y:226+91*Math.sin(t*1.8)};}
function predict(){
  const p=newPulse(), points=[{...source}];
  for(let i=1;i<=600;i++){
    const result=step(p,time+i*dt);
    if(i%4===0||result) points.push({x:p.x,y:p.y});
    if(result) return {points,result};
  }
  return {points,result:'miss'};
}
function update(){
  get('goal1').textContent=stage>0?'Shield relay online.':'Power the shield relay.';
  get('goal2').textContent=stage===2?'Coolant restored.':'Hit the coolant port through its rotating opening.';
  get('status').textContent=message;
  get('shots').textContent='Pulses launched: '+shots;
  get('pause').textContent=paused?'Resume':'Pause';
  get('fire').disabled=Boolean(pulse||paused||stage===2);
}
function launch(){
  if(pulse||paused||stage===2) return;
  shots++; pulse=newPulse(); message='Pulse in flight.'; update();
}
function simulate(){
  time+=dt;
  if(!pulse) return;
  if(pulse.trail.length>=22) pulse.trail.shift();
  pulse.trail.push({x:pulse.x,y:pulse.y});
  const result=step(pulse,time);
  if(!result) return;
  pulse=null;
  if(result==='hit') stage++;
  message=({bulkhead:'The bulkhead absorbed the pulse.',debris:'Moving debris intercepted the pulse.',shield:'The shield was closed at impact. Wait for the green path.',miss:'Pulse missed. Adjust the tools.',hit:stage===1?'Shield relay online. Aim down at the rotating coolant port.':'Reactor stabilized in '+shots+(shots===1?' pulse.':' pulses.')})[result];
  update();
}
function circle(x,y,r,stroke,fill){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
function line(points,color,width=1,dash=[]){
  if(!points.length)return;
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);ctx.lineWidth=1;
}
function label(text,x,y,color='#b3c7d8'){
  ctx.font='bold 13px ui-monospace,monospace';ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(text,x,y);
}
function draw(){
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#101823');g.addColorStop(1,'#152b35');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let x=24;x<W;x+=32)line([{x,y:22},{x,y:H-22}],'#263c48');
  for(let y=22;y<H;y+=32)line([{x:22,y},{x:W-22,y}],'#263c48');
  ctx.strokeStyle='#547486';ctx.strokeRect(20,20,W-40,H-40);
  ctx.fillStyle='#090e17';ctx.fillRect(bulkhead.x+9,bulkhead.y+10,bulkhead.w,bulkhead.h);
  ctx.fillStyle='#334851';ctx.fillRect(bulkhead.x,bulkhead.y,bulkhead.w,bulkhead.h);
  for(let y=bulkhead.y+10;y<bulkhead.y+bulkhead.h;y+=11)line([{x:bulkhead.x+4,y},{x:bulkhead.x+bulkhead.w-4,y:y-7}],'#58717b',2);
  if(preview&&stage<2&&!pulse)line(preview.points,preview.result==='hit'?'#85ffad':'#9dbdca',2,[4,6]);
  circle(source.x,source.y,20,'#73f3de','#23485b');circle(source.x,source.y,9,null,'#73f3de');
  label('EMITTER',source.x,source.y+42);
  circle(relay.x,relay.y,relay.r,stage?'#85ffad':'#73f3de',stage?'#257957':'#193441');
  label(stage?'RELAY ONLINE':'SHIELD RELAY',relay.x,relay.y-39);
  circle(core.x,core.y,core.r,'#547486','#10202a');
  circle(core.x,core.y,19,null,stage===2?'#85ffad':'#1a5d6c');
  ctx.beginPath();ctx.arc(core.x,core.y,core.r,opening(time)+.35,opening(time)+TAU-.35);
  ctx.strokeStyle=stage===1?'#ffbd70':'#536274';ctx.lineWidth=7;ctx.stroke();ctx.lineWidth=1;
  label('COOLANT PORT',core.x,core.y+65);
  const debris=debrisAt(time);circle(debris.x,debris.y,13,'#ff8e6f','#5e3a36');
  circle(well.x,well.y,135,'#396360');circle(well.x,well.y,24,'#73f3de','#163f41');
  circle(well.x,well.y,9,'#73f3de');label('GRAVITY WELL',well.x,well.y+41,'#73f3de');
  const tx=Math.cos(mirror.a)*48,ty=Math.sin(mirror.a)*48;
  line([{x:mirror.x-tx,y:mirror.y-ty+5},{x:mirror.x+tx,y:mirror.y+ty+5}],'#503931',14);
  line([{x:mirror.x-tx,y:mirror.y-ty},{x:mirror.x+tx,y:mirror.y+ty}],'#ffbd70',8);
  circle(mirror.x,mirror.y,7,'#ffbd70','#402d24');label('REFLECTOR',mirror.x,mirror.y+59,'#ffbd70');
  if(pulse){line(pulse.trail,'#8ef5da',3);circle(pulse.x,pulse.y,6,null,'#e0fff5');}
  if(cameraMode) for(const [side,h] of Object.entries(hands)) if(h.seen){
    const color=side==='Left'?'#73f3de':'#ffbd70';
    circle(h.x,h.y,13,color,h.pinch?color:null);label(side,h.x,h.y-19,color);
  }
}
function frame(now){
  const elapsed=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
  if(cameraMode) track(now);
  if(!paused&&stage<2){
    accumulator+=elapsed;
    while(accumulator>=dt){simulate();accumulator-=dt;}
  }
  if(now>=previewAt){preview=stage<2&&!pulse?predict():null;previewAt=now+55;}
  draw();
  requestAnimationFrame(frame);
}
function tilt(delta){mirror.a+=delta;previewAt=0;}
function togglePause(){paused=!paused;update();}
const position=e=>{const r=arena.getBoundingClientRect();return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};};
arena.addEventListener('pointerdown',e=>{
  if(cameraMode||drag)return;
  const p=position(e);
  const tool=[well,mirror].filter(t=>distance(t,p)<52).sort((a,b)=>distance(a,p)-distance(b,p))[0];
  if(!tool)return;
  drag={id:e.pointerId,tool,dx:tool.x-p.x,dy:tool.y-p.y};
  arena.setPointerCapture(e.pointerId);
});
arena.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const p=position(e);place(drag.tool,p.x+drag.dx,p.y+drag.dy);previewAt=0;
});
for(const event of ['pointerup','pointercancel','lostpointercapture']) arena.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
get('fire').onclick=launch;get('pause').onclick=togglePause;get('reset').onclick=restart;
get('aimUp').onclick=()=>tilt(-Math.PI/180);get('aimDown').onclick=()=>tilt(Math.PI/180);
addEventListener('keydown',e=>{
  if(e.target.closest?.('button') && e.code==='Space')return;
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)launch();}
  if(e.code==='KeyQ')tilt(-Math.PI/180);
  if(e.code==='KeyE')tilt(Math.PI/180);
});
async function toggleCamera(){
  if(cameraMode){stopCamera('Mouse mode active.');return;}
  if(cameraBusy)return;
  cameraBusy=true;get('camera').disabled=true;
  get('camStatus').textContent='Requesting camera access and loading hand tracking…';
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Open the game on localhost or HTTPS for webcam access.');
    stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}},audio:false});
    video.srcObject=stream;
    await video.play();
    tracker ??= await createHandTracker(2);
    stream.getVideoTracks()[0].addEventListener('ended',()=>stopCamera('Camera disconnected. Mouse mode active.'));
    drag=null;cameraMode=true;video.hidden=false;lastVideoTime=-1;
    get('camera').textContent='Disable webcam';
    get('camStatus').textContent='Show both hands to the camera.';
  }catch(err){
    stopCamera(err.name==='NotAllowedError'?'Camera permission denied. Mouse mode active.':
      (err.message.startsWith('Open the game')?err.message:'Could not start camera or load tracking. Mouse mode active.'));
  }finally{cameraBusy=false;get('camera').disabled=false;}
}
function stopCamera(text){
  cameraMode=false;
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  video.srcObject=null;video.hidden=true;
  Object.values(hands).forEach(h=>Object.assign(h,{seen:false,pinch:false,grab:null}));
  openSince=null;openArmed=true;lastHandsAt=-Infinity;
  get('camera').textContent='Enable webcam';get('camStatus').textContent=text;
}
function track(now){
  if(video.readyState<2||!video.videoWidth||lastVideoTime===video.currentTime)return;
  lastVideoTime=video.currentTime;
  let result;
  try{result=tracker.detectForVideo(video,now);}
  catch{tracker.close();tracker=null;stopCamera('Hand tracking stopped. Mouse mode active.');return;}
  const seen=new Set();
  const aspect=video.videoWidth/video.videoHeight;
  const gap=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const pointingAngle=(a,b)=>Math.atan2(b.y-a.y,(a.x-b.x)*aspect);
  result.landmarks.forEach((points,i)=>{
    const side=result.handedness[i]?.[0]?.categoryName;
    const h=hands[side];
    if(!h||seen.has(side))return;
    seen.add(side);
    const thumb=points[4],index=points[8],wrist=points[0],middle=points[9];
    const size=Math.max(.02,gap(wrist,middle));
    const ratio=gap(thumb,index)/size;
    const x=clamp(((1-(index.x+thumb.x)/2)-.12)/.76,0,1)*W;
    const y=clamp((((index.y+thumb.y)/2)-.12)/.76,0,1)*H;
    const alpha=clamp(Math.hypot(x-h.x,y-h.y)/85,.22,.72);
    h.x=h.seen?h.x+(x-h.x)*alpha:x;h.y=h.seen?h.y+(y-h.y)*alpha:y;
    const pinched=ratio<(h.pinch ? .39 : .26);
    const angle=pointingAngle(wrist,middle);
    const tool=side==='Left'?well:mirror;
    if(h.seen&&!h.pinch&&pinched&&distance(h,tool)<62){
      h.grab={dx:tool.x-h.x,dy:tool.y-h.y,angle,origin:mirror.a};
    }
    h.seen=true;h.pinch=pinched;
    if(!pinched)h.grab=null;
    if(h.grab){
      place(tool,h.x+h.grab.dx,h.y+h.grab.dy);
      if(side==='Right'){
        const target=h.grab.origin+angleDelta(angle,h.grab.angle);
        mirror.a+=angleDelta(target,mirror.a)*.35;
      }
    }
    h.open=ratio>.55&&[8,12,16,20].every(tip=>gap(wrist,points[tip])>gap(wrist,points[tip-2])*1.12);
  });
  for(const [side,h] of Object.entries(hands)) if(!seen.has(side)){
    h.seen=false;h.grab=null;h.pinch=false;h.open=false;
  }
  if(seen.size===2)lastHandsAt=now;
  const cameraText=seen.size===2?'Both hands tracked.':now-lastHandsAt<250?'Tracking hands…':'Show both hands. Lost grips leave tools in place.';
  if(get('camStatus').textContent!==cameraText)get('camStatus').textContent=cameraText;
  if(seen.size===2&&hands.Left.open&&hands.Right.open){
    openSince??=now;
    if(openArmed&&now-openSince>450&&!pulse&&stage<2){
      openArmed=false;
      if(paused){paused=false;update();}
      else launch();
    }
  }else{
    openSince=null;
    if(seen.size===2)openArmed=true;
  }
}
get('camera').onclick=toggleCamera;
addEventListener('pagehide',()=>stopCamera('Mouse mode active.'));
restart();
let lastFrame=performance.now();
requestAnimationFrame(frame);
