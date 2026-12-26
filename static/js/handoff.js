// Single-axis root rotation in SVG coordinates. The response is schematic, following
// pnc_gap.py. Frame alignment and weights follow closed_loop/sim_client.py.
;(() => {
const {id, animation, clamp, options, reducedMotion} = HIPC
const svg=id('timing'), frame=id('frame'), run=id('run')
const gap=id('gap'), perturb=id('perturb'), estimated=id('estimated'), actual=id('actual'), blend=id('blend')
const first=+frame.min, end=+frame.max, ms=f=>Math.round(20*f)+' ms'
const blue='#3868b4', orange='#dc591c', ink='#202632', green='#087d69', red='#ba3541', gray='#606c7c'
const mix=(a,b,u)=>a+(b-a)*u
const smoother=u=>u**3*(10+u*(-15+6*u))
const controls=[gap,perturb,estimated,actual]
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

function buildChart(plan,motion){
  const {due,now,start,last,count,weight}=plan
  const {old,history,delta,incoming,input,execution,jump}=motion
  const small=svg.clientWidth<670, W=small?500:1000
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
  let s=band(0,now,'#eef3fb')+band(start,last,'#ffede2')
  s+=text(x(0)-7,20,'Planning starts',gray,'end')+text(small?Math.min(x(now)+6,W-100):x(now)+7,20,small?'Ref. received':'Reference received',gray,'start')
  s+=line(0,30,375,gray)+line(now,30,375,gray)
  s+='<g id="new-motion">'
  s+=line(due,history(due),308,orange)
  s+=text(x(due),296,small?'New start':'New reference starts',orange)
  s+=curve(due,now,incoming,orange,faded)+curve(start,end,incoming,orange,dashed)+'</g>'
  s+=path('M16 50H'+(W-16),'#b2bbc6',1,'stroke-dasharray="5 5"')+text(16,43,'Goal',gray,'start')
  s+=curve(first,last,old,blue,dashed)+curve(last,end,old,blue,faded)
  s+='<clipPath id="played-clip"><rect width="'+W+'" height="255"/></clipPath>'
  s+='<g id="execution-layer"><g id="execution-path">'+curve(first,end,execution,ink)+'</g></g>'
  s+='<use href="#execution-path" clip-path="url(#played-clip)"/>'
  s+='<g id="history-layer">'
  const past=due-16
  // Slide a fixed-width window along the curve, rather than translating states in time.
  if(hybrid){
    s+='<clipPath id="window-clip"><rect x="'+x(past)+'" width="'+(x(due)-x(past))+'" height="260"/></clipPath>'
    s+='<g id="anchor-curve">'+curve(-16,due,history,green,'clip-path="url(#window-clip)"')+dot(due,history(due),green,5)+'</g>'
    s+=arrow(0,old(0),history(0),green)
  }
  s+=dot(0,execution(0),ink,4)
  s+='<g id="history-span">'+bracket(past,due,255,hybrid?green:gray)
  s+=text(middle(past,due),277,hybrid?'Hybrid history':'Realized history',hybrid?green:gray)+'</g>'
  s+='</g><g id="tracking-layer">'
  if(+gap.value){
    s+=arrow(-11,old(-11),execution(-11),'#8653ad')
    s+=text(x(-11),old(-11)-14,'Tracking gap','#80469d')
  }
  s+='</g><g id="perturb-layer">'
  if(+perturb.value)s+=text(x(-5),234,small?'Perturbation':'External perturbation',ink)
  s+='</g><g id="handoff-layer">'
  if(count>1){
    s+=bracket(start,last,255,orange)+text(middle(start,last),277,'Cross-fade','#aa4417')
    s+='<linearGradient id="blend-ramp"><stop stop-color="'+blue+'"/><stop offset="1" stop-color="'+orange+'"/></linearGradient>'
    s+=curve(start,last,input,'url(#blend-ramp)')
    for(let i=start;i<=last;i++)s+=dot(i,input(i),inputColor(i),small?2.8:4)
  }else if(Math.abs(jump)>4){
    s+=arrow(start,old(start),incoming(start),red)
    s+=text(x(start)+8,219,small?'Jump':'Boundary discontinuity',red,'start')
    s+=text(middle(start,end),234,'Physical jitter',ink)
  }
  s+='</g>'
  function inputColor(f){
    const w=weight(f)
    return 'rgb('+[56+164*w,104-15*w,180-152*w].join(',')+')'
  }
  // These rows show discrete 50 Hz samples on the same clock as the curves.
  const lanes=['Old reference','New reference','Controller input']
  lanes.forEach((name,i)=>{
    s+=text(x(0)-14,320+i*26,name,[blue,orange,ink][i],'end')
  })
  s+='<g id="reference-frames">'
  for(let f=0;f<=end;f++){
    s+=dot(f,315,blue,small?3:4,f>last ? .2 : 1)
    if(f>=due){
      if(f<now)s+=path('M'+(x(f)-3)+' 338l6 6m0 -6l-6 6',orange,1.7,'opacity=".52"')
      else s+=dot(f,341,orange)
    }
    s+=dot(f,367,inputColor(f),small?3.6:5)
  }
  s+='</g>'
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
  svg.innerHTML=s+'<g id="time-marker">'+path('M0 32V378',ink,1.4,'opacity=".4"')+dot(first,0,ink,5)+'</g>'
  const marker=id('time-marker'), anchor=id('anchor-curve'), played=id('played-clip').firstElementChild
  marker.lastElementChild.setAttribute('cx',0)
  const clip=id('window-clip')?.firstElementChild, span=id('history-span')
  const sample=id('blend-sample'), prefixBox=id('aligned-prefix')
  id('history-key').hidden=!hybrid
  id('strategies').firstElementChild.textContent=!hybrid&&blend.checked?'Realized history + cross-fade':'Realized history + direct switching'
  for(const el of controls){
    const value=el===estimated&&!hybrid?'Off':el===actual||el===estimated?ms(+el.value):(+el.value/100).toFixed(2)+'×'
    el.previousElementSibling.value=value
    el.setAttribute('aria-valuetext',value)
  }
  let previous
  return (stage,p,t,overview)=>{
    const key=stage.key
    const early=key==='track'||key==='perturb'
    const planning=key==='anchor'||key==='shift'||key==='plan'
    const blending=key==='blend'
    if(previous!==stage||overview){
      const dim=(name,on,opacity=.17)=>id(name).setAttribute('opacity',overview||on?1:opacity)
      dim('tracking-layer',key==='track'||key==='anchor',.4)
      dim('perturb-layer',key==='perturb',.4)
      dim('history-layer',planning)
      dim('new-motion',!early&&!planning||key==='plan')
      dim('handoff-layer',blending||key==='switch'||key==='execute')
      dim('reference-frames',!early&&!planning,.35)
      dim('execution-layer',false)
      previous=overview?null:stage
    }
    marker.setAttribute('transform','translate('+x(t)+' 0)')
    marker.lastElementChild.setAttribute('cy',execution(t))
    played.setAttribute('width',x(t))
    if(anchor){
      const move=key==='anchor'?smoother(clamp(p*1.3)):1
      const shift=key==='shift'?smoother(clamp(p*1.3)):1
      const terminal=key==='anchor'?0:due*shift
      anchor.setAttribute('transform','translate(0 '+(delta*(move-1))+')')
      clip.setAttribute('x',x(terminal-16))
      anchor.lastElementChild.setAttribute('cx',x(terminal))
      anchor.lastElementChild.setAttribute('cy',history(terminal))
      span.setAttribute('transform','translate('+(x(terminal)-x(due))+' 0)')
    }
    const align=key==='align'&&now!==due
    prefixBox.style.display=align?'':'none'
    if(align){
      const fraction=overview?1:smoother(clamp(p*1.4))
      prefixBox.setAttribute('width',(x(start)-x(prefix))*fraction)
    }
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
    add('anchor','Re-anchor',0,0,2800,'History Re-anchoring',
      'At planning time, measure the current tracking deviation. Apply it to every generated state. The green history meets the black curve at 0 ms and keeps the shape of the blue reference.')
    if(due)add('shift','Shift',0,0,2700,'Delay Compensation',
      'Advance the history window by '+ms(due)+' ('+due+(due===1?' frame':' frames')+'). Its endpoint predicts the root pose at handoff. HIPC re-expresses the goal in this frame.')
  }else{
    add('anchor','History',0,0,2300,'Realized State History',
      'The planner takes the recent execution directly as history, including any oscillations. The new reference starts at the state observed at 0 ms.')
  }
  add('plan','Plan',0,now,Math.max(2400,now*300),'Asynchronous Planning',
    'The controller keeps tracking the old reference. The first sample of the new reference corresponds to '+ms(due)+'. The controller receives the new reference at '+ms(now)+'.')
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
  const u=key==='blend'?Math.min(1,progress*(to-from+1)/(to-from)):progress
  return Math.round(mix(from,to,u)*1e6)/1e6
}
let overview=true, rebuild
function draw(){
  const stage=stages[index], t=time(), f=Math.floor(t)
  chart(stage,progress,t,overview)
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
  overview=false
  single=true
  index=i
  progress=reducedMotion.matches?1:0
  playback.playing=!reducedMotion.matches
  draw()
}
function seek(t){
  playback.playing=false
  overview=true
  index=stages.findIndex(s=>t>=s.from&&(t<s.to||t===s.to&&['blend','switch'].includes(s.key)))
  if(index<0)index=stages.length-1
  const stage=stages[index]
  progress=(t-stage.from)/Math.max(1,stage.to-stage.from+(stage.key==='blend'?1:0))
  draw()
}
frame.oninput=()=>seek(+frame.value)
id('step').onclick=()=>seek(time()>=end?first:Math.floor(time())+1)
id('next-stage').onclick=()=>replay((index+1)%stages.length)
run.onclick=()=>{
  if(time()>=end){index=0;progress=0}
  single=overview=false
  playback.playing=!playback.playing
  draw()
}
function update(t){
  const due=hybrid?+estimated.value:0
  const plan=handoff(due,+actual.value)
  const motion=trajectories(due,plan)
  stages=walkthrough(plan,motion)
  id('stages').replaceChildren(...stages.map((stage,i)=>{
    const button=document.createElement('button')
    button.textContent=stage.label
    button.setAttribute('aria-label','Replay '+stage.title)
    button.onclick=()=>replay(i)
    stage.button=button
    return button
  }))
  id('phase').firstElementChild.textContent=''
  rebuild=()=>buildChart(plan,motion)
  chart=rebuild()
  if(t===plan.now){
    playback.playing=false
    overview=true
    index=stages.findIndex(s=>s.key==='align')
    progress=0
    draw()
  }else seek(t)
}
for(const el of [...controls,blend]){
  el.oninput=()=>update(el===gap?-12:el===perturb?-5:+actual.value)
}
options(id('strategies'),['Realized history + direct switching','Hybrid history + delay compensation'],i=>{
  const initial=hybrid===undefined
  hybrid=i===1
  estimated.disabled=!hybrid
  blend.checked=hybrid
  update(initial?first:+actual.value)
},1)
let compact=svg.clientWidth<670
new ResizeObserver(()=>{
  if(compact===(svg.clientWidth<670))return
  compact=!compact
  chart=rebuild()
  draw()
}).observe(svg)
reducedMotion.addEventListener('change',()=>seek(time()))
overview=reducedMotion.matches
playback.playing=!overview
draw()
})()
