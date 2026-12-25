// An illustrative walk, not recorded robot telemetry. Distances in m, time in s.
;(() => {
const {id:get, clamp, animation, press} = HIPC
const panel = get('goal-frame')
const world = get('world-scene'), ego = get('ego-scene')
const {cos,sin,atan2,hypot,PI} = Math
const height=get('goal-height')
const goal = [2.1,.7,+height.value], delay = .12, period = .5
const plus = (a,b) => a.map((n,i)=>n+b[i])
const minus = (a,b) => a.map((n,i)=>n-b[i])
const scale = (a,k) => a.map(n=>n*k)
const mix = (a,b,k) => plus(a,scale(minus(b,a),k))
const yaw = ([x,y,z],a) => [x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z]
const format = a => '('+a.map(n=>(Math.abs(n)<.005?0:n).toFixed(2)).join(', ')+') m'
const teal='#11866e', orange='#f46a27', ink='#293b51'
const axes=['x','y','z'].map(key=>getComputedStyle(panel).getPropertyValue('--axis-'+key).trim())
// Root orientation R = Rz(yaw) Ry(pitch) Rx(roll). Invert in reverse order.
const pitch=([x,y,z],a)=>[x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)]
const roll=([x,y,z],a)=>[x,y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)]
const toWorld=(v,r)=>yaw(pitch(roll(v,r.roll),r.pitch),r.a)
const toRoot=(v,r)=>roll(pitch(yaw(v,-r.a),-r.pitch),-r.roll)
let worldOrbit=0
const stepDuration=.42
function walkingPose(t){
  const phase=PI*t/stepDuration
  const start=-.18, a=start+.87*t, radius=.91/.87
  return {p:[radius*(sin(a)-sin(start)),radius*(cos(start)-cos(a)),.745+.014*cos(2*phase)],a,
    pitch:.07+.025*cos(2*phase),roll:.05*sin(phase)}
}
// The last stride slows into the bow. The feet share one gait clock with
// the pelvis and stop at double support, while the upper body keeps moving.
const walkEnd=2*period+delay
const plantTime=3*stepDuration
const lastTime=walkEnd+period
const bowPitch=88*PI/180
function pose(t){
  if(t<=walkEnd)return {...walkingPose(t),gait:t,bend:0,settle:0}
  const elapsed=t-walkEnd
  const brake=2*(plantTime-walkEnd)
  const u=clamp(elapsed/brake)
  const gait=walkEnd+(plantTime-walkEnd)*u*(2-u)
  const stride=walkingPose(gait)
  const settle=ease(elapsed/(period*.72))
  const bend=ease((elapsed-.05)/(period-.05))
  const p=plus(stride.p,yaw([-.025*settle-.14*bend,0,0],stride.a))
  p[2]+=(.708-stride.p[2])*settle-.116*bend
  return {p,a:stride.a,pitch:stride.pitch+(bowPitch-stride.pitch)*bend,
    roll:stride.roll*(1-settle),gait,bend,settle}
}
const ground=([x,y])=>[x,y,0]
function buildHumanoid(root){
  // Joint locations are built in 3D. Each stance foot stays planted and
  // a two-link inverse kinematics solve places the corresponding knee.
  const body=(x,y,z)=>plus(root.p,toWorld([x,y,z],root))
  const parts=[],feet=[]
  const white=['#8e9aaa','#fff','#dce3eb','#758194']
  const dark=['#172132','#526276','#334153','#111b2a']
  function piece(a,b,r,palette=white){
    parts.push({a,b,r,palette,center:mix(a,b,.5)})
  }
  function joint(a,r){piece(a,plus(a,[0,0,.005]),r,dark)}
  const clock=root.gait/stepDuration
  const {settle,bend}=root
  for(const side of [-1,1]){
    const u=clock+(side===1?1:0),phase=u-2*Math.floor(u/2)
    const swing=Math.max(0,phase-1),s=swing*swing*(3-2*swing)
    const contact=k=>{
      const foot=walkingPose((clock-phase+.5+k)*stepDuration)
      return plus(ground(foot.p),yaw([0,side*.103,.083],foot.a))
    }
    const foot=plus(mix(contact(0),contact(2),s),[0,0,.103*sin(PI*swing)])
    const hip=body(0,side*.095,-.04)
    const d=minus(foot,hip),v=yaw(d,-root.a)
    const kneeOffset=Math.sqrt(Math.max(0,.349**2-hypot(...d)**2/4))
    const knee=plus(mix(hip,foot,.5),yaw(scale([-v[2],0,v[0]],kneeOffset/hypot(v[2],v[0])),root.a))
    const footTime=(clock-phase+.5+2*s)*stepDuration
    const heading=walkingPose(footTime).a
    const sole=x=>plus(foot,yaw([x,0,-.033],heading))
    feet.push(ground(foot))
    piece(sole(-.054),sole(.135),.046,dark)
    joint(foot,.044);piece(mix(foot,knee,.14),mix(foot,knee,.86),.049)
    joint(knee,.063);piece(mix(knee,hip,.19),mix(knee,hip,.84),.069);joint(hip,.067)
    // Let the arms hang under the shoulders as the torso pitches forward.
    const arm=-.50*cos(PI*phase)*(1-settle)-.13*settle+.12*bend
    const forearm=arm+.58-.26*settle-.04*bend
    const shoulder=body(.024,side*.208,.37)
    const elbow=plus(shoulder,yaw([.225*sin(arm),side*.032,-.225*cos(arm)],root.a))
    const wrist=plus(elbow,yaw([.205*sin(forearm),side*.014,-.205*cos(forearm)],root.a))
    joint(shoulder,.071);piece(mix(shoulder,elbow,.18),mix(shoulder,elbow,.76),.053)
    joint(elbow,.049);piece(mix(elbow,wrist,.24),mix(elbow,wrist,.88),.044)
    piece(wrist,plus(wrist,yaw([.036,0,-.069],root.a)),.038,dark)
  }
  piece(body(0,-.09,0),body(0,.09,0),.081)
  piece(body(0,0,.065),body(.02,0,.21),.085,dark)
  piece(body(.018,0,.214),body(.03,0,.347),.133)
  piece(body(.03,0,.45),body(.04,0,.525),.06,dark)
  piece(body(.04,0,.545),body(.04,0,.615),.098,white)
  piece(body(.095,0,.547),body(.097,0,.607),.078,dark)
  return {parts,feet}
}

