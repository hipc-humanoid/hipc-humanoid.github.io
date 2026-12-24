const $ = id => document.getElementById(id)
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const url = file => 'static/video/' + file + '.mp4'
const pair = [$('open'), $('closed')]
const visible = new Set()

function options(container, labels, choose, initial = 0) {
  const buttons = labels.map((label, i) => {
    const button = document.createElement('button')
    button.textContent = label
    button.onclick = () => select(i)
    return button
  })
  function select(i) {
    buttons.forEach((b,j) => b.setAttribute('aria-pressed', i === j))
    choose(i)
  }
  container.replaceChildren(...buttons)
  select(initial)
}

// A stage reserves the video's own aspect ratio, including during source changes.
const hero = document.querySelector('#top video')
const stages = new Map()
function attachStatus(video) {
  const stage = document.createElement('div')
  stage.className = 'video-stage'
  const message = document.createElement('div')
  message.className = 'video-status'
  message.setAttribute('role','status')
  const action = document.createElement('button')
  action.className = 'video-action'
  video.before(stage)
  stage.append(video,message,action)

  function show(state) {
    stage.dataset.state = state
    const retry = state === 'error'
    const prompt = state === 'prompt'
    action.hidden = !retry && !prompt
    action.textContent = retry ? 'Retry video' : pair.includes(video) ? 'Play both' : 'Play video'
    message.textContent = state === 'loading' ? 'Loading video…' : state === 'waiting' ? 'Buffering…' : retry ? 'Video unavailable' : ''
    message.hidden = !message.textContent
  }
  const reset = () => show(reduced || (pair.includes(video) && !running) ? 'prompt' : 'loading')
  function ready() {
    if (!video.error && video.readyState >= 2) show('ready')
  }
  video.addEventListener('loadeddata', ready)
  video.addEventListener('canplay', ready)
  video.addEventListener('playing', ready)
  video.addEventListener('waiting', () => {
    if (!video.paused && !video.error && stage.dataset.state === 'ready') show('waiting')
  })
  video.addEventListener('pause', () => {
    if (video.error) return
    if (video.readyState >= 2) ready()
    else if (video.paused && visible.has(video)) show('prompt')
  })
  video.addEventListener('error', () => show('error'))
  action.onclick = () => {
    show('loading')
    if (video.error) video.load()
    if (pair.includes(video)) {
      running = true
      sync()
    } else play(video)
  }
  stages.set(video,{reset,show})
}
document.querySelectorAll('video').forEach(video => {
  if (video !== hero) attachStatus(video)
})

function play(video) {
  const status = stages.get(video)
  if (video.error) return
  if (video.readyState < 2) status.show('loading')
  video.play().catch(error => {
    if (error.name !== 'AbortError' && !video.error) status.show('prompt')
  })
}
function load(video, file, label) {
  video.setAttribute('aria-label', label)
  stages.get(video).reset()
  video.dataset.file = file
  video.preload = visible.has(video) ? 'auto' : 'none'
  video.src = url(file)
  if (visible.has(video)) {
    if (!reduced && !pair.includes(video)) play(video)
  }
}

// Keep the two recordings on a common clock, restarting at the shorter clip's end.
let running = !reduced
function sync(reset = false) {
  if (reset) pair.forEach(v => v.currentTime = 0)
  const active = running && pair.some(v => visible.has(v))
  pair.forEach(v => active ? play(v) : v.pause())
  $('toggle').textContent = active ? 'Pause both' : 'Play both'
}
pair.forEach(v => v.onended = () => sync(true))
pair[0].ontimeupdate = () => {
  const [a,b] = pair
  if (!a.paused && b.readyState >= 2 && Math.abs(a.currentTime-b.currentTime) > .16)
    b.currentTime = Math.min(a.currentTime,b.duration)
}
$('toggle').onclick = () => {
  running = !running
  sync()
}
$('restart').onclick = () => { running = true; sync(true) }
options($('environment'), ['Simulation','Real world'], i => {
  pair.forEach((v,j) => load(v, (i ? 'real/' : 'ablation/') + v.id + '_loop', j ? 'HIPC replanning with realized-state feedback' : 'Open-loop planning with generated history'))
  sync()
})

