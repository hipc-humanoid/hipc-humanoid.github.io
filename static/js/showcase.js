;(() => {
const {id: $, reducedMotion, options, press, clamp} = HIPC
const reduced = reducedMotion.matches
const url = file => 'static/video/' + file + '.mp4'
const pair = [$('open'), $('closed')]
const visible = new Set()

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
  for (const event of ['loadeddata','canplay','playing']) video.addEventListener(event, ready)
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

const modes = {
  'Individual goals': {
    'Root position': {
      clips: [
        ["goal/position/distance_1", "Goal Distance: 1 m"],
        ["goal/position/distance_2", "Goal Distance: 2 m"],
        ["goal/position/distance_3", "Goal Distance: 3 m"],
        ["goal/position/height_0_4", "Goal Height: 0.4 m"],
        ["goal/position/height_0_6", "Goal Height: 0.6 m"],
        ["goal/position/height_0_8", "Goal Height: 0.8 m"]
      ]
    },
    'Root orientation': {
      clips: [
        ["goal/orientation/yaw_90", "Yaw: 90°"],
        ["goal/orientation/yaw_180", "Yaw: 180°"],
        ["goal/orientation/pitch_45", "Pitch: 45°"],
        ["goal/orientation/pitch_m45", "Pitch: -45°"],
        ["goal/orientation/roll_30", "Roll: 30°"],
        ["goal/orientation/roll_m30", "Roll: -30°"],
        ["goal/orientation/roll_30_pitch_40", "Roll: 30°, Pitch: 40°"],
        ["goal/orientation/pitch_45_yaw_m90", "Pitch: 45°, Yaw: -90°"]
      ]
    },
    'Root velocity': {
      clips: [
        ["goal/velocity/forward_0_6", "Forward: 0.6 m/s"],
        ["goal/velocity/forward_1_0", "Forward: 1.0 m/s"],
        ["goal/velocity/forward_2_5", "Forward: 2.5 m/s"],
        ["goal/velocity/backward_1_0", "Backward: 1.0 m/s"],
        ["goal/velocity/left_1_0", "Left: 1.0 m/s"],
        ["goal/velocity/right_1_0", "Right: 1.0 m/s"]
      ]
    },
    'Joint configuration': {
      clips: [
        ["goal/joint/half_squat", "Half squat"],
        ["goal/joint/upper_body_stretch", "Upper body stretch"]
      ]
    },
    'End-effector position': {
      clips: [
        ["goal/end_effector/static", "Static goal"],
        ["goal/end_effector/dynamic", "Dynamic goal"]
      ]
    }
  },
  'Composed goals': {
    'Geometric goals': {
      initial: 'goal/composition/pos_orient_joint',
      clips: [
        ["goal/composition/pos_orient", "Position + Orientation"],
        ["goal/composition/pos_vel", "Position + Velocity"],
        ["goal/composition/orient_vel", "Orientation + Velocity"],
        ["goal/composition/pos_orient_joint", "Position + Orientation + Joint"]
      ]
    },
    'Semantic instructions': {
      clips: [
        ["text/run", "Running"],
        ["text/march", "Marching"]
      ]
    }
  },
  'Switching goals': {
    file: 'goal/goal_switching',
    caption: 'Dynamic Goal Switching',
    description: 'As the goal changes, HIPC uses realized-state feedback to replan toward the new target.'
  }
}

function showTrials({clips,initial}) {
  const settings = $('settings')
  settings.replaceChildren()
  const rows = new Map()
  clips.forEach(([file,caption]) => {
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
    b.onclick = () => {
      buttons.forEach(x => press(x,x === b))
      load($('trial'), file, caption)
    }
    rows.get(group).append(b)
  })
  const buttons = settings.querySelectorAll('button')
  const selected = clips.findIndex(([file]) => file === initial)
  buttons[Math.max(0,selected)].click()
}

const modeNames = Object.keys(modes)
options($('modes'), modeNames, i => {
  const groups = modes[modeNames[i]]
  if (groups.file) {
    const title = document.createElement('h3')
    title.textContent = groups.caption
    $('goals').replaceChildren(title)
    $('settings').textContent = groups.description
    load($('trial'), groups.file, groups.caption)
    return
  }
  const names = Object.keys(groups)
  options($('goals'), names, j => showTrials(groups[names[j]]))
}, modeNames.indexOf('Composed goals'))

options($('recover'), ['Simulation','Real world'], i =>
  load($('rise'), i ? 'real/robot_fall' : 'recovery/getup', 'Fall recovery'))
const cases = ['07','10','23','84','99']
const caseList = $('cases'), caseStage = $('baseline')
const casePlayers = cases.map((file,i) => {
  const video = document.createElement('video')
  video.muted = video.controls = video.playsInline = true
  caseStage.append(video)
  attachStatus(video)
  video.parentElement.hidden = true
  load(video, 'baselines/case_'+file, 'Planner comparison '+(i+1))

  // Buffer the next clip only after the active one has started playing.
  const next = (i+1) % cases.length
  video.onplaying = () => {
    const upcoming = casePlayers[next]
    upcoming.preload = 'auto'
    if (upcoming.currentTime) upcoming.currentTime = 0
  }
  video.onended = () => {
    if (video === activeCase) caseList.children[next].click()
  }
  return video
})
let activeCase
options(caseList, cases.map((_,i) => 'Case '+(i+1)), i => {
  const next = casePlayers[i]
  const resume = visible.has(activeCase) && (!reduced || activeCase.ended)
  if (activeCase && activeCase !== next) {
    activeCase.pause()
    activeCase.parentElement.hidden = true
  }
  if (next.currentTime) next.currentTime = 0
  activeCase = next
  next.parentElement.hidden = false
  if (resume) play(next)
})
options($('routes'), ['Vision-and-language navigation','A* navigation'], i => {
  $('indoor').hidden = i === 1
  $('maze').hidden = i === 0
})
// Keep the original image, recording and instruction together. Scenes 5 and 6
// use recordings r6 and r5 respectively.
const scenes = [
  {image:1, video:1, instruction:'Go straight, step out of the door, and stop immediately.'},
  {image:2, video:2, instruction:'Walk to the right and forward, then enter the first door on the right and stop.'},
  {image:3, video:3, instruction:'Go straight and walk into the open door on the right.'},
  {image:4, video:4, instruction:'Go straight, passing through the narrow gap between the blue chair and the blue low sofa. Then stop.'},
  {image:5, video:6, instruction:'Go straight, passing the bed, and stop.'},
  {image:6, video:5, instruction:'Go straight and stop in front of the dark blue sofa.'}
]
const gallery = $('scenes'), preview = $('scene-preview')
let currentScene = null, execution = null

// One persistent player per scene. Let the browser buffer all six near the gallery.
function preloadScenes() {
  if (scenes[0].player.src) return
  nearby.disconnect()
  for (const {player,video} of scenes) {
    player.preload = 'auto'
    player.src = url('video_vln/r'+video)
  }
}
const nearby = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) preloadScenes()
}, {rootMargin:'1200px 0px'})
nearby.observe(gallery)

