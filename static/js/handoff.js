// Shared one-dimensional projection of motion states in SVG coordinates. The response is schematic, following
// pnc_gap.py. Frame alignment and weights follow closed_loop/sim_client.py.
;(() => {
const {id, animation, clamp, options, reducedMotion} = HIPC
const svg=id('timing'), frame=id('frame'), run=id('run')
const gap=id('gap'), perturb=id('perturb'), estimated=id('estimate-handle'), actual=id('actual-handle')
const first=+frame.min, end=+frame.max, ms=f=>Math.round(20*f)+' ms'
const blue='#3868b4', orange='#dc591c', ink='#202632', green='#087d69', gray='#606c7c'
const mix=(a,b,u)=>a+(b-a)*u
const smoother=u=>u**3*(10+u*(-15+6*u))
const rails=id('delay-rails'), handles=[estimated,actual]
let hybrid, chart, stages, index=0, progress=0, single=false

// Both illustrative chunks extend beyond the entire displayed overlap.
function handoff(due,now){
  const start=Math.max(due,now)
  const count=9, last=start+count-1
  const weight=f=>smoother(clamp((f-start)/(count-1)))
  const frames=n=>n+' frame'+(n===1?'':'s')
  const rule=now>due?'Discard '+frames(now-due)+' from the new reference.':
    now<due?'Retain '+frames(due-now)+' of the old reference.':'The reference starts exactly when the controller receives it.'
  return {due,now,start,last,count,weight,rule}
}

function trajectories({due,start,weight}){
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
  // A constant offset preserves the generated history's velocity. For a
  // realized history, inherit the actual endpoint velocity instead.
  const h=.00001
  const deviation=f=>realized(f)-history(f)
  const oscillatoryInput=!hybrid&&kick>0
  const velocity=oscillatoryInput?(deviation(h)-deviation(-h))/(2*h):0
  // A disturbed history can produce a few irregular turns in the plan.
  // They depend on time within the motion, independently of receipt time.
  const ripple=u=>oscillatoryInput?
    -.40*kick*ramp(u,4)*Math.sin(.92*u)*(1-ramp(u-10,9)):0
  function incoming(f){
    const u=f-due
    const nominal=mix(history(f),50,ramp(u,end-due))
    if(!oscillatoryInput)return nominal
    if(u<0)return nominal+velocity*u
    return nominal+velocity*u*Math.exp(-u/1.1)+ripple(u)
  }
  const active=f=>f<=start?old(f):mix(old(f),incoming(f),weight(f))
  // During inference the same physical system keeps tracking the old plan
  // in both modes. Disturbance oscillations decay around the shifted history.
  const tracking=f=>history(f)+deviation(f)*(1-ramp(f,7))
  const mismatch=incoming(start)-tracking(start)
  // A smooth reference can still be out of phase. In this example a local
  // joint moves through a stroke as the new motion advances. The controller
  // sees the first usable pose, not the one at the start of the chunk.
  const age=start-due
  const poseOffset=ramp(age,14)
  // Schematic transient response to a local pose mismatch during the blend.
  // A strong correction can overshoot, then settle. This response depends
  // on local pose timing, never on the global tracking offset.
  function correction(u){
    if(u<=3)return ramp(u,3)
    const t=u-3, decay=.28, omega=1.88
    return Math.exp(-decay*t)*(Math.cos(omega*t)+decay/omega*Math.sin(omega*t))
  }
  function execution(f){
    if(f<=0)return realized(f)
    if(f<=start)return tracking(f)
    // Tracking continues after the blend, leaving a small residual error.
    const residual=mix(tracking(f)-old(f),drift*(.12+.30*Math.exp(-(f-start)/10)),weight(f))
    // A sharp correction can cause a brief, damped oscillation.
    const u=f-start
    const shake=.6*correction(u-.25)+.4*correction(u-.85)
    return active(f)+residual+32*poseOffset*shake
  }
  return {old,history,delta,incoming,active,execution,mismatch,poseOffset}
}

// Keep labels legible on phones without doubling the plot height on tablets.
function chartWidth(){
  return svg.clientWidth<470?500:svg.clientWidth<720?720:1000
}
const plotLeft=36, plotWidth=width=>width-plotLeft-16
function buildChart(plan,motion){
  const {due,now,start,last,weight}=plan
  const {old,history,delta,incoming,active,execution,mismatch}=motion
  const W=chartWidth(), small=W<1000
  const x=f=>plotLeft+plotWidth(W)*(f-first)/(end-first)
  const middle=(a,b)=>(x(a)+x(b))/2
  svg.setAttribute('viewBox','0 0 '+W+' 435')
  const text=(a,b,s,c=ink,anchor='middle')=>'<text x="'+a+'" y="'+b+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>'
  const path=(d,c,width=1,attrs='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+width+'" fill="none" '+attrs+'/>'
  const band=(a,b,c)=>'<rect x="'+x(a)+'" y="32" width="'+(x(b)-x(a))+'" height="346" rx="4" fill="'+c+'"/>'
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
    const tangent=f=>(fn(f+.00001)-fn(f-.00001))*step/.00006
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
  const clip=(name,start=first,stop=start)=>'<clipPath id="'+name+'"><rect x="'+x(start)+'" width="'+(x(stop)-x(start))+'" height="381"/></clipPath>'
  const dragLine=(f,top,bottom,control)=>path('M'+x(f)+' '+top+'V'+bottom,'transparent',small?22:16,
    'data-delay="'+control+'" style="cursor:ew-resize;touch-action:pan-y"')
  const group=(name,body)=>'<g id="'+name+'">'+body+'</g>'
  let s=group('planning-time',band(0,now,'#eef3fb')+line(0,0,378,gray)+text(x(0)-7,20,'Planning starts',gray,'end'))
  s+=group('received-time',line(now,coincident?160:0,378,blue)+text(small?Math.min(x(now)+6,W-105):x(now)+7,20,small?'Ref. received':'Reference received',blue,'start'))
  if(hybrid)s+=group('estimated-time',line(due,0,history(due),green)+(coincident?group('shared-line',line(due,history(due),160,green)):''))
  s+=group('blend-band',band(start,last,'#ffede2'))
  s+=path('M28 244V32m-4 7 4-7 4 7',gray,1.5)+
    '<g transform="translate(14 139) rotate(-90)">'+text(0,0,'Motion State',gray)+'</g>'
  s+=path('M'+x(first)+' 50H'+x(end),'#b2bbc6',1,'stroke-dasharray="5 5"')+text(plotLeft+3,43,'Goal',gray,'start')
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
    s+=curve(-16,0,history,'#62b69d','id="prior-history" stroke-dasharray="6 6"')
    s+=group('initial-history',anchoredWindow(0))
    s+=group('shifted-history',anchoredWindow(due))
    s+=group('current-deviation',arrow(0,old(0),history(0),green)+dot(0,old(0),blue,4)+
      (delta>15?text(x(0)+7,old(0)+delta/2+5,'δₜ',green,'start'):''))
  }
  const historyColor=hybrid?green:gray
  s+=group('history-span',bracket(past,due,255,historyColor)+text(middle(past,due),277,hybrid?'Hybrid history':'Realized history',historyColor))
  s+=clip('new-clip',due)
  s+=group('new-motion',(coincident?'':line(due,history(due),308,orange))+text(x(due),296,small?'New start':'New reference starts',orange)+
    '<g clip-path="url(#new-clip)">'+curve(due,now,incoming,orange,faded)+curve(start,end,incoming,orange,dashed)+'</g>')
  s+=clip('blend-clip',start)
  s+='<g id="handoff-layer">'
  s+=bracket(start,last,255,orange)+text(middle(start,last),277,'Cross-fade','#aa4417')
  s+='<linearGradient id="blend-ramp"><stop stop-color="'+blue+'"/><stop offset="1" stop-color="'+orange+'"/></linearGradient>'
  s+='<g clip-path="url(#blend-clip)">'+curve(start,last,active,'url(#blend-ramp)')
  for(let i=start;i<=last;i++)s+=dot(i,active(i),referenceColor(i),small?2.8:4)
  s+='</g>'
  s+='</g>'
  function referenceColor(f){
    const w=weight(f)
    return 'rgb('+[56+164*w,104-15*w,180-152*w].join(',')+')'
  }
  // A planned reference is available as a chunk. Active references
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
    inputs+=dot(f,367,referenceColor(f),small?3.6:5)
  }
  s+=group('frame-lanes',text(x(0)-14,320,'Old reference',blue,'end')+oldFrames+group('old-frame-tail',tailFrames)+
    group('new-frames',text(x(0)-14,346,'New reference',orange,'end')+'<g clip-path="url(#new-clip)">'+newFrames+'</g>')+
    text(x(0)-14,372,'Active reference','var(--active-reference)','end')+clip('input-clip')+'<g clip-path="url(#input-clip)">'+inputs+'</g>')
  // Outline only the samples that alignment removes or retains.
  const prefix=Math.min(now,due), row=now>due?341:315
  const pad=(x(1)-x(0))/2
  s+='<rect id="aligned-prefix" x="'+(x(prefix)-pad)+'" y="'+(row-9)+'" height="18" rx="6" fill="none" stroke="'+(now>due?orange:blue)+'" stroke-width="1.6"/>'
  s+='<g id="blend-sample">'+path('M0 0V1',gray,1,'stroke-dasharray="3 3"')+
     dot(0,0,blue,4)+dot(0,0,orange,4)+dot(0,0,ink,6)+'</g>'
  s+=path('M'+plotLeft+' 385H'+(W-7)+'m-7 -4 7 4-7 4',gray,1.4)
  for(let f=first;f<=end;f+=small?8:4){
    s+=path('M'+x(f)+' 385v5',gray)+text(x(f),405,20*f,gray)
  }
  s+=text(middle(first,end),427,'Time from planning start (ms)',gray)
  s+='<g id="time-marker">'+path('M0 32V378',ink,1.4,'opacity=".4"')+dot(first,0,ink,5)+'</g>'
  // Keep the observed state at planning time distinct from the moving cursor.
  const anchorY=execution(0)
  s+=group('state-anchor','<title>Realized state at planning start (0 ms)</title>'+
    dot(0,anchorY,'#fff',10)+dot(0,anchorY,'#fe7134',9)+
    dot(0,anchorY,'#fff',6)+dot(0,anchorY,ink,4))
  // Compare the first usable sample (after skipping or waiting) with
  // execution at that same frame, not with the original planning anchor.
  const target=incoming(start), actualState=execution(start), red='#bb3028'
  const gapX=x(start)
  let gapMark=''
  if(Math.abs(mismatch)>=5){
    // A late chunk skips samples. If we waited instead, a residual
    // mismatch can come from the state prediction itself.
    const label=now>due?'Delay-induced gap':'Handoff gap'
    const labelY=216
    gapMark=path('M'+gapX+' '+target+'V'+actualState,red,2.5)+
      path('M'+gapX+' '+(Math.max(target,actualState)+8)+'l-12 12V'+(labelY-14),red,1.2)+
      text(gapX-6,labelY,label,red,'end')
  }
  s+=group('handoff-match',gapMark+dot(start,target,orange,6)+
    dot(start,target,'white',4)+dot(start,actualState,ink,3.5))
  // Label a visible swing in execution only once both sides are drawn.
  let peak
  for(let f=start+2;f<=last+1;f+=.25){
    const y=execution(f)
    if(y>Math.max(execution(f-1),execution(f+1))+5&&(!peak||y>execution(peak)))peak=f
  }
  if(peak){
    const y=execution(peak), labelY=Math.max(174,y+42)
    const labelX=Math.min(W-68,Math.max(x(start)+65,x(peak)))
    s+=group('jitter-label',path('M'+x(peak)+' '+(y+7)+'L'+labelX+' '+(labelY-19),gray,1.3)+
      text(labelX,labelY,'Physical jitter',ink))
  }
  // Keep pointer capture on the SVG when the paths are rebuilt during a drag.
  svg.innerHTML=s+group('actual-line',dragLine(now,coincident?160:0,378,actual.id))+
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
    const planned=key==='plan'||key==='align'||blending||key==='execute'
    const received=planned&&t>=now
    const switched=blending||key==='execute'
    const reveal=key==='plan'?smoother(clamp((p-planFraction)/(1-planFraction))):1
    show('planning-time',computing||planned)
    show('received-time',received)
    show('actual-line',received)
    show('tracking-layer',t>=-11)
    show('perturb-layer',t> -9&&+perturb.value>0)
    show('frame-lanes',computing||planned)
    show('new-motion',received&&reveal>0)
    show('new-frames',received&&reveal>0)
    show('state-anchor',t>=0)
    show('handoff-match',t>=start&&reveal===1)
    if(peak)show('jitter-label',t>=peak+1)
    show('handoff-layer',switched)
    show('blend-band',switched)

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
      // The first window remains a dashed comparison until the second
      // correction reaches its full offset at 80% of the re-anchoring stage.
      const priorOpacity=shifting?1:key==='anchor'?smoother(clamp((1-p)*5)):0
      show('prior-history',priorOpacity>0)
      id('prior-history').setAttribute('opacity',priorOpacity)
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
    sample.style.display=blending?'':'none'
    if(blending){
      // Highlight the exact 50 Hz sample that the caption describes.
      const f=Math.floor(t), [stem,a,b,c]=sample.children
      stem.setAttribute('d','M'+x(f)+' '+old(f)+'V'+incoming(f))
      for(const [point,y] of [[a,old(f)],[b,incoming(f)],[c,active(f)]]){
        point.setAttribute('cx',x(f))
        point.setAttribute('cy',y)
      }
      c.setAttribute('fill',referenceColor(f))
      c.setAttribute('stroke','white')
      c.setAttribute('stroke-width',1.5)
    }
  }
}