const trials = [
  [
    "goal/position/distance_1",
    "Goal Distance: 1 m"
  ],
  [
    "goal/position/distance_2",
    "Goal Distance: 2 m"
  ],
  [
    "goal/position/distance_3",
    "Goal Distance: 3 m"
  ],
  [
    "goal/position/height_0_4",
    "Goal Height: 0.4 m"
  ],
  [
    "goal/position/height_0_6",
    "Goal Height: 0.6 m"
  ],
  [
    "goal/position/height_0_8",
    "Goal Height: 0.8 m"
  ],
  [
    "goal/orientation/yaw_90",
    "Yaw: 90°"
  ],
  [
    "goal/orientation/yaw_180",
    "Yaw: 180°"
  ],
  [
    "goal/orientation/pitch_45",
    "Pitch: 45°"
  ],
  [
    "goal/orientation/pitch_m45",
    "Pitch: -45°"
  ],
  [
    "goal/orientation/roll_30",
    "Roll: 30°"
  ],
  [
    "goal/orientation/roll_m30",
    "Roll: -30°"
  ],
  [
    "goal/orientation/roll_30_pitch_40",
    "Roll: 30°, Pitch: 40°"
  ],
  [
    "goal/orientation/pitch_45_yaw_m90",
    "Pitch: 45°, Yaw: -90°"
  ],
  [
    "goal/velocity/forward_0_6",
    "Forward: 0.6 m/s"
  ],
  [
    "goal/velocity/forward_1_0",
    "Forward: 1.0 m/s"
  ],
  [
    "goal/velocity/forward_2_5",
    "Forward: 2.5 m/s"
  ],
  [
    "goal/velocity/backward_1_0",
    "Backward: 1.0 m/s"
  ],
  [
    "goal/velocity/left_1_0",
    "Left: 1.0 m/s"
  ],
  [
    "goal/velocity/right_1_0",
    "Right: 1.0 m/s"
  ],
  [
    "goal/joint/half_squat",
    "Half squat"
  ],
  [
    "goal/joint/upper_body_stretch",
    "Upper body stretch"
  ],
  [
    "goal/end_effector/static",
    "Static goal"
  ],
  [
    "goal/end_effector/dynamic",
    "Dynamic goal"
  ],
  [
    "text/run",
    "Running"
  ],
  [
    "text/march",
    "Marching"
  ],
  [
    "goal/composition/pos_orient",
    "Position + Orientation"
  ],
  [
    "goal/composition/pos_vel",
    "Position + Velocity"
  ],
  [
    "goal/composition/orient_vel",
    "Orientation + Velocity"
  ],
  [
    "goal/composition/pos_orient_joint",
    "Position + Orientation + Joint"
  ],
  [
    "goal/goal_attraction",
    "Goal attraction"
  ],
  [
    "goal/goal_switching",
    "Dynamic goal switching"
  ]
]
const modes = {
  'Individual goals': {'Root position':[0,6], 'Root orientation':[6,14], 'Root velocity':[14,20], 'Joint configuration':[20,22], 'End-effector position':[22,24]},
  'Composed goals': {'Geometric goals':[26,30], 'Semantic instructions':[24,26]},
  'Switching goals': {'Goal updates':[30,32]}
}
options($('modes'), Object.keys(modes), m => {
  const groups = Object.values(modes)[m]
  options($('goals'), Object.keys(groups), g => {
    const clips = trials.slice(...Object.values(groups)[g])
    const settings = $('settings')
    settings.replaceChildren()
    const rows = new Map()
    clips.forEach(([file,caption], i) => {
      const parts = caption.replace(/^Goal /,'').split(': ')
      const group = parts.length === 2 ? parts.shift() : ''
      if (!rows.has(group)) {
        const row = document.createElement('div')
        row.className = 'choices'
        if (group) row.append(group)
        settings.append(row)
        rows.set(group,row)
      }
      const b = document.createElement('button')
      b.textContent = group ? parts[0] : caption
      b.setAttribute('aria-pressed',false)
      b.onclick = () => {
        settings.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed',x === b))
        load($('trial'), file, caption)
      }
      rows.get(group).append(b)
    })
    const buttons = settings.querySelectorAll('button')
    buttons[m === 2 || (m === 1 && !g) ? buttons.length-1 : 0].click()
  })
}, 1)