function closeScene() {
  if (!currentScene) return
  currentScene.setAttribute('aria-expanded','false')
  currentScene.setAttribute('aria-label',currentScene.dataset.label)
  currentScene = null
  preview.hidden = true
  preview.inert = true
  execution.pause()
  execution.controls = false
  execution.parentElement.hidden = true
  execution = null
}
function showScene(button, {image,player,instruction}) {
  if (!preview.inert || currentScene === button) return
  preloadScenes()
  if (currentScene) closeScene()
  currentScene = button
  execution = player
  button.setAttribute('aria-expanded','true')
  $('scene').src = button.querySelector('img').src
  $('scene').alt = 'Humanoid motion sequence in scene '+image
  $('route-instruction').textContent = '“'+instruction+'”'
  execution.parentElement.hidden = false
  preview.hidden = false
}
scenes.forEach(scene => {
  const player = scene.player = document.createElement('video')
  player.muted = player.playsInline = player.loop = true
  player.setAttribute('aria-label','Scene '+scene.image+' execution')
  preview.querySelector('.scene-media').append(player)
  attachStatus(player)
  player.parentElement.hidden = true
  stages.get(player).reset()
  const button = document.createElement('button')
  button.dataset.label = 'Preview navigation: '+scene.instruction
  button.setAttribute('aria-label',button.dataset.label)
  button.setAttribute('aria-controls','scene-preview')
  button.setAttribute('aria-expanded','false')
  button.innerHTML = '<img loading="lazy" alt="" src="static/images/teaser_vln/'+scene.image+'.webp"><span aria-hidden="true"></span>'
  button.onpointerenter = e => {
    if (e.pointerType === 'mouse') showScene(button,scene)
  }
  button.onfocus = () => {
    if (button.matches(':focus-visible')) showScene(button,scene)
  }
  button.onblur = () => {
    if (preview.inert && currentScene === button) closeScene()
  }
  button.onclick = () => {
    if (!preview.inert && currentScene === button) return closeScene()
    if (!preview.inert) closeScene()
    showScene(button,scene)
    button.setAttribute('aria-label','Close navigation preview')
    preview.inert = false
    execution.controls = true
    if ($('scene-close').offsetWidth) $('scene-close').focus({preventScroll:true})
    play(execution)
  }
  gallery.append(button)
})
// Moving through the gutters keeps the preview visible. Only a pinned
// preview accepts input, so hovering never changes the tiles' hit areas.
gallery.onpointerleave = e => {
  if (preview.inert && e.pointerType === 'mouse') closeScene()
}
$('scene-close').onclick = () => {
  currentScene?.focus({preventScroll:true})
  closeScene()
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !currentScene) return
  if (preview.inert) closeScene()
  else $('scene-close').click()
})
document.addEventListener('pointerdown', e => {
  if (!preview.inert && !preview.contains(e.target) && !gallery.contains(e.target)) closeScene()
})
preview.onfocusout = e => {
  if (e.relatedTarget && !preview.contains(e.relatedTarget) && !gallery.contains(e.relatedTarget)) closeScene()
}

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
  if (!v.src && v.dataset.file) load(v,v.dataset.file,v.getAttribute('aria-label'))
  observer.observe(v)
})
// Measure the two natural layouts only when their sizes change.
const coverTitle = $('cover-title')
const paperTitle = $('paper-title')
coverTitle.replaceChildren(...Array.from(paperTitle.childNodes, node => node.cloneNode(true)))
const titleParts = [...coverTitle.children]
const colon = coverTitle.querySelector('.colon')
const actions = document.querySelectorAll('#top .links, #top .soon')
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
  if (reduced || !moves) return
  const t = clamp(scrollY / travel)
  const p = t*t*(3-2*t)
  const still = t === 1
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
const header = document.querySelector('header')
const links = [...document.querySelectorAll('nav a')]
const sections = links.map(link => document.querySelector(link.hash))
function scrollState() {
  const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2
  let index = links.length - 1
  if (!atBottom) {
    while (index >= 0 && sections[index].getBoundingClientRect().top >= innerHeight*.4) index--
  }
  positionTitle()
  header.classList.toggle('solid',scrollY > 50)
  links.forEach((link,i) => link.classList.toggle('current',i === index))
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
})()
