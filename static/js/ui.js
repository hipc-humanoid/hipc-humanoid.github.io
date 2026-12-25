// Small shared controls for the static page, also usable directly over file://.
const HIPC = (() => {
  const id = key => document.getElementById(key)
  const clamp = n => Math.max(0, Math.min(1, n))
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  function press(el, selected) {
    const value = String(selected)
    if (el.getAttribute('aria-pressed') !== value) el.setAttribute('aria-pressed', value)
  }

  function options(container, labels, choose, initial = 0) {
    const buttons = labels.map((label, i) => {
      const button = document.createElement('button')
      button.textContent = label
      button.onclick = () => select(i)
      return button
    })
    function select(i) {
      buttons.forEach((b,j) => press(b, i === j))
      choose(i)
    }
    container.replaceChildren(...buttons)
    select(initial)
  }

  // Preserve playback intent when a panel leaves the viewport or the tab hides.
  // Each animation owns its timeline. Never count hidden time on the next frame.
  function animation(target, advance, maxStep = 100) {
    let playing = false, visible = false, frame, previous
    function tick(now) {
      const dt = previous === undefined ? 0 : Math.min(now - previous, maxStep)
      previous = now
      frame = requestAnimationFrame(tick)
      advance(dt)
    }
    function schedule() {
      cancelAnimationFrame(frame)
      previous = undefined
      if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick)
    }
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      schedule()
    }).observe(target)
    document.addEventListener('visibilitychange', schedule)
    return {
      get playing() { return playing },
      set playing(value) {
        if (playing === value) return
        playing = value
        schedule()
      }
    }
  }

  return {id, clamp, press, options, animation, reducedMotion}
})()