options($('recover'), ['Simulation','Real world'], i =>
  load($('rise'), i ? 'real/robot_fall' : 'recovery/getup', 'Fall recovery'))
const cases = ['07','10','23','84','99']
options($('cases'), cases.map((_,i) => 'Case '+(i+1)), i =>
  load($('baseline'), 'baselines/case_'+cases[i], 'Planner comparison '+(i+1)))
options($('routes'), ['Vision-and-language navigation','A* navigation'], i => {
  $('indoor').hidden = i === 1
  $('maze').hidden = i === 0
})
// Scene images 5 and 6 correspond to recordings r6 and r5.
const scenes = [1,2,3,4,6,5]
options($('scenes'), scenes.map((_,i) => 'Scene '+(i+1)), i => {
  $('scene').src = 'static/images/teaser_vln/'+(i+1)+'.webp'
  load($('execution'), 'video_vln/r'+scenes[i], 'Scene '+(i+1))
})

const motion = $('motion')
let paused = reduced

// Keep the cover visible until the first decoded frame reaches the compositor.
function revealHero() {
  if (!hero.error && hero.readyState >= 2) hero.classList.add('ready')
}
hero.addEventListener('playing', () => {
  if (!hero.classList.contains('ready')) {
    if (hero.requestVideoFrameCallback) hero.requestVideoFrameCallback(revealHero)
    else revealHero()
  }
  motion.classList.remove('busy')
  motion.textContent = 'Pause video'
})
hero.addEventListener('waiting', () => {
  if (!hero.paused && !hero.error) {
    motion.classList.add('busy')
    motion.textContent = 'Loading video…'
  }
})
function showRetry() {
  motion.classList.remove('busy')
  hero.classList.remove('ready')
  motion.textContent = 'Retry video'
}
hero.addEventListener('error', showRetry)
function updateHero() {
  motion.classList.remove('busy')
  if (hero.error) return showRetry()
  if (paused || !visible.has(hero)) {
    hero.pause()
    motion.textContent = 'Play video'
    return
  }
  motion.classList.add('busy')
  motion.textContent = 'Loading video…'
  hero.play().catch(error => {
    if (error.name === 'AbortError' || hero.error) return
    paused = true
    motion.classList.remove('busy')
    motion.textContent = 'Play video'
  })
}
motion.onclick = () => {
  if (hero.error) {
    hero.load()
    paused = false
  } else {
    paused = !paused
  }
  updateHero()
}
motion.hidden = false
const observer = new IntersectionObserver(entries => {
  for (const {target:v,isIntersecting} of entries) {
    if (isIntersecting) visible.add(v)
    else visible.delete(v)
    if (v === hero) updateHero()
    else if (pair.includes(v)) {
      if (isIntersecting && !running) v.preload = 'auto'
      sync()
    }
    else if (!isIntersecting) v.pause()
    else if (!reduced) play(v)
    else v.preload = 'auto'
  }
})
document.querySelectorAll('video').forEach(v => {
  if (!v.src) load(v,v.dataset.file,v.getAttribute('aria-label'))
  observer.observe(v)
})
// Measure the two natural layouts only when their sizes change.
const coverTitle = $('cover-title')
const paperTitle = $('paper-title')
coverTitle.replaceChildren(...Array.from(paperTitle.childNodes, node => node.cloneNode(true)))
const titleParts = [...coverTitle.children]
const colon = coverTitle.querySelector('.colon')
const actions = document.querySelectorAll('#top .links, #top .soon')
const clamp = n => Math.max(0, Math.min(1,n))
let moves, travel, compact, boundary
function measureTitle() {
  compact = matchMedia('(max-width:800px)').matches
  boundary = $('top').offsetHeight
  travel = Math.min(boundary * .65, Math.max(360, boundary * .48))
  titleParts.forEach(el => el.style.transform = '')
  moves = titleParts.map((el,i) => {
    const target = paperTitle.children[i]
    const from = el.getBoundingClientRect()
    const to = target.getBoundingClientRect()
    const scale = parseFloat(getComputedStyle(target).fontSize) / parseFloat(getComputedStyle(el).fontSize)
    return {el, x:to.left-from.left, y:to.top-from.top, scale,
      top:from.top+scrollY, width:from.width}
  })
  positionTitle()
}
function positionTitle() {
  if (!moves) return
  const t = clamp(scrollY / travel)
  const p = t*t*(3-2*t)
  const still = t === 1
  if (reduced) return
  coverTitle.style.visibility = still ? 'hidden' : 'visible'
  paperTitle.style.opacity = compact ? clamp((p-.66)/.34) : Number(still)
  if (still) {
    motion.style.opacity = ''
    actions.forEach(el => { el.style.opacity = ''; el.inert = false })
    return
  }

  // Narrow screens wrap the full title differently, so blend the layouts.
  coverTitle.style.opacity = compact ? clamp((.94-p)/.32) : 1
  colon.style.opacity = compact ? 0 : clamp((p-.78)/.2)
  for (const {el,x,y,scale,top,width} of moves) {
    const size = compact ? 1-.16*p : 1+(scale-1)*p
    // Make room for the acronym before the two baselines meet.
    let dx = compact ? width*(1-size)/2 : x*p
    if (!compact && el === titleParts[1]) dx += Math.min(innerWidth, 1500)*.43*p*(1-p)
    if (!compact && el === titleParts[0]) dx *= p*p
    const dy = compact ? travel*.78*p : y*p
    el.style.transform = 'translate('+dx+'px,'+dy+'px) scale('+size+')'
    if (el !== titleParts[0]) {
      const edge = (boundary-top-dy)/size
      el.style.setProperty('--edge', edge+'px')
    }
  }
  motion.style.opacity = compact ? 1 : 1-clamp((p-.46)/.12)*clamp((.93-p)/.1)
  const opacity = 1-clamp((p-.04)/.13)*clamp((.94-p)/.17)
  actions.forEach(el => {
    el.style.opacity = opacity
    el.inert = opacity === 0
  })
}
const titleObserver = new ResizeObserver(measureTitle)
;[$('top'),coverTitle,paperTitle].forEach(el => titleObserver.observe(el))
measureTitle()
function scrollState() {
  positionTitle()
  document.querySelector('header').classList.toggle('solid',scrollY > 50)
  const links = [...document.querySelectorAll('nav a')]
  const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2
  const current = atBottom ? links.at(-1) : links.filter(a => document.querySelector(a.hash).getBoundingClientRect().top < innerHeight*.4).pop()
  links.forEach(a => a.classList.toggle('current',a === current))
}
addEventListener('scroll',scrollState,{passive:true})
scrollState()
$('copy').onclick = async () => {
  const code = document.querySelector('pre code')
  try {
    await navigator.clipboard.writeText(code.textContent)
    $('copy').textContent = 'Copied'
  } catch {
    getSelection().selectAllChildren(code)
    $('copy').textContent = 'Selected — copy manually'
  }
  setTimeout(() => $('copy').textContent = 'Copy citation',2400)
}
