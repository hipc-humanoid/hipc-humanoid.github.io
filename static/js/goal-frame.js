// An illustrative walk, not recorded robot telemetry. Distances in m, time in s.
;(() => {
const get = id => document.getElementById(id)
const panel = get('goal-frame')
const world = get('world-scene'), ego = get('ego-scene')
const {cos,sin,atan2,hypot,PI} = Math
const height=get('goal-height')
const goal = [1.75,.66,+height.value], delay = .12, period = .5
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
let orbit=0
const stepDuration=.42
function pose(t){
  const phase=PI*t/stepDuration
  const start=-.18, a=start+.87*t, radius=.91/.87
  return {p:[radius*(sin(a)-sin(start)),radius*(cos(start)-cos(a)),.745+.014*cos(2*phase)],a,
    pitch:.07+.025*cos(2*phase),roll:.05*sin(phase)}
}
// Both panels draw the same handoff pose. Only the camera changes basis.
function scene(canvas,t,root,camera=null){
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
  const focus=local?[.67,0,-.04]:[.85,.29,.65]
  const view=orbit+(local?-PI/2:.56), elevation=local?1.08:.52
  const along=Math.abs(sin(view-.41))
  const unit=local?Math.min(w/3.15,h/2.95):Math.min(w/3.45,h/(2.32+Math.max(0,along-.4)*1.3))
  function project(point){
    const [x,y,z]=yaw(minus(relative(point),focus),-view)
    return [w*.5+unit*x,h*.51-unit*(y*sin(elevation)+z*cos(elevation)),y*cos(elevation)-z*sin(elevation)]
  }
  const xy=p=>project(p).slice(0,2)
  function line(a,b,color,width){
    c.beginPath();c.moveTo(...xy(a));c.lineTo(...xy(b))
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
  const ground=([x,y])=>[x,y,0]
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
    for(let i=1;i<=25;i++){
      const s=i/25
      line(ground(pose(s-.04).p),ground(pose(s).p),s<=t?teal:'#c1ccd6',s<=t?2.5:1.4)
    }
    for(let i=0;i<=1;i+=period)dot(ground(pose(i).p),3.5,i<=t?teal:'#a5b1c0','#fff')
  }
  ring(ground(goal),.155,orange,2)
  ring(ground(goal),.215,'#fe713459')
  line(ground(goal),goal,'#e6804566',2)
  ring(base,.21,'#11866e75')
  // Joint locations are built in 3D. Each stance foot stays planted and
  // a two-link inverse kinematics solve places the corresponding knee.
  const body=(x,y,z)=>plus(root.p,toWorld([x,y,z],root))
  const parts=[]
  const white=['#8e9aaa','#fff','#dce3eb','#758194']
  const dark=['#172132','#526276','#334153','#111b2a']
  function piece(a,b,r,palette=white){
    parts.push({a,b,r,palette,depth:project(mix(a,b,.5))[2]})
  }
  function joint(a,r){piece(a,plus(a,[0,0,.005]),r,dark)}
  const clock=t/stepDuration
  for(const side of [-1,1]){
    const u=clock+(side===1?1:0),phase=u-2*Math.floor(u/2)
    const swing=Math.max(0,phase-1),s=swing*swing*(3-2*swing)
    const contact=k=>{
      const foot=pose((clock-phase+.5+k)*stepDuration)
      return plus(ground(foot.p),yaw([0,side*.103,.083],foot.a))
    }
    const foot=plus(mix(contact(0),contact(2),s),[0,0,.103*sin(PI*swing)])
    const hip=body(0,side*.095,-.04)
    const d=minus(foot,hip),v=yaw(d,-root.a)
    const bend=Math.sqrt(Math.max(0,.349**2-hypot(...d)**2/4))
    const knee=plus(mix(hip,foot,.5),yaw(scale([-v[2],0,v[0]],bend/hypot(v[2],v[0])),root.a))
    const sole=x=>plus(foot,yaw([x,0,-.033],root.a))
    const [sx,sy]=xy(ground(foot))
    c.beginPath();c.ellipse(sx,sy,.14*unit,.045*unit,0,0,PI*2)
    c.fillStyle='#29374725';c.fill()
    piece(sole(-.054),sole(.135),.046,dark)
    joint(foot,.044);piece(mix(foot,knee,.14),mix(foot,knee,.86),.049)
    joint(knee,.063);piece(mix(knee,hip,.19),mix(knee,hip,.84),.069);joint(hip,.067)
    const arm=-.50*cos(PI*phase)
    const shoulder=body(.024,side*.208,.37)
    const elbow=body(.024+.225*sin(arm),side*.24,.37-.225*cos(arm))
    const wrist=plus(elbow,yaw([.205*sin(arm+.58),side*.014,-.205*cos(arm+.58)],root.a))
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
  parts.sort((a,b)=>b.depth-a.depth)
  c.lineCap='round'
  for(const {a,b,r,palette} of parts){
    const [x,y]=xy(a),[X,Y]=xy(b),radius=r*unit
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
  if(length>16)arrow(root.p,mix(root.p,goal,1-9/length),orange)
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
const clamp=v=>Math.min(1,Math.max(0,v))
const ease=v=>clamp(v)**2*(3-2*clamp(v))
// The three completed plans are at the start, midpoint and end of the track.
// A playback-only pause at the middle leaves the full track available for seeking.
const middle=slider.max/2, end=+slider.max, intervalMs=3750
let position=0, hold=0, playing=false, visible=false, raf, previous, manual=null
function render(){
  const index=Math.ceil(position/middle)
  const fraction=index?position/middle-(index-1):1
  const current=index*period, before=Math.max(0,current-period)
  const from=pose(before+delay), target=pose(current+delay)
  const walk=ease(fraction*3)
  const shift=ease(fraction*3-1)
  const basis=manual??ease(fraction*3-2)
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
  scene(world,handoffTime,root)
  scene(ego,handoffTime,root,camera)
  get('world-value').textContent=format(goal)
  get('ego-value').textContent=format(v)
  get('root-value').textContent=format(root.p)
  get('heading-value').textContent=[root.a,root.pitch,root.roll].map(a=>(a*180/PI).toFixed(1)+'°').join(' / ')
  get('walk-clock').textContent='t = '+worldTime.toFixed(2)+' s  ·  t̃ = '+handoffTime.toFixed(2)+' s'
  const stage=walk<1?0:shift<1?1:basis<1?2:3
  const translated=manual===0
  get('local-label').textContent=translated?'Displacement':stage===0?'Previous root frame':stage<3?'Updating…':'Egocentric goal'
  get('relative-caption').textContent=translated?'Root Origin · World Axes':'Egocentric Frame'
  const describe=(n,pos,neg)=>Math.abs(n).toFixed(2)+' m '+(n>=0?pos:neg)
  const result=[describe(v[0],'ahead','behind'),describe(v[1],'left','right'),describe(v[2],'above','below')]
  get('transform-note').textContent=translated?'Subtract the predicted root position. The camera still uses the world orientation.':[
    'The axes turn with the humanoid. The camera and the orange goal stay fixed.',
    'The camera moves to the predicted root position at handoff, keeping its previous orientation.',
    'The camera rotates into the predicted root frame. The same world goal now has new egocentric coordinates.',
    'The goal is '+result[0]+', '+result[1]+' and '+result[2]+' the predicted root.'
  ][stage]
  get('goal-phase').textContent=translated?'Translate':['Walk','Translate','Rotate','Replan '+(index+1)][stage]
  slider.value=Math.round(position)
  slider.setAttribute('aria-valuetext',get('goal-phase').textContent+' · '+get('walk-clock').textContent)
  translate.setAttribute('aria-pressed',translated)
  rotate.setAttribute('aria-pressed',stage===3)
  play.textContent=playing?'Pause':position>=end?'Replay':'Play'
}
function schedule(){
  cancelAnimationFrame(raf)
  previous=0
  if(visible&&playing)raf=requestAnimationFrame(tick)
}
function tick(now){
  const dt=previous?Math.min(100,now-previous):0
  previous=now
  if(hold>0){
    hold-=dt
  }else{
    const next=position+middle*dt/intervalMs
    if(position<middle && next>=middle){
      position=middle
      hold=1600
    }else position=Math.min(end,next)
  }
  if(position>=end)playing=false
  render()
  if(playing)raf=requestAnimationFrame(tick)
}
slider.oninput=()=>{
  playing=false
  manual=null
  hold=0
  position=+slider.value
  render();schedule()
}
play.onclick=()=>{
  if(position>=end)position=0
  hold=0
  manual=null
  playing=!playing
  render();schedule()
}
function inspect(rotation){
  playing=false
  // Inspect the exact world-to-root transform of the selected handoff.
  hold=0
  position=middle*Math.ceil(position/middle)
  manual=rotation
  render();schedule()
}
translate.onclick=()=>inspect(0)
rotate.onclick=()=>inspect(1)
height.oninput=()=>{
  goal[2]=+height.value
  get('height-value').textContent=goal[2].toFixed(2)+' m'
  render()
}
height.oninput()
for(const canvas of [world,ego]){
  let start
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    start={x:e.clientX,angle:orbit}
  }
  canvas.onpointermove=e=>{
    if(!start)return
    orbit=start.angle+(e.clientX-start.x)*PI/canvas.clientWidth
    render()
  }
  canvas.onlostpointercapture=()=>{start=null}
  canvas.ondblclick=()=>{orbit=0;render()}
}
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting
  schedule()
}).observe(panel)
new ResizeObserver(()=>{if(panel.clientWidth)render()}).observe(panel)
})()