// Both panels draw the same handoff pose. Only the camera changes basis.
function scene(canvas,t,root,model,camera=null){
  const local=camera!==null
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ratio=Math.min(2,devicePixelRatio||1)
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio)
    canvas.height=Math.round(h*ratio)
  }
  const c=canvas.getContext('2d')
  c.setTransform(ratio,0,0,ratio,0,0)
  c.clearRect(0,0,w,h)
  const relative=point=>local?toRoot(minus(point,camera.p),camera):point
  // Look down local +X from just behind the humanoid. The world panel
  // stays orthographic so the fixed goal is easy to compare across replans.
  const focus=local?[.4,.45,.035]:[.85,.29,.65]
  const view=local ? -PI/2 : .56+worldOrbit
  const elevation=local ? 35*PI/180 : .52
  const along=Math.abs(sin(view-.41))
  const unit=local?Math.min(w/3.6,h/2.48):Math.min(w/3.45,h/(2.32+Math.max(0,along-.4)*1.3))
  const distance=4.2
  const magnify=depth=>local?distance/(distance+depth):1
  function cameraPoint(point){
    const [x,y,z]=yaw(minus(relative(point),focus),-view)
    return [x,y*sin(elevation)+z*cos(elevation),y*cos(elevation)-z*sin(elevation)]
  }
  function screen([x,y,depth]){
    const s=unit*magnify(depth)
    return [w*.5+s*x,h*.51-s*y,depth]
  }
  const project=point=>screen(cameraPoint(point))
  const xy=p=>project(p).slice(0,2)
  function line(a,b,color,width){
    let p=cameraPoint(a),q=cameraPoint(b)
    // Grid segments can extend behind the perspective camera.
    const near=.25-distance
    if(local){
      if(p[2]<near&&q[2]<near)return
      if(p[2]<near)p=mix(p,q,(near-p[2])/(q[2]-p[2]))
      if(q[2]<near)q=mix(q,p,(near-q[2])/(p[2]-q[2]))
    }
    c.beginPath();c.moveTo(...screen(p));c.lineTo(...screen(q))
    c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  function dot(p,r,color,outline){
    c.beginPath();c.arc(...xy(p),r,0,PI*2);c.fillStyle=color;c.fill()
    if(outline){c.strokeStyle=outline;c.lineWidth=1.6;c.stroke()}
  }
  function ring(p,r,color,width=1.5){
    c.beginPath()
    for(let i=0;i<=48;i++){
      const a=i*PI/24
      c.lineTo(...xy(plus(p,[r*cos(a),r*sin(a),0])))
    }
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function arrow(p,q,color,label){
    const [x,y]=xy(q),[X,Y]=xy(p),a=atan2(y-Y,x-X)
    // An axis pointing at the camera has no stable projected direction.
    if(hypot(x-X,y-Y)<5)return
    line(p,q,'#ffffffbf',4)
    line(p,q,color,2.4)
    c.save();c.translate(x,y);c.rotate(a);c.beginPath()
    c.moveTo(2,0);c.lineTo(-7,-3.5);c.lineTo(-7,3.5);c.closePath();c.fillStyle=color;c.fill();c.restore()
    if(label){
      c.font='600 13px system-ui';c.textAlign='center';c.textBaseline='middle'
      c.strokeStyle='white';c.lineWidth=3
      c.strokeText(label,x+10*cos(a),y+10*sin(a))
      c.fillStyle=color;c.fillText(label,x+10*cos(a),y+10*sin(a))
    }
  }
  const base=ground(root.p)
  // These axes are attached to the humanoid, independently of the camera.
  const axis=v=>plus(root.p,toWorld(v,root))
  // Keep the world grid fixed to the floor, even in the moving view.
  const fade=c.createRadialGradient(w/2,h*.62,w*.12,w/2,h*.62,w*.56)
  fade.addColorStop(0,'#ccd5e0');fade.addColorStop(1,'#ccd5e000')
  for(let i=-12;i<=18;i++){
    line([i/2,-6,0],[i/2,9,0],fade,1)
    line([-6,i/2,0],[9,i/2,0],fade,1)
  }
  if(!local){
    // Offset the orientation guide so that the walking path cannot cover it.
    const origin=[0,0,0], [ox,oy]=xy(origin)
    c.save();c.translate((w<360?30:48)-ox,h-36-oy)
    const arm=(w<360?19:32)/unit
    arrow(origin,[arm,0,0],axes[0],'x')
    arrow(origin,[0,arm,0],axes[1],'y')
    arrow(origin,[0,0,arm],axes[2],'z')
    dot(origin,2,ink);c.restore()
    for(const {from,to,time} of pathSegments){
      line(from,to,time<=t?teal:'#c1ccd6',time<=t?2.5:1.4)
    }
    for(const {point,time} of handoffs)dot(point,3.5,time<=t?teal:'#a5b1c0','#fff')
  }
  ring(ground(goal),.155,orange,2)
  ring(ground(goal),.215,'#fe713459')
  line(ground(goal),goal,'#e6804566',2)
  ring(base,.21,'#11866e75')
  for(const foot of model.feet){
    const [sx,sy,depth]=project(foot),shadow=unit*magnify(depth)
    c.beginPath();c.ellipse(sx,sy,.14*shadow,.045*shadow,0,0,PI*2)
    c.fillStyle='#29374725';c.fill()
  }
  const parts=model.parts.map(part=>({...part,depth:project(part.center)[2]}))
  parts.sort((a,b)=>b.depth-a.depth)
  c.lineCap='round'
  for(const {a,b,r,palette,depth} of parts){
    const [x,y]=xy(a),[X,Y]=xy(b),radius=r*unit*magnify(depth)
    const angle=atan2(Y-y,X-x),dx=-sin(angle)*radius,dy=cos(angle)*radius
    const grad=c.createLinearGradient(x-dx,y-dy,x+dx,y+dy)
    palette.forEach((v,i)=>grad.addColorStop(i/3,v))
    line(a,b,'#52657b99',radius*2+1.2)
    line(a,b,grad,radius*2)
  }
  c.lineCap='butt'
  // Only one vector: predicted root to the same fixed world target.
  const [gx,gy]=xy(goal),[px,py]=xy(root.p)
  const length=hypot(gx-px,gy-py)
  // Perspective changes how distance along a line maps to screen pixels.
  if(length>16){
    const gap=9/length
    const rootScale=magnify(project(root.p)[2]),goalScale=magnify(project(goal)[2])
    const fraction=(1-gap)*goalScale/((1-gap)*goalScale+gap*rootScale)
    arrow(root.p,mix(root.p,goal,fraction),orange)
  }
  arrow(root.p,axis([.54,0,0]),axes[0])
  arrow(root.p,axis([0,.58,0]),axes[1])
  arrow(root.p,axis([0,0,.37]),axes[2])
  dot(root.p,4.5,teal,'white')
  dot(goal,10,'#fe713439');dot(goal,6,orange,'white')
}
const translate=get('translate-goal'),rotate=get('rotate-goal')
// Walk with both cameras fixed, then move only the right camera. Its final
// world-to-camera transform gives the egocentric goal at the new handoff.
const play=get('walk-play'), slider=get('walk-time')
const ease=v=>{const u=clamp(v);return u*u*(3-2*u)}
// Each interval has motion, camera translation and camera rotation. A short
// pause at each handoff is for playback only, so scrubbing stays continuous.
const end=+slider.max, segment=end/Math.round((lastTime-delay)/period)
const degrees=angle=>(angle*180/PI).toFixed(1)+'°'

// Sample the fixed walking path once, outside the playback loop.
const samples=36, samplePeriod=(lastTime-delay)/samples
const pathSegments=Array.from({length:samples},(_,i)=>{
  const time=delay+(i+1)*samplePeriod
  return {time,from:ground(pose(time-samplePeriod).p),to:ground(pose(time).p)}
})
const handoffs=[]
for(let time=delay;time<=lastTime;time+=period)handoffs.push({time,point:ground(pose(time).p)})

let position=0, hold=0, manual=null
const playback=animation(panel,tick)
function render(){
  const index=Math.ceil(position/segment)
  const fraction=index?position/segment-(index-1):1
  const current=index*period, before=Math.max(0,current-period)
  const from=pose(before+delay), target=pose(current+delay)
  const bow=index===3
  // Spend more of the last interval on the continuous bend and pitch change.
  const motionEnd=bow ? .46 : 1/3, turnStart=bow ? .61 : 2/3
  const walk=ease(fraction/motionEnd)
  const shift=ease((fraction-motionEnd)/(turnStart-motionEnd))
  const basis=manual??ease((fraction-turnStart)/(1-turnStart))
  const worldTime=before+(current-before)*walk
  const handoffTime=worldTime+delay
  const root=pose(handoffTime)
  // During walking this stays at the last handoff. After walking, translate
  // to the new origin, then orbit that origin while aligning the axes.
  const camera={p:mix(from.p,target.p,shift)}
  for(const k of ['a','pitch','roll']){
    const start=manual===null?from[k]:0
    camera[k]=start+(target[k]-start)*basis
  }
  const v=toRoot(minus(goal,camera.p),camera)
  const model=buildHumanoid(root)
  scene(world,handoffTime,root,model)
  scene(ego,handoffTime,root,model,camera)
  get('world-value').textContent=format(goal)
  get('ego-value').textContent=format(v)
  get('root-value').textContent=format(root.p)
  get('heading-value').textContent=[root.a,root.pitch,root.roll].map(degrees).join(' / ')
  get('root-pitch').textContent=degrees(root.pitch)
  get('frame-pitch').textContent=degrees(camera.pitch)
  get('walk-clock').textContent='t = '+worldTime.toFixed(2)+' s  ·  t̃ = '+handoffTime.toFixed(2)+' s'
  const stage=fraction<motionEnd?0:fraction<turnStart?1:fraction<1?2:3
  // Manual inspection selects one transform at a completed handoff.
  const phase=manual===null?[bow?'Bend':'Walk','Translate','Rotate','Replan '+(index+1)][stage]
    :manual===0?'Translate':'Rotate'
  const translated=manual===0
  get('local-label').textContent=translated?'Displacement':stage===0?'Previous root frame':stage<3?'Updating…':'Egocentric goal'
  get('relative-caption').textContent=translated?'World Axes':'Egocentric Frame'
  const describe=(n,pos,neg)=>Math.abs(n).toFixed(2)+' m '+(n>=0?pos:neg)
  const localZ=z=>(z>0?'+':'')+z.toFixed(2)+' m'
  const result=[describe(v[0],'ahead','behind'),describe(v[1],'left','right'),describe(v[2],'above','below')]
  get('transform-note').textContent=translated?'Subtract the predicted root position. The camera still uses the world orientation.':[
    bow?'The humanoid bends as it steps. The camera stays in the previous root frame.':
      'The axes turn with the humanoid. The camera and the orange goal stay fixed.',
    'The camera moves to the predicted root position without rotating.',
    bow?'The camera pitches forward by '+degrees(target.pitch-from.pitch)+'. Watch the goal’s z coordinate change.':
      'The camera rotates into the predicted root frame. The world goal stays fixed.',
    bow?'The goal stays '+goal[2].toFixed(2)+' m above the ground. Its root-frame z coordinate changes from '+localZ(toRoot(minus(goal,from.p),from)[2])+' to '+localZ(v[2])+'.':
      'The goal is '+result[0]+', '+result[1]+' and '+result[2]+' the predicted root.'
  ][stage]
  get('goal-phase').textContent=phase
  slider.value=Math.round(position)
  slider.setAttribute('aria-valuetext',phase+' · '+get('walk-clock').textContent)
  press(translate,phase==='Translate')
  press(rotate,phase==='Rotate')
  play.textContent=playback.playing?'Pause':position>=end?'Replay':'Play'
}
function tick(dt){
  if(hold>0){hold-=dt;return}
  const step=Math.floor(position/segment)+1
  const next=position+segment*dt/(step===3?5400:3750)
  position=Math.min(step*segment,next)
  if(position===step*segment)hold=step===2?850:1300
  if(position>=end)playback.playing=false
  render()
}
function seek(value,rotation=null,playing=false){
  playback.playing=playing
  position=value
  hold=0
  manual=rotation
  render()
}
slider.oninput=()=>seek(+slider.value)
play.onclick=()=>seek(position>=end?0:position,null,!playback.playing)
// Inspect the exact world-to-root transform of the selected handoff.
translate.onclick=()=>seek(segment*Math.ceil(position/segment),0)
rotate.onclick=()=>seek(segment*Math.ceil(position/segment),1)
height.oninput=()=>{
  goal[2]=+height.value
  get('height-value').textContent=goal[2].toFixed(2)+' m'
  render()
}
height.oninput()
// Only the world view can orbit. The other camera follows the handoff transform.
let drag=null
world.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||drag)return
  world.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,angle:worldOrbit}
}
world.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  // Rotate the near side of the scene in the direction of the drag.
  worldOrbit=drag.angle-(e.clientX-drag.x)*PI/world.clientWidth
  render()
}
world.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
world.ondblclick=()=>{worldOrbit=0;render()}
new ResizeObserver(()=>{if(panel.clientWidth)render()}).observe(panel)
})()