// Several explanations share a single physical frame. Their duration only
// changes playback speed, never the 50 Hz sample indices.
const planFraction=.6
function walkthrough({due,now,start,last,count,weight,rule},{mismatch,poseOffset}){
  const match=Math.abs(mismatch)<5
    ?'The first usable sample of the new reference is close to the realized state.'
    :now>due?'During inference, the new reference advanced away from the realized state. The red segment shows the gap at handoff.':
      'The red segment shows the gap between the predicted and realized states at handoff.'
  const largeCorrection=poseOffset>.18
  const response=largeCorrection
    ?'Correcting a large pose mismatch can cause physical jitter. As the oscillations subside, execution approaches the new reference.'
    :'The controller corrects local pose errors. Global position drift can persist, so HIPC re-expresses the goal at each replan.'
  const steps=[]
  function add(key,label,from,to,duration,title,detail){
    steps.push({key,label,from,to,duration,title,detail})
  }
  add('track','Tracking',first,-9,3300,'Tracking Gap',+gap.value?
    'The purple arrow shows the difference between the reference (blue) and the realized state (black) at the same instant.':
    'With the tracking gap set to zero, execution coincides with the old reference before the perturbation.')
  add('perturb','Disturbance',-9,0,2900,'External Perturbation',+perturb.value?
    'The disturbance introduces oscillations into the realized history. Feeding these fluctuations back to the planner can shift its input away from the training distribution.':
    'With the perturbation turned off, the history contains no disturbance-induced oscillations.')
  if(hybrid){
    add('initial','Anchor at t',0,0,3000,'History Re-anchoring',
      'The orange ring marks the realized state at 0 ms. Apply its deviation δₜ from the generated state to every state in the window to anchor the hybrid history.')
    add('shift','Shift',0,0,2700,'Delay-Aware History Shift',due?
      'Move the window along the blue generated reference by '+ms(due)+' ('+due+(due===1?' frame':' frames')+'). Its right edge marks the expected handoff. The dashed green curve marks the original hybrid history.':
      'With zero estimated delay, the generated window still ends at 0 ms. The current state is also the predicted handoff state.')
    add('anchor','Re-anchor',0,0,3000,'Re-anchoring the Shifted Window',due?
      'Apply the same δₜ from 0 ms to every state in the shifted window. The green endpoint now predicts the robot state at the expected handoff, '+ms(due)+' after planning starts.':
      'Applying the same δₜ to the unchanged window gives the same hybrid history. Increase the estimated delay to see the window extend into the future.')
  }else{
    add('anchor','History',0,0,2300,'Realized State History',
      +perturb.value?
        'The realized history contains oscillations that can put it outside the planner’s training distribution. The new reference can inherit these oscillations.':
        'The planner uses the realized history directly. The orange ring marks the starting state of the new reference at 0 ms.')
  }
  add('plan','Plan',0,now,Math.max(3900,now*360),'Asynchronous Planning',f=>f<now?
    'The controller continues tracking the old reference during inference. '+(hybrid?'The planner generates a reference from the shifted hybrid history for the expected handoff.':'The planner starts the new reference from the state at 0 ms, before the controller can use it.'):
    'The controller receives the new reference at '+ms(now)+'. Its first sample corresponds to '+ms(due)+'.')
  add('align','Align',now,start,Math.max(2200,(start-now)*300),'Frame Alignment',rule+' '+
    (due<now?'Crosses mark expired samples. ':due>now?'The controller waits until '+ms(start)+'. ':'')+
    (due>now?'The cross-fade starts then.':match))
  add('blend','Blend',start,last,3900,'Cross-fade',f=>{
    const w=100*weight(f)
    const explanation=f<start+3?match:largeCorrection?
      'A rapid correction of the pose mismatch can lead to overshoot.':
      'The controller gradually shifts from the old reference to the new one.'
    return 'Sample '+(f-start+1)+' of '+count+' combines '+(100-w).toFixed(1)+'% old and '+w.toFixed(1)+'% new. '+explanation
  })
  add('execute','Execute',last,end,Math.max(2300,(end-last)*220),'Tracking the New Reference',
    response)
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
  index=preferred??stages.findIndex(s=>t>=s.from&&(t<s.to||t===s.to&&s.key==='blend'))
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
let hybridStep='anchor'
function update(){
  const previous=stages?.[index]
  const t=previous&&time()
  const plan=handoff(hybrid?+estimated.value:0,+actual.value)
  const motion=trajectories(plan)
  const next=walkthrough(plan,motion)
  // Keep stage buttons and keyboard focus intact when only timing changes.
  const modeChanged=stages?.length!==next.length
  if(modeChanged){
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
  if(!previous)return seek(reducedMotion.matches?end:first)

  // Match stages by meaning, not index. The realized-history mode has one
  // history explanation where the hybrid mode has three, all at frame zero.
  let key=previous.key
  if(modeChanged&&previous.from===0&&previous.to===0){
    if(!hybrid)hybridStep=key
    key=hybrid?hybridStep:'anchor'
  }
  index=stages.findIndex(s=>s.key===key)
  const current=stages[index]
  if(current.from!==previous.from||current.to!==previous.to){
    locate(t,t>=current.from&&t<=current.to?index:undefined)
  }
  draw()
}
for(const control of [gap,perturb,...handles])control.oninput=()=>update()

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
  const width=svg.viewBox.baseVal.width
  const pixels=svg.clientWidth*plotWidth(width)/width
  const next=Math.round(value+(event.clientX-origin)*(end-first)/pixels)
  const clamped=Math.max(+control.min,Math.min(+control.max,next))
  if(+control.value!==clamped){
    control.value=clamped
    control.oninput()
  }
}
svg.onlostpointercapture=()=>{drag=null}
options(id('strategies'),['Realized state history','Hybrid state history + delay compensation'],i=>{
  hybrid=i===1
  estimated.disabled=!hybrid
  update()
},1)
function resizeChart(){
  if(svg.viewBox.baseVal.width===chartWidth())return
  chart=rebuild()
  draw()
}
if(window.ResizeObserver)new ResizeObserver(resizeChart).observe(svg)
else window.addEventListener('resize',resizeChart)
reducedMotion.addEventListener?.('change',()=>seek(time()))
playback.playing=!reducedMotion.matches
draw()
})()
