// Single-axis root rotation in SVG coordinates. The response is schematic, following
// pnc_gap.py. Frame alignment and weights follow closed_loop/sim_client.py.
;(() => {
const {id, animation, clamp, options, reducedMotion} = HIPC
const svg=id('timing'), frame=id('frame'), run=id('run')
const gap=id('gap'), perturb=id('perturb'), estimated=id('estimate-handle'), actual=id('actual-handle'), blend=id('blend')
const first=+frame.min, end=+frame.max, ms=f=>Math.round(20*f)+' ms'
const blue='#3868b4', orange='#dc591c', ink='#202632', green='#087d69', red='#ba3541', gray='#606c7c'
const mix=(a,b,u)=>a+(b-a)*u
const smoother=u=>u**3*(10+u*(-15+6*u))
const rails=id('delay-rails'), handles=[estimated,actual]
let hybrid, chart, stages, index=0, progress=0, single=false

// Both illustrative chunks extend beyond the entire displayed overlap.
function handoff(due,now){
  const start=Math.max(due,now)
  const count=blend.checked?9:1, last=start+count-1
  function weight(f){
    if(f<start)return 0
    return count===1?1:smoother(clamp((f-start)/(count-1)))
  }
  const frames=n=>n+' frame'+(n===1?'':'s')
  const rule=now>due?'Discard '+frames(now-due)+' from the new reference.':
    now<due?'Retain '+frames(due-now)+' of the old reference.':'The reference starts exactly when the controller receives it.'
  return {due,now,start,last,count,weight,rule}
}

function trajectories(due,{start,weight}){
  const drift=+gap.value*.67, kick=+perturb.value*.47
  const old=f=>68+169*Math.exp(-(f-first)/9)
  // Smooth onset and decay avoid an instantaneous change in angular velocity.
  const ramp=(f,duration)=>smoother(clamp(f/duration))
  function realized(f){
    const u=Math.max(0,f+9)
    const disturbance=kick*(ramp(u,1.5)*Math.sin(2.46*u)*Math.exp(-.085*u)+.28*ramp(u,6))
    return old(f)+drift*smoother(clamp((f-first)/16))+disturbance
  }
  // The same deviation is applied across the shifted window, including its future frames.
  const delta=realized(0)-old(0)
  const history=f=>old(f)+delta
  function incoming(f){
    const u=Math.max(0,f-due)
    const from=history(due)
    const initial=from+(.15*delta+(hybrid?0:kick*.55))*Math.sin(Math.PI*ramp(u,11))
    return mix(initial,50,smoother(clamp(u/(end-due))))
  }
  const input=f=>mix(old(f),incoming(f),weight(f))
  const jump=input(start)-old(start)
  function execution(f){
    if(f<=0)return realized(f)
    const u=Math.max(0,f-start)
    // The black curve represents motion, not the blended command. Ease into
    // tracking with zero slope and curvature at handoff, even for a large gap.
    const continuation=mix(realized(f),history(f),ramp(f,5))
    const tracking=mix(continuation,input(f)+delta*.14,ramp(u,9))
    const transient=54*Math.tanh(jump/54)*ramp(u,1.3)*(u*.32+.57*Math.sin(u*1.92))*Math.exp(-u/4.8)
    return tracking+transient
  }
  return {old,history,delta,incoming,input,execution,jump}
}

// Keep labels legible on phones without doubling the plot height on tablets.
function chartWidth(){
  return svg.clientWidth<470?500:svg.clientWidth<720?720:1000
}
function buildChart(plan,motion){
  const {due,now,start,last,count,weight}=plan
  const {old,history,delta,incoming,input,execution,jump}=motion
  const W=chartWidth(), small=W<1000
  const x=f=>16+(W-32)*(f-first)/(end-first)
  const middle=(a,b)=>(x(a)+x(b))/2
  svg.setAttribute('viewBox','0 0 '+W+' 406')
  const text=(a,b,s,c=ink,anchor='middle')=>'<text x="'+a+'" y="'+b+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>'
  const path=(d,c,width=1,attrs='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+width+'" fill="none" '+attrs+'/>'
  const band=(a,b,c)=>'<rect x="'+x(a)+'" y="32" width="'+(x(b)-x(a))+'" height="344" rx="4" fill="'+c+'"/>'
  const dot=(f,y,c,r=small?3:4,opacity=1)=>'<circle cx="'+x(f)+'" cy="'+y+'" r="'+r+'" fill="'+c+'" opacity="'+opacity+'"/>'
  const line=(f,y,Y,c)=>path('M'+x(f)+' '+y+'V'+Y,c,1.2,'stroke-dasharray="4 4"')
  const bracket=(a,b,y,c)=>path('M'+x(a)+' '+(y-5)+'v10m0 -5H'+x(b)+'m0 -5v10',c,1.5)
  const arrow=(f,a,b,c)=>{
    if(Math.abs(a-b)<5)return ''
    const k=Math.min(5,Math.abs(a-b)/3)*Math.sign(b-a)
    return path('M'+x(f)+' '+a+'l-4 '+k+'m8 0l-4 '+(-k)+'V'+b+'l-4 '+(-k)+'m8 0l-4 '+k,c,2)
  }
  function curve(a,b,fn,c,style=''){
    if(a>=b)return ''
    // Cubic Hermite segments pass through each sample with shared tangents.
    const step=.125, dx=(x(step)-x(0))/3
    const tangent=f=>(fn(f+.001)-fn(f-.001))*step/.006
    const point=(X,Y)=>X.toFixed(3)+' '+Y.toFixed(3)
    let d='M'+point(x(a),fn(a))
    for(let f=a;f<b;f+=step){
      const g=f+step
      d+='C'+point(x(f)+dx,fn(f)+tangent(f))+' '+point(x(g)-dx,fn(g)-tangent(g))+' '+point(x(g),fn(g))
    }
    return path(d,c,small?2.4:3,style)
  }
  const dashed='stroke-dasharray="8 6"', faded=dashed+' opacity=".22"'
  // Only the old reference and the goal are known before this planning step.
  const past=due-16, coincident=hybrid&&now===due
  const clip=(name,start=first,stop=start)=>'<clipPath id="'+name+'"><rect x="'+x(start)+'" width="'+(x(stop)-x(start))+'" height="380"/></clipPath>'
  const dragLine=(f,top,bottom,control)=>path('M'+x(f)+' '+top+'V'+bottom,'transparent',small?22:16,
    'data-delay="'+control+'" style="cursor:ew-resize;touch-action:pan-y"')
  const group=(name,body)=>'<g id="'+name+'">'+body+'</g>'
  let s=group('planning-time',band(0,now,'#eef3fb')+line(0,0,375,gray)+text(x(0)-7,20,'Planning starts',gray,'end'))
  s+=group('received-time',line(now,coincident?160:0,375,blue)+text(small?Math.min(x(now)+6,W-105):x(now)+7,20,small?'Ref. received':'Reference received',blue,'start'))
  if(hybrid)s+=group('estimated-time',line(due,0,history(due),green)+(coincident?group('shared-line',line(due,history(due),160,green)):''))
  s+=group('blend-band',band(start,last,'#ffede2'))
  s+=path('M16 50H'+(W-16),'#b2bbc6',1,'stroke-dasharray="5 5"')+text(16,43,'Goal',gray,'start')
  s+=curve(first,last,old,blue,dashed)+group('old-tail',curve(last,end,old,blue,dashed))
  s+=clip('played-clip')+curve(first,end,execution,ink,'clip-path="url(#played-clip)"')
  s+=group('tracking-layer',+gap.value?arrow(-11,old(-11),execution(-11),'#8653ad')+
    text(x(-11),old(-11)-14,'Tracking gap','#80469d'):'')
  s+=group('perturb-layer',+perturb.value?text(x(-5),234,small?'Perturbation':'External perturbation',ink):'')

  // Shift the selection along the generated reference. The controller cursor
  // stays at frame 0 for both the selection and the deviation calculation.
  if(hybrid){
    s+=clip('window-clip',-16,0)
    s+=group('generated-window',curve(-16,due,old,blue,'clip-path="url(#window-clip)"')+
      dot(0,old(0),blue,4)+dot(-16,old(-16),blue,4))
    s+=group('generated-span',bracket(past,due,255,blue)+text(middle(past,due),277,small?'Generated':'Generated history',blue))
    // The two examples use the same deviation, evaluated at the current frame.
    function anchoredWindow(terminal){
      let guides='', samples=''
      for(let f=terminal-16;f<=terminal;f+=4){
        if(f!==0)guides+=arrow(f,old(f),history(f),green)
        samples+=dot(f,history(f),green,3)
      }
      return '<g>'+guides+'</g><g>'+curve(terminal-16,terminal,history,green)+
        samples+dot(terminal,history(terminal),green,5)+'</g>'
    }
    s+=group('initial-history',anchoredWindow(0))
    s+=group('shifted-history',anchoredWindow(due))
    s+=group('current-deviation',arrow(0,old(0),history(0),green)+dot(0,old(0),blue,4)+dot(0,execution(0),ink,4)+
      (delta>15?text(x(0)+7,old(0)+delta/2+5,'δₜ',green,'start'):''))
  }
  const historyColor=hybrid?green:gray
  s+=group('history-span',bracket(past,due,255,historyColor)+text(middle(past,due),277,hybrid?'Hybrid history':'Realized history',historyColor))
  s+=clip('new-clip',due)
  s+=group('new-motion',(coincident?'':line(due,history(due),308,orange))+text(x(due),296,small?'New start':'New reference starts',orange)+
    '<g clip-path="url(#new-clip)">'+curve(due,now,incoming,orange,faded)+curve(start,end,incoming,orange,dashed)+'</g>')
  s+=clip('blend-clip',start)
  s+='<g id="handoff-layer">'
  if(count>1){
    s+=bracket(start,last,255,orange)+text(middle(start,last),277,'Cross-fade','#aa4417')
    s+='<linearGradient id="blend-ramp"><stop stop-color="'+blue+'"/><stop offset="1" stop-color="'+orange+'"/></linearGradient>'
    s+='<g clip-path="url(#blend-clip)">'+curve(start,last,input,'url(#blend-ramp)')
    for(let i=start;i<=last;i++)s+=dot(i,input(i),inputColor(i),small?2.8:4)
    s+='</g>'
  }else if(Math.abs(jump)>4){
    s+=arrow(start,old(start),incoming(start),red)
    s+=text(x(start)+8,219,small?'Jump':'Boundary discontinuity',red,'start')
    s+=group('jitter-label',text(middle(start,end),234,'Physical jitter',ink))
  }
  s+='</g>'
  function inputColor(f){
    const w=weight(f)
    return 'rgb('+[56+164*w,104-15*w,180-152*w].join(',')+')'
  }
  // A planned reference is available as a chunk. Actual controller inputs
  // and execution, in contrast, accumulate one sample at a time.
  let oldFrames='',tailFrames='',newFrames='',inputs=''
  for(let f=0;f<=end;f++){
    const point=dot(f,315,blue,small?3:4)
    if(f>last)tailFrames+=point
    else oldFrames+=point
    if(f>=due){
      if(f<now)newFrames+=path('M'+(x(f)-3)+' 338l6 6m0 -6l-6 6',orange,1.7,'opacity=".65"')
      else newFrames+=dot(f,341,orange)
    }
    inputs+=dot(f,367,inputColor(f),small?3.6:5)
  }
  s+=group('frame-lanes',text(x(0)-14,320,'Old reference',blue,'end')+oldFrames+group('old-frame-tail',tailFrames)+
    group('new-frames',text(x(0)-14,346,'New reference',orange,'end')+'<g clip-path="url(#new-clip)">'+newFrames+'</g>')+
    text(x(0)-14,372,'Controller input',ink,'end')+clip('input-clip')+'<g clip-path="url(#input-clip)">'+inputs+'</g>')
  // Outline only the samples that alignment removes or retains.
  const prefix=Math.min(now,due), row=now>due?341:315
  const pad=(x(1)-x(0))/2
  s+='<rect id="aligned-prefix" x="'+(x(prefix)-pad)+'" y="'+(row-9)+'" height="18" rx="6" fill="none" stroke="'+(now>due?orange:blue)+'" stroke-width="1.6"/>'
  if(count>1){
    s+='<g id="blend-sample">'+path('M0 0V1',gray,1,'stroke-dasharray="3 3"')+
       dot(0,0,blue,4)+dot(0,0,orange,4)+dot(0,0,ink,6)+'</g>'
  }
  for(let f=first;f<=end;f+=small?8:4)s+=text(x(f),398,20*f,gray)
  s+=text(W-1,398,'ms',gray,'end')
  s+='<g id="time-marker">'+path('M0 32V378',ink,1.4,'opacity=".4"')+dot(first,0,ink,5)+'</g>'
  // Keep pointer capture on the SVG when the paths are rebuilt during a drag.
  svg.innerHTML=s+group('actual-line',dragLine(now,coincident?160:0,375,actual.id))+
    (hybrid?group('estimate-line',dragLine(due,0,coincident?160:308,estimated.id)):'')
  const marker=id('time-marker'), initialHistory=id('initial-history'), shiftedHistory=id('shifted-history'), played=id('played-clip').firstElementChild
  marker.lastElementChild.setAttribute('cx',0)
  const windowClip=id('window-clip')?.firstElementChild, generated=id('generated-window')
  const newClip=id('new-clip').firstElementChild, blendClip=id('blend-clip').firstElementChild
  newClip.setAttribute('x',x(due)-5)
  blendClip.setAttribute('x',x(start)-5)
  const inputsClip=id('input-clip').firstElementChild
  const sample=id('blend-sample'), prefixBox=id('aligned-prefix')
  id('history-key').hidden=!hybrid
  id('strategies').firstElementChild.textContent=!hybrid&&blend.checked?'Realized history + cross-fade':'Realized history + direct switching'
  for(const el of [gap,perturb]){
    const value=(+el.value/100).toFixed(2)+'×'
    el.nextElementSibling.value=value
    el.setAttribute('aria-valuetext',value)
  }
  // Use exactly the plot's time scale for the two draggable rulers.
  const pct=value=>100*value/W+'%'
  rails.style.setProperty('--origin',pct(x(0)))
  rails.style.setProperty('--span',pct(x(+actual.max)-x(0)))
  for(const control of handles){
    const style=control.parentElement.style
    const value=control.disabled?0:+control.value
    const label=control.disabled?'Off':ms(value)
    control.parentElement.querySelector('output').value=label
    control.setAttribute('aria-valuetext',label)
    style.setProperty('--tip',pct(x(value)))
    style.setProperty('--fill',100*value/control.max+'%')
    style.setProperty('--start',pct(x(+control.min)))
    style.setProperty('--length',pct(x(+control.max)-x(+control.min)))
  }

  const show=(name,visible)=>id(name).style.display=visible?'':'none'
  return (stage,p,t)=>{
    const {key}=stage
    const initial=key==='initial', shifting=key==='shift', anchoring=initial||key==='anchor', blending=key==='blend'
    const computing=shifting||anchoring
    const planned=key==='plan'||key==='align'||blending||key==='switch'||key==='execute'
    const received=planned&&t>=now
    const switched=blending||key==='switch'||key==='execute'
    const reveal=key==='plan'?smoother(clamp((p-planFraction)/(1-planFraction))):1
    show('planning-time',computing||planned)
    show('received-time',received)
    show('actual-line',received)
    show('tracking-layer',t>=-11)
    show('perturb-layer',t> -9&&+perturb.value>0)
    show('frame-lanes',computing||planned)
    show('new-motion',received&&reveal>0)
    show('new-frames',received&&reveal>0)
    show('handoff-layer',switched)
    show('blend-band',switched&&count>1)

    if(id('jitter-label'))show('jitter-label',key==='execute'&&t>start+1)
    const tail=switched ? .2 : 1
    id('old-tail').setAttribute('opacity',tail)
    id('old-frame-tail').setAttribute('opacity',tail)
    marker.setAttribute('transform','translate('+x(t)+' 0)')
    marker.lastElementChild.setAttribute('cy',execution(t))
    played.setAttribute('width',x(t)-x(first))
    inputsClip.setAttribute('width',x(Math.floor(t))-x(first)+pad)
    newClip.setAttribute('width',(x(end)-x(due)+10)*reveal)
    blendClip.setAttribute('width',Math.max(0,x(t)-x(start)+7))
    if(hybrid){
      const shift=shifting?smoother(clamp((p-.1)/.75)):1
      const terminal=initial?0:due*shift
      const move=anchoring?smoother(clamp((p-.15)/.65)):1
      const offset='translate('+(x(terminal)-x(due))+' 0)'
      const corrected=anchoring&&move>=.5||planned
      show('estimated-time',shifting||key==='anchor'||planned)
      show('estimate-line',shifting||key==='anchor'||planned)
      if(coincident)show('shared-line',received)
      show('generated-window',computing)
      show('generated-span',computing&&!corrected)
      show('current-deviation',computing)
      show('initial-history',initial&&move>0)
      show('shifted-history',key==='anchor'&&move>0||planned)
      show('history-span',corrected)
      id('history-span').setAttribute('transform',offset)
      if(computing){
        windowClip.setAttribute('x',x(terminal-16))
        id('generated-span').setAttribute('transform',offset)
        const [,right,left]=generated.children
        right.setAttribute('cx',x(terminal))
        right.setAttribute('cy',old(terminal))
        left.setAttribute('cx',x(terminal-16))
        left.setAttribute('cy',old(terminal-16))
      }
      const [guides,curve]=(initial?initialHistory:shiftedHistory).children
      guides.setAttribute('opacity',anchoring ? .62*move : 0)
      curve.setAttribute('transform','translate(0 '+(delta*(move-1))+')')
      curve.setAttribute('opacity',move)
    }else show('history-span',anchoring||planned)
    const align=key==='align'&&now!==due
    prefixBox.style.display=align?'':'none'
    if(align)prefixBox.setAttribute('width',x(start)-x(prefix))
    if(sample){
      sample.style.display=blending?'':'none'
      if(blending){
        // Highlight the exact 50 Hz sample that the caption describes.
        const f=Math.floor(t), [stem,a,b,c]=sample.children
        stem.setAttribute('d','M'+x(f)+' '+old(f)+'V'+incoming(f))
        for(const [point,y] of [[a,old(f)],[b,incoming(f)],[c,input(f)]]){
          point.setAttribute('cx',x(f))
          point.setAttribute('cy',y)
        }
        c.setAttribute('fill',inputColor(f))
        c.setAttribute('stroke','white')
        c.setAttribute('stroke-width',1.5)
      }
    }
  }
}

// Several explanations share a single physical frame. Their duration only
// changes playback speed, never the 50 Hz sample indices.
const planFraction=.6
function walkthrough({due,now,start,last,count,weight,rule},{jump}){
  const steps=[]
  function add(key,label,from,to,duration,title,detail){
    steps.push({key,label,from,to,duration,title,detail})
  }
  add('track','Tracking',first,-9,3300,'Tracking Gap',+gap.value?
    'The controller follows the blue reference. The purple arrow marks the gap between the reference and the realized orientation in black.':
    'With the tracking gap set to zero, execution coincides with the old reference before the perturbation.')
  add('perturb','Disturbance',-9,0,2900,'External Perturbation',+perturb.value?
    'The disturbance introduces oscillations into the realized history. Feeding these fluctuations back to the planner can shift its input away from the training distribution.':
    'With the perturbation turned off, the history contains no disturbance-induced oscillations.')
  if(hybrid){
    add('initial','Anchor at t',0,0,3000,'History Re-anchoring',
      'At 0 ms, compute the deviation δₜ between the realized and generated states. Applying it to every state in the current window anchors the green history to the robot.')
    add('shift','Shift',0,0,2700,'Delay-Aware History Shift',due?
      'Move the window along the blue generated reference by '+ms(due)+' ('+due+(due===1?' frame':' frames')+'). Its right edge marks the expected handoff. The deviation δₜ stays fixed at 0 ms.':
      'With zero estimated delay, the generated window still ends at 0 ms. The current state is also the predicted handoff state.')
    add('anchor','Re-anchor',0,0,3000,'Re-anchoring the Shifted Window',due?
      'Apply the same δₜ from 0 ms to every state in the shifted window. The green endpoint now predicts the robot state at the expected handoff, '+ms(due)+' after planning starts.':
      'Applying the same δₜ to the unchanged window gives the same hybrid history. Increase the estimated delay to see the window extend into the future.')
  }else{
    add('anchor','History',0,0,2300,'Realized State History',
      'The planner takes the recent execution directly as history, including any oscillations. The new reference starts at the state observed at 0 ms.')
  }
  add('plan','Plan',0,now,Math.max(3900,now*360),'Asynchronous Planning',f=>f<now?
    'The controller keeps tracking the old reference. '+(hybrid?'The planner re-expresses the goal in the predicted root frame and generates a new reference from the hybrid history.':'The planner generates a new reference from the realized history.'):
    'The controller receives the new reference at '+ms(now)+'. Its first sample corresponds to '+ms(due)+'.')
  add('align','Align',now,start,Math.max(2200,(start-now)*300),'Frame Alignment',rule+' '+
    (due<now?'Crosses mark samples that have already elapsed.':due>now?'The controller waits for the first new sample.':'Both timelines already match.')+
    ' The '+(count>1?'cross-fade':'switch')+' begins at '+ms(start)+'.')
  if(count>1){
    add('blend','Blend',start,last,3900,'Cross-fade',f=>{
      const w=100*weight(f)
      return 'Sample '+(f-start+1)+' of '+count+' combines '+(100-w).toFixed(1)+'% old and '+w.toFixed(1)+'% new. The outlined dot marks the controller input. The black curve shows the physical response.'
    })
  }else{
    add('switch','Switch',start,start,1800,'Direct Switching',Math.abs(jump)>4?
      'The new reference replaces the old one in a single frame. The red arrow marks the discontinuity in the command. The physical state cannot jump with it.':
      'The controller switches immediately. The references nearly coincide at this frame, so there is little discontinuity.')
  }
  add('execute','Execute',last,end,Math.max(2300,(end-last)*220),'Reference Handoff',Math.abs(jump)>4?
    'The sudden change in the command can induce physical jitter. Enable cross-fade to see how a gradual handoff changes the response.':
    'The controller now follows the new reference. At the next replan, the latest realized state provides feedback to the planner.')
  return steps
}

function time(){
  const {from,to,key}=stages[index]
  // Hold the last blend sample for the same reading time as the other eight.
  const u=key==='blend'?Math.min(1,progress*(to-from+1)/(to-from)):
    key==='plan'?Math.min(1,progress/planFraction):progress
  return Math.round(mix(from,to,u)*1e6)/1e6
}
let rebuild
function draw(){
  const stage=stages[index], t=time(), f=Math.floor(t)
  chart(stage,progress,t)
  const title=id('phase').firstElementChild, body=id('phase').lastElementChild
  const detail=typeof stage.detail==='function'?stage.detail(f):stage.detail
  if(title.textContent!==stage.title){
    for(const item of stages){
      if(item===stage)item.button.setAttribute('aria-current','step')
      else item.button.removeAttribute('aria-current')
    }
    title.textContent=stage.title
  }
  if(body.textContent!==detail)body.textContent=detail
  if(id('clock').value!==ms(f)){
    frame.value=f
    id('clock').value=ms(f)
    frame.setAttribute('aria-valuetext',ms(f))
  }
  const label=playback.playing?'Pause':t===end?'Replay':'Play'
  if(run.textContent!==label)run.textContent=label
}
const playback=animation(svg,dt=>{
  progress=Math.min(1,progress+dt/stages[index].duration)
  if(progress===1){
    if(single||index===stages.length-1)playback.playing=false
    else {index++;progress=0}
  }
  draw()
})
function replay(i){
  single=true
  index=i
  progress=reducedMotion.matches?1:0
  playback.playing=!reducedMotion.matches
  draw()
}
function locate(t,preferred){
  index=preferred??stages.findIndex(s=>t>=s.from&&(t<s.to||t===s.to&&['blend','switch'].includes(s.key)))
  if(index<0)index=stages.length-1
  const stage=stages[index]
  progress=(t-stage.from)/Math.max(1,stage.to-stage.from+(stage.key==='blend'?1:0))
  if(stage.key==='plan')progress*=planFraction
}
function seek(t){
  playback.playing=false
  locate(t)
  draw()
}
frame.oninput=()=>seek(+frame.value)
id('step').onclick=()=>seek(time()>=end?first:Math.floor(time())+1)
id('next-stage').onclick=()=>replay((index+1)%stages.length)
run.onclick=()=>{
  if(time()>=end){index=0;progress=0}
  single=false
  playback.playing=!playback.playing
  draw()
}
function update(target){
  const previous=stages?.[index]
  const t=previous&&time()
  const plan=handoff(hybrid?+estimated.value:0,+actual.value)
  const motion=trajectories(plan.due,plan)
  const next=walkthrough(plan,motion)
  // Keep stage buttons and keyboard focus intact when only timing changes.
  if(!stages||next.some((step,i)=>step.key!==stages[i]?.key)){
    id('stages').replaceChildren(...next.map((stage,i)=>{
      const button=document.createElement('button')
      button.textContent=stage.label
      button.setAttribute('aria-label','Replay '+stage.title)
      button.onclick=()=>replay(i)
      return button
    }))
    id('phase').firstElementChild.textContent=''
  }
  stages=next
  stages.forEach((stage,i)=>stage.button=id('stages').children[i])
  rebuild=()=>buildChart(plan,motion)
  chart=rebuild()
  if(target!==undefined)return seek(target)

  // The physical clock stays fixed across a timing edit. Keep the fractional
  // progress of a frozen explanation if its time bounds have not changed.
  const current=stages[index]
  if(current.from!==previous.from||current.to!==previous.to){
    locate(t,t>=current.from&&t<=current.to?index:undefined)
  }
  draw()
}
gap.oninput=()=>update(-10)
perturb.oninput=()=>update(-1)
blend.oninput=()=>update(end)
for(const handle of handles)handle.oninput=()=>update()

let drag
svg.onpointerdown=event=>{
  const key=event.target.dataset.delay
  if(!key||!event.isPrimary||event.button!==0)return
  event.preventDefault()
  let control=id(key)
  // On narrow screens the hit areas overlap. Follow the nearest visible line.
  if(hybrid&&actual.value!==estimated.value&&id('actual-line').style.display!=='none'){
    const distance=handle=>{
      const box=handle.nextElementSibling.getBoundingClientRect()
      return Math.abs(event.clientX-box.left-box.width/2)
    }
    control=distance(handles[0])<distance(handles[1])?estimated:actual
  }
  svg.setPointerCapture(event.pointerId)
  drag={control,origin:event.clientX,value:+control.value}
}
svg.onpointerup=svg.onpointermove=event=>{
  if(!drag||!svg.hasPointerCapture(event.pointerId))return
  const {control,origin,value}=drag
  const plotWidth=svg.clientWidth*(1-32/svg.viewBox.baseVal.width)
  const next=Math.round(value+(event.clientX-origin)*(end-first)/plotWidth)
  const clamped=Math.max(+control.min,Math.min(+control.max,next))
  if(+control.value!==clamped){
    control.value=clamped
    control.oninput()
  }
}
svg.onlostpointercapture=()=>{drag=null}
options(id('strategies'),['Realized history + direct switching','Hybrid history + delay compensation'],i=>{
  const initial=hybrid===undefined
  hybrid=i===1
  estimated.disabled=!hybrid
  blend.checked=hybrid
  update(initial&&!reducedMotion.matches?first:end)
},1)
new ResizeObserver(()=>{
  if(svg.viewBox.baseVal.width===chartWidth())return
  chart=rebuild()
  draw()
}).observe(svg)
reducedMotion.addEventListener('change',()=>seek(time()))
playback.playing=!reducedMotion.matches
draw()
})()
