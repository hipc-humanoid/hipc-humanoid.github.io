// The five SVGs are pre-rendered from the paper's LaTeX. No remote fonts required.
;(() => {
const {id, press, options, clamp, reducedMotion, animation} = HIPC
const modules = [
  ['Delay Compensation','At 2 Hz, the planner adds the estimated inference delay in frames to the current frame index to obtain the effective replanning time. It shifts the hybrid history window and re-expresses the goal at this expected reference handoff time.',40,207,198,'#7354a6','Delay-Aware History Shift'],
  ['History Re-anchoring','Applying the current tracking deviation to the generated history preserves its kinematic structure. This mitigates distribution shift under realized-state feedback and supports recovery from physical perturbations.',40,45,198,'#ad4319','Perturbation Recovery'],
  ['Goal Re-expression','HIPC corrects spatial drift by re-expressing the world goal in the predicted root frame at the expected reference handoff. A VLN waypoint already in this frame can go directly to the planner.',402,45,198,'#14755a','Spatial Drift Correction'],
  ['Motion Planner','At 2 Hz, the planner generates a whole-body motion reference conditioned on the hybrid history, the egocentric goal, the remaining time and optional language guidance.',246,193,256,'#2e60af','2 Hz'],
  ['Universal Controller','At 50 Hz, the tracking policy uses proprioceptive history and local motion references. The resulting robot state updates both the history and the goal conditions for the next plan.',246,357,256,'#89570b','50 Hz']
]
const equations = id('equations')
const rateDivider=document.createElement('button')
rateDivider.type='button'
rateDivider.setAttribute('aria-controls','meaning')
rateDivider.className='rate-divider'
rateDivider.textContent='Asynchronous Planning and Control'
equations.querySelector('.rate-group').after(rateDivider)
id('nodes').innerHTML=modules.map(([name,,x,y,w,c,sub],i)=>{
  const main = i===3 || i===4
  return `<g transform="translate(${x} ${y})" class="node${main?' main-block':''}" style="--accent:${c}" role="button" tabindex="0" aria-label="${name}">
    <rect width="${w}" height="${main?84:56}" rx="12"/>
    <text x="${w/2}" y="${main?36:23}">${name}</text>
    <text class="sub" x="${w/2}" y="${main?62:44}">${sub}</text>
  </g>`
}).join('')
const nodes=[...id('nodes').children]
// The time definition belongs to the shifted history, outside the four system equations.
const rows=[id('delay-definition'), ...equations.querySelectorAll('.rate-group button')]
const formulation=id('formulation')
formulation.style.setProperty('--delay-accent',modules[0][5])
const signals = {
  hybrid: ['Hybrid State History','The re-anchored history conditions the motion planner. Its endpoint estimates the robot state at the expected reference handoff.'],
  ego: ['Egocentric Goal','Goal re-expression gives the geometric part of the planner’s condition set. The remaining time and optional language guidance are separate inputs.'],
  reference: ['Reference Motion','The motion planner generates a whole-body motion reference for the universal controller to track. The generated states also supply the history for the next replan.'],
  async: [rateDivider.textContent,'The 2 Hz planner and 50 Hz controller run as independent processes and exchange references and realized states via a publisher–subscriber (Pub/Sub) protocol. During planner inference, the controller continues tracking the latest available reference.'],
  realized: ['Realized States','The robot’s realized states provide feedback for history re-anchoring, goal re-expression and control.'],
  predicted: ['Predicted State','The endpoint of the shifted hybrid history defines the root frame for goal re-expression.'],
  world: ['World Goal + Arrival Time','The world goal and desired arrival time specify what the robot should reach and when.'],
  delay: ['Estimated Inference Delay','Before each replan, HIPC estimates the delay in frames from an exponential moving average of recent planner inference durations. The dashed arrow carries this estimate to the history shift.'],
  language: ['Language','Optional language guidance specifies how the robot should move.'],
  proprio: ['Proprioception','The controller uses proprioceptive history and local motion references to track the planned motion.'],
  robot: ['Humanoid','The physical state transition maps the current robot state and the control action to the next realized state.']
}
const labels = [...id('loop-diagram').querySelectorAll('[data-signal]')]
const terms = [...equations.querySelectorAll('[data-symbol]')]
// A manual inspection overrides the caption, never the running timeline.
const captions = [
  'Add the estimated inference delay to the current frame to locate the expected reference handoff.',
  'Apply the current tracking deviation to each generated state in the shifted window to form the hybrid history.',
  'Express the world goal in the predicted root frame at handoff and update the remaining time to the goal.',
  'Generate the next reference motion from the hybrid history, egocentric goal, remaining time and optional language guidance.',
  'Track the reference using proprioceptive feedback. Each control action produces the next realized state.'
]
let chosen=null, active, stage
function caption(){
  const [title,description]=active==null
    ?[modules[stage][0],captions[stage]]
    :signals[active]||modules[active]
  id('meaning').innerHTML='<strong>'+title+'</strong> '+description
}
function highlight(key){
  if(active===key)return
  active=key
  formulation.classList.toggle('show-replan-time',key===0)
  formulation.classList.toggle('show-delay-estimate',key==='delay')
  for(const [j,node] of nodes.entries()){
    press(node,key===j)
    press(rows[j],key===j)
  }
  press(rateDivider,key==='async')
  for(const label of labels)press(label,label.dataset.signal===key)
  for(const term of terms){
    term.classList.toggle('linked',term.dataset.symbol.split(' ').includes(key))
  }
  for(const path of document.querySelectorAll('#loop-diagram [data-link]')){
    const connected=path.dataset.link.split(' ').includes(String(key))
    path.style.stroke=connected?modules[key][5]:''
    path.style.strokeWidth=connected?'2.8':''
  }
  caption()
}
function bindHighlight(el,key){
  // A formula row selects its operator. A nested variable selects that symbol.
  const target=e=>{
    const term=e.target.closest('.term, [data-symbol]')
    return term?.dataset.symbol?.split(' ')[0]??key
  }
  function toggle(selection){
    chosen=chosen===selection?null:selection
    highlight(chosen)
  }
  // Pointer type follows the input device, including on hybrid laptops.
  let pointer
  el.onpointerdown=e=>{pointer=e.pointerType}
  el.onpointerover=e=>{
    if(e.pointerType==='mouse')highlight(target(e))
  }
  el.onpointerleave=e=>{if(e.pointerType==='mouse')highlight(chosen)}
  el.onfocus=()=>{if(el.matches(':focus-visible'))highlight(key)}
  el.onblur=()=>{if(active===key)highlight(chosen)}
  el.onclick=e=>{
    if(e.detail===0)toggle(key)
    else if((e.pointerType||pointer)==='mouse')highlight(target(e))
    else toggle(target(e))
  }
  if(el instanceof SVGElement)el.onkeydown=e=>{
    if(['Enter',' '].includes(e.key)){
      e.preventDefault()
      if(!e.repeat)toggle(key)
    }
  }
}
modules.forEach((module,i)=>{
  rows[i].style.setProperty('--accent',module[5])
  bindHighlight(rows[i],i)
  bindHighlight(nodes[i],i)
})
bindHighlight(rateDivider,'async')
for(const el of labels){
  el.setAttribute('role','button')
  el.setAttribute('tabindex','0')
  el.setAttribute('aria-label',signals[el.dataset.signal][0])
  bindHighlight(el,el.dataset.signal)
}
// Measure the static SVG once, then animate only the pulse overlays.
function createRoutes(layer){
  const routes=new Map()
  for(const edge of formulation.querySelectorAll('.edges [data-flow]')){
    const group=document.createElementNS(layer.namespaceURI,'g')
    const tail=document.createElementNS(layer.namespaceURI,'path')
    const head=document.createElementNS(layer.namespaceURI,'circle')
    const length=edge.getTotalLength(), trail=Math.min(length*.78,80)
    tail.setAttribute('d',edge.getAttribute('d'))
    tail.setAttribute('stroke-dasharray',trail+' '+(length+trail))
    head.setAttribute('r',5.6)
    group.append(tail,head)
    group.style.display='none'
    layer.append(group)
    routes.set(edge.dataset.flow,{edge,group,tail,head,length,trail})
  }
  return routes
}

// All arrows in the controller loop share one speed. Inside a node,
// dwell in proportion to the distance between its input and output.
function controllerSteps(routes,period){
  const dwellTime=period*.30, arrowTime=period-dwellTime
  const controlEdges=['controller-humanoid','humanoid-states','states-controller']
  const links=controlEdges.map(name=>routes.get(name))
  const spans=links.map(({edge},i)=>{
    const incoming=links[(i+links.length-1)%links.length]
    const entry=incoming.edge.getPointAtLength(incoming.length)
    const exit=edge.getPointAtLength(0)
    return Math.hypot(exit.x-entry.x,exit.y-entry.y)
  })
  const totalSpan=spans.reduce((sum,d)=>sum+d,0)
  const totalLength=links.reduce((sum,link)=>sum+link.length,0)
  let cursor=0
  return controlEdges.map((name,i)=>{
    const leave=cursor+dwellTime*spans[i]/totalSpan
    const arrive=leave+arrowTime*links[i].length/totalLength
    cursor=arrive
    return {name,leave,arrive}
  })
}

// Illustrative timing keeps the fast control loop independent of planner pulses.
// The planner has its own longer loop. Only the first reference starts the controller.
function setupFlow(){
  const toggle=id('flow-toggle')
  const routes=createRoutes(id('flow-pulses'))
  const signal=Object.fromEntries(labels.map(el=>[el.dataset.signal,el]))
  function pulse(name,progress,start,end,strength=1){
    const {edge,group,tail,head,length,trail}=routes.get(name)
    if(progress<start||progress>=end){
      if(group.style.display!=='none')group.style.display='none'
      return
    }
    const u=(progress-start)/(end-start), distance=length*u
    const p=edge.getPointAtLength(distance)
    group.style.display=''
    group.style.opacity=strength*Math.min(1,12*u,12*(1-u))
    tail.setAttribute('stroke-dashoffset',trail-distance)
    head.setAttribute('cx',p.x)
    head.setAttribute('cy',p.y)
  }
  const light=(el,on)=>el.classList.toggle('flowing',on)
  // Parallel inputs share a travel time so they arrive together (ms).
  const travel=750, plannerTravel=425, historyTravel=1050
  // The two outer feedback paths share a speed, not a duration.
  const goalTravel=historyTravel*routes.get('states-goal').length/routes.get('states-history').length
  const controlPeriod=1000
  const controlSteps=controllerSteps(routes,controlPeriod)
  const [policy,humanoid,states]=controlSteps
  const sendInputs=600, planner=sendInputs+plannerTravel
  const sendPlan=planner+800, reference=sendPlan+plannerTravel
  const sendReference=reference+600, controller=sendReference+travel
  const replan=controller+4*controlPeriod
  const sendDelay=replan+550, delay=sendDelay+travel
  const sendHistory=delay+1000, history=sendHistory+historyTravel
  const sendHybrid=history+800, hybrid=sendHybrid+travel
  const sendGoal=hybrid+500, goal=sendGoal+goalTravel
  const sendEgo=goal+700, duration=sendEgo+travel

  // Each entry groups paths that leave and arrive together.
  const transfers=[
    [sendInputs,planner,['history-planner','goal-planner','language-planner']],
    [sendPlan,reference,['planner-reference']],
    [sendReference,controller,['reference-controller']],
    [sendDelay,delay,['planner-delay','reference-delay']],
    [sendHistory,history,['states-history','delay-history']],
    [sendHybrid,hybrid,['history-output']],
    [sendGoal,goal,['states-goal','predicted-goal','world-goal']],
    [sendEgo,duration,['goal-output']]
  ]
  function paint(time){
    const t=time%duration
    const during=(start,end)=>t>=start&&t<end
    // Each equation owns its inputs, computation and output, without gaps.
    const next=t<reference?3:t<replan?4:t<sendHistory?0:t<sendGoal?1:2
    if(stage!==next){
      stage=next
      nodes.forEach((node,i)=>{
        light(node,i===stage)
        light(rows[i],i===stage)
      })
      if(active==null)caption()
    }
    for(const [start,end,edges] of transfers){
      for(const name of edges)pulse(name,t,start,end)
    }
    light(signal.hybrid,during(hybrid,sendGoal)||t<planner)
    light(signal.ego,t<planner)
    light(signal.language,t<planner)
    light(signal.reference,during(sendPlan,history))

    light(signal.delay,during(sendDelay,sendHistory))
    const goalFeedback=during(sendGoal,goal)
    light(signal.predicted,goalFeedback)
    light(signal.world,goalFeedback)

    // Four foreground cycles, then a quieter control loop during replanning.
    const foreground=during(controller,replan)
    const c=time<controller?-1:(time-controller)%controlPeriod
    for(const {name,leave,arrive} of controlSteps){
      pulse(name,c,leave,arrive,foreground?1:.45)
    }
    nodes[4].classList.toggle('holding',c>=0&&c<policy.leave)
    light(signal.robot,foreground&&c>=policy.arrive&&c<humanoid.leave)
    light(signal.proprio,foreground&&c>=states.leave)
    light(signal.realized,(foreground&&c>=humanoid.arrive&&c<states.leave)||during(sendHistory,history)||goalFeedback)
  }
  const speed=id('flow-speed'), rateLabel=id('flow-rate')
  let rate=1
  function updateRate(){
    // Equal travel on each side of 1×, with finer increments below normal speed.
    const step=speed.valueAsNumber
    rate=(100+step*(step<0?5:10))/100
    rateLabel.value=rate+'×'
    speed.setAttribute('aria-valuetext',rateLabel.value)
  }
  speed.oninput=updateRate
  updateRate()
  let time=0
  paint(time)
  const playback=animation(formulation.querySelector('.flow-grid'),dt=>{
    time+=dt*rate
    paint(time)
  })
  function setRunning(running){
    playback.playing=running
    toggle.textContent=running?'Pause flow':'Play flow'
    toggle.classList.toggle('playing',running)
  }
  toggle.onclick=()=>setRunning(!playback.playing)
  reducedMotion.addEventListener('change',()=>setRunning(!reducedMotion.matches))
  setRunning(!reducedMotion.matches)
}
setupFlow()
highlight(null)
// In this illustration one frame is 20 ms. Both chunks cover the displayed overlap.
const actual=id('actual'), estimated=id('estimated'), frame=id('frame')
const oldColor='#3868b4', fresh='#df5619', ink='#202632'
const smoother=u=>u**3*(10+u*(-15+6*u))
function handoff(due,now,oldLength,newLength) {
  const start=Math.max(due,now)
  const count=Math.max(0,Math.min(9,oldLength-start,newLength+due-start))
  return {start,count,skip:start-due,keep:start-now,
    weight:f=>f<start?0:count<=1?1:smoother(clamp((f-start)/(count-1)))}
}
const old=f=>242+31*Math.cos(.17*f)
const incoming=(f,due)=>old(due)-28-19*Math.sin((f-due)*.26)
const svg=id('timing')
const label=(x,y,str,fill=ink,anchor='start')=>`<text x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}">${str}</text>`
const line=(x,y,X,Y,c,attr='')=>`<path d="M${x} ${y} L${X} ${Y}" stroke="${c}" fill="none" ${attr}/>`
let progress=0, chart
const playback=animation(svg,dt=>{
  progress=Math.min(24,progress+dt/440)
  if(progress>=24)playback.playing=false
  draw()
},80)
function buildChart(){
  const now=+actual.value,due=+estimated.value
  const {start,count,skip,keep,weight}=handoff(due,now,64,64)
  const last=start+count-1
  const small=svg.clientWidth<650
  const W=small?530:980, x=f=> (small?65:124)+f*(W-(small?90:160))/24
  svg.setAttribute('viewBox','0 0 '+W+' 338')
  const joint=f=>old(f)*(1-weight(f))+incoming(f,due)*weight(f)
  const curve=(a,b,fn,c,style)=>'<polyline points="'+Array.from({length:b-a+1},(_,i)=>x(a+i)+','+fn(a+i)).join(' ')+'" fill="none" stroke="'+c+'" stroke-linejoin="round" '+style+'/>'
  let s=`<rect x="${x(0)}" y="37" width="${x(now)-x(0)}" height="260" rx="4" fill="#eef2f9"/>
    <rect x="${x(start)}" y="37" width="${x(last)-x(start)}" height="260" rx="4" fill="#ffede2"/>`
  s+=label(x(now),23,'Arrival',oldColor,'middle')+label(x(due),122,'New start',fresh,'middle')
  s+=label(8,61,'Old',oldColor)+label(8,93,'New',fresh)+label(8,149,small?'Input':'Aligned input')
  const dot=(f,y,color,r=5)=>`<circle cx="${x(f)}" cy="${y}" r="${r}" fill="${color}"/>`
  for(let f=0;f<=24;f++){
    s+=dot(f,56,oldColor,f<=last?5:2)
    if(f>=due){
      if(f<now){
        const a=x(f)
        s+=line(a-4,84,a+4,92,'#b37558','stroke-width="2"')+line(a-4,92,a+4,84,'#b37558','stroke-width="2"')
      } else s+=dot(f,88,fresh)
    }
    const w=weight(f)
    s+=dot(f,144,'rgb('+[56+167*w,104-18*w,180-155*w].join(',')+')',6)
    if(f%4===0)s+=label(x(f),321,f*20+(f===24?' ms':''),'#666e78','middle')
  }
  s+=label((x(start)+x(last))/2,180,'Cross-fade','#93451f','middle')
  s+=curve(0,24,old,oldColor,'stroke-width="2" stroke-dasharray="6 5"')
  s+=curve(due,24,f=>incoming(f,due),fresh,'stroke-width="2" stroke-dasharray="6 5"')
  s+=curve(0,24,joint,ink,'stroke-width="3"')
  for(let i=start;i<=last;i++)s+=dot(i,joint(i),ink,3.5)
  svg.innerHTML=s+line(0,35,0,298,ink,'opacity=".5" stroke-width="1.5"')+dot(0,0,ink,6)
  const marker=svg.lastElementChild, cursor=marker.previousElementSibling
  actual.nextElementSibling.value=now*20+' ms'
  estimated.nextElementSibling.value=due*20+' ms'
  const rule=keep?'Keep '+keep+' old frame'+(keep===1?'':'s')+' until the new reference starts.':
    skip?'Discard '+skip+' expired frame'+(skip===1?'':'s')+' from the new reference.':'The new reference starts at arrival. No frames are trimmed or retained.'
  const planning='The history window advances by '+due*20+' ms. The controller tracks the old reference until the new chunk arrives at '+now*20+' ms.'
  const blend=' Blend from '+start*20+' to '+last*20+' ms. New weight at frame '
  let previousFrame, previousPhase
  return t=>{
    const f=Math.floor(t), y=joint(f)+(t-f)*(joint(f+1)-joint(f))
    cursor.setAttribute('transform','translate('+x(t)+' 0)')
    marker.setAttribute('cx',x(t))
    marker.setAttribute('cy',y)
    const phase=t<now?'Planning':t<start?'Retain old reference':t<=last?'Cross-fade':'New reference'
    if(f!==previousFrame||phase!==previousPhase){
      id('phase').innerHTML='<strong>'+phase+'</strong> '+(t<now?planning:rule)+blend+f+': '+(weight(f)*100).toFixed(1)+'%.'
      previousFrame=f
      previousPhase=phase
    }
  }
}
function draw(){
  if(!chart)chart=buildChart()
  chart(progress)
  frame.value=progress
  id('clock').value=Math.round(progress*20)+' ms'
  id('run').textContent=playback.playing?'Pause':progress>=24?'Replay':'Play'
}
function seek(t){playback.playing=false;progress=t;draw()}
frame.oninput=()=>seek(+frame.value)
id('step').onclick=()=>seek(progress>=24?0:Math.floor(progress)+1)
id('run').onclick=()=>{
  if(progress>=24)progress=0
  playback.playing=!playback.playing
  draw()
}
for(const el of [actual,estimated])el.oninput=()=>{chart=null;seek(+actual.value)}
new ResizeObserver(()=>{
  if(svg.clientWidth){chart=null;draw()}
}).observe(svg)
let first=true
const views=id('views').querySelectorAll('button')
for(const b of views)b.onclick=()=>{
  for(const v of views){
    press(v,v===b)
    id(v.getAttribute('aria-controls')).hidden=v!==b
  }
  if(!id('handoff').hidden){
    if(first)playback.playing=!reducedMotion.matches
    first=false
    draw()
  }
}

// Mean values from the MotionDecode execution table. Missing entries are not zeros.
const names=['Kimodo','ARDY','TextOp','OMG','HIPC']
const metrics=[
  ['Endpoint error',[.517,.179,null,null,.077],.6,' m'],
  ['Fall rate',[11.667,.333,11,22,0],25,'%']
]
const bar=(v,max,caption,accent)=>`<div class="bar-row ${accent?'accent':''}"><div><i style="width:${100*v/max}%"></i></div><span>${caption}</span></div>`
function scores(i){
  const [,values,max,unit]=metrics[i]
  id('score').innerHTML=values.map((v,j)=>`<div class="scoreline"><span>${names[j]}</span>${v===null?'<span class="missing">—</span>':bar(v,max,v.toFixed(3)+unit,names[j]==='HIPC')}</div>`).join('')
}
options(id('metric'),metrics.map(([name])=>name+' ↓'),scores)
id('success').innerHTML=[['A* · No perturbation',29,45],['A* · Force perturbation',25,38],['OmniNav · No perturbation',25,35],['OmniNav · Force perturbation',22,34]].map(([name,a,b])=>
  '<div class="nav-group"><span>'+name+'</span><div>'+bar(a,50,a+'/50',false)+bar(b,50,b+'/50',true)+'</div></div>').join('')
})()

