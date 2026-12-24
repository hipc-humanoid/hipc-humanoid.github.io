// The five SVGs are pre-rendered from the paper's LaTeX. No remote fonts required.
;(() => {
const id = key => document.getElementById(key)
const buttons = root => [...root.querySelectorAll('button')]
const press = (el, yes) => el.setAttribute('aria-pressed', String(yes))
const modules = [
  ['Delay Compensation','At 2 Hz, the planner adds the estimated inference delay in frames to the current frame index to obtain the effective replanning time. It shifts the hybrid history window and re-expresses the goal at this expected reference handoff time.',40,207,198,'#7354a6','Delay-Aware History Shift'],
  ['History Re-anchoring','Applying the current tracking deviation to the generated history preserves its kinematic structure. This mitigates distribution shift under realized-state feedback and supports recovery from physical perturbations.',40,45,198,'#ad4319','Perturbation Recovery'],
  ['Goal Re-expression','HIPC corrects spatial drift by re-expressing the world goal in the predicted root frame at the expected reference handoff. A VLN waypoint already in this frame can go directly to the planner.',402,45,198,'#14755a','Spatial Drift Correction'],
  ['Motion Planner','At 2 Hz, the planner generates a whole-body motion reference conditioned on the hybrid history, the egocentric goal, the remaining time and optional language guidance.',246,193,256,'#2e60af','2 Hz'],
  ['Universal Controller','At 50 Hz, the tracking policy uses proprioceptive history and local motion references. The resulting robot state updates both the history and the goal conditions for the next plan.',246,357,256,'#89570b','50 Hz']
]
const equations = id('equations')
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
const rows=[id('delay-definition'), ...buttons(equations)]
const formulation=id('formulation')
formulation.style.setProperty('--delay-accent',modules[0][5])
const signals = {
  hybrid: ['Hybrid State History','The re-anchored history conditions the motion planner. Its endpoint estimates the robot state at the expected reference handoff.'],
  ego: ['Egocentric Goal','Goal re-expression gives the geometric part of the planner’s condition set. The remaining time and optional language guidance are separate inputs.'],
  reference: ['Reference Motion','The planner generates a motion reference for the controller. Generated states also supply the history for the next replan.'],
  realized: ['Realized States','The robot’s realized states provide feedback for history re-anchoring, goal re-expression and control.'],
  predicted: ['Predicted State','The endpoint of the shifted hybrid history defines the root frame for goal re-expression.'],
  world: ['World Goal + Arrival Time','The world goal and desired arrival time specify what the robot should reach and when.'],
  language: ['Language','Optional language guidance specifies how the robot should move.'],
  proprio: ['Proprioception','The controller uses proprioceptive history and local motion references to track the planned motion.'],
  robot: ['Humanoid','The physical state transition maps the current robot state and the control action to the next realized state.']
}
const labels = [...id('loop-diagram').querySelectorAll('[data-signal]')]
const terms = [...equations.querySelectorAll('[data-symbol]')]
let chosen=1, active
function highlight(key){
  if(active===key)return
  active=key
  const [title,description]=signals[key]||modules[key]
  formulation.classList.toggle('show-replan-time',key===0)
  for(const [j,node] of nodes.entries()){
    press(node,key===j)
    press(rows[j],key===j)
  }
  for(const label of labels)press(label,label.dataset.signal===key)
  for(const term of terms){
    term.classList.toggle('linked',term.dataset.symbol.split(' ').includes(key))
  }
  for(const path of document.querySelectorAll('#loop-diagram [data-link]')){
    const connected=path.dataset.link.split(' ').includes(String(key))
    path.style.stroke=connected?modules[key][5]:''
    path.style.strokeWidth=connected?'2.8':''
  }
  id('meaning').innerHTML='<strong>'+title+'</strong> '+description
}
function bindHighlight(el,key){
  // A formula row selects its operator. A nested variable selects that symbol.
  const target=e=>{
    const term=e.target.closest('.term, [data-symbol]')
    return term?.dataset.symbol?.split(' ')[0]??key
  }
  el.onclick=e=>{chosen=target(e);highlight(chosen)}
  el.onpointerover=e=>{if(e.pointerType==='mouse')highlight(target(e))}
  el.onpointerleave=()=>highlight(chosen)
  el.onfocus=()=>highlight(key)
  el.onblur=()=>highlight(chosen)
  if(el instanceof SVGElement)el.onkeydown=e=>{
    if(['Enter',' '].includes(e.key)){e.preventDefault();chosen=key;highlight(key)}
  }
}
modules.forEach((module,i)=>{
  rows[i].style.setProperty('--accent',module[5])
  bindHighlight(rows[i],i)
  bindHighlight(nodes[i],i)
})
for(const el of labels){
  el.setAttribute('role','button')
  el.setAttribute('tabindex','0')
  el.setAttribute('aria-label',signals[el.dataset.signal][0])
  bindHighlight(el,el.dataset.signal)
}
highlight(chosen)
// In this illustration one frame is 20 ms. Both chunks cover the displayed overlap.
const actual=id('actual'), estimated=id('estimated'), frame=id('frame')
const oldColor='#3868b4', fresh='#df5619', ink='#202632'
const clamp=x=>Math.min(1,Math.max(0,x))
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
let play=false, raf, prev, progress=0, inView=false
function draw(){
  const now=+actual.value,due=+estimated.value,t=progress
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
  const f=Math.floor(t), y=joint(f)+(t-f)*(joint(f+1)-joint(f))
  s+=line(x(t),35,x(t),298,ink,'opacity=".5" stroke-width="1.5"')+dot(t,y,ink,6)
  svg.innerHTML=s
  actual.nextElementSibling.value=now*20+' ms'
  estimated.nextElementSibling.value=due*20+' ms'
  frame.value=t
  id('clock').value=Math.round(t*20)+' ms'
  const rule=keep?'Keep '+keep+' old frame'+(keep===1?'':'s')+' until the new reference starts.':
    skip?'Discard '+skip+' expired frame'+(skip===1?'':'s')+' from the new reference.':'The new reference starts at arrival. No frames are trimmed or retained.'
  const phase=t<now?'Planning':t<start?'Retain old reference':t<=last?'Cross-fade':'New reference'
  const note=t<now?'The history window advances by '+due*20+' ms. The controller tracks the old reference until the new chunk arrives at '+now*20+' ms.':rule
  id('phase').innerHTML='<strong>'+phase+'</strong> '+note+' Blend from '+start*20+' to '+last*20+' ms. New weight at frame '+f+': '+(weight(f)*100).toFixed(1)+'%.'
  id('run').textContent=play?'Pause':t>=24?'Replay':'Play'
}
function tick(ts){
  if(!play||!inView)return
  if(prev)progress=Math.min(24,progress+Math.min(ts-prev,80)/440)
  prev=ts
  if(progress>=24)play=false
  draw()
  if(play)raf=requestAnimationFrame(tick)
}
function schedule(){
  cancelAnimationFrame(raf)
  prev=0
  if(play&&inView)raf=requestAnimationFrame(tick)
}
function seek(t){play=false;progress=t;schedule();draw()}
frame.oninput=()=>seek(+frame.value)
id('step').onclick=()=>seek(progress>=24?0:Math.floor(progress)+1)
id('run').onclick=()=>{if(progress>=24)progress=0;play=!play;schedule();draw()}
for(const el of [actual,estimated])el.oninput=()=>seek(+actual.value)
new IntersectionObserver(([e])=>{inView=e.isIntersecting;schedule()}).observe(svg)
new ResizeObserver(()=>{if(svg.clientWidth)draw()}).observe(svg)
let first=true
buttons(id('views')).forEach((b,i,all)=>b.onclick=()=>{
  for(const v of all){
    press(v,v===b)
    id(v.getAttribute('aria-controls')).hidden=v!==b
  }
  if(!id('handoff').hidden){
    if(first)play=!matchMedia('(prefers-reduced-motion: reduce)').matches
    first=false;draw();schedule()
  }
})

if(location.hash==='#goal-frame')id('views').querySelector('[aria-controls="goal-frame"]').click()

// Mean values from the MotionDecode execution table. Missing entries are not zeros.
const names=['Kimodo','ARDY','TextOp','OMG','HIPC']
const metrics=[
  ['Endpoint error',[.517,.179,null,null,.077],.6,3,' m'],
  ['Fall rate',[11.667,.333,11,22,0],25,3,'%']
]
const bar=(v,max,caption,accent)=>`<div class="bar-row ${accent?'accent':''}"><div><i style="width:${100*v/max}%"></i></div><span>${caption}</span></div>`
function scores(i){
  const [,values,max,precision,unit]=metrics[i]
  buttons(id('metric')).forEach((el,j)=>press(el,i===j))
  id('score').innerHTML=values.map((v,j)=>`<div class="scoreline"><span>${names[j]}</span>${v===null?'<span class="missing">—</span>':bar(v,max,v.toFixed(precision)+unit,j===4)}</div>`).join('')
}
metrics.forEach(([metric],i)=>{
  const b=document.createElement('button')
  b.textContent=metric+' ↓';b.onclick=()=>scores(i)
  id('metric').append(b)
})
scores(0)
id('success').innerHTML=[['A* · No perturbation',29,45],['A* · Force perturbation',25,38],['OmniNav · No perturbation',25,35],['OmniNav · Force perturbation',22,34]].map(([name,a,b])=>
  '<div class="nav-group"><span>'+name+'</span><div>'+bar(a,50,a+'/50',false)+bar(b,50,b+'/50',true)+'</div></div>').join('')
})()

