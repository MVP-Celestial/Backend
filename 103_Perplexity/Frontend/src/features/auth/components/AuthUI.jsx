import React, { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react'
import BlackHole from './BlackHole'
import { Brand } from '../../shared/Brand'

/*
 * Auth design tokens
 *   void   #000000   space          ivory #F6EBDD  text + primary button
 *   ash    #8E8780   secondary      gold  #FFB347  the only accent (from the disk)
 *   glass  rgba(14,12,10,.55) + blur, hairline rgba(255,255,255,.08)
 * The black hole stays the bold element; the panel is quiet glass that answers
 * the cursor (spotlight), focus (gold underline) and hover (button sheen).
 */

const AUTH_CSS = `
  /* browser autofill stays on-palette */
  .auth-input:-webkit-autofill,
  .auth-input:-webkit-autofill:hover,
  .auth-input:-webkit-autofill:focus {
    -webkit-text-fill-color: #F6EBDD;
    caret-color: #F6EBDD;
    -webkit-box-shadow: 0 0 0 1000px #0E0C0A inset;
    transition: background-color 9999s ease-out 0s;
  }
  /* the panel's cursor spotlight */
  .auth-panel::before {
    content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    background: radial-gradient(420px circle at var(--mx, 50%) var(--my, -20%), rgba(255,179,71,.10), transparent 60%);
    opacity: var(--spot, 0); transition: opacity .4s ease;
  }
  .auth-panel::after {
    content: ''; position: absolute; inset: -1px; border-radius: inherit; pointer-events: none; padding: 1px;
    background: radial-gradient(260px circle at var(--mx, 50%) var(--my, -20%), rgba(255,179,71,.45), transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor; mask-composite: exclude;
    opacity: var(--spot, 0); transition: opacity .4s ease;
  }
  /* button sheen */
  @keyframes auth-sheen { from { transform: translateX(-120%) skewX(-20deg) } to { transform: translateX(220%) skewX(-20deg) } }
  .auth-btn:hover .auth-sheen { animation: auth-sheen .9s ease-out }
  @media (prefers-reduced-motion: reduce) {
    .auth-btn:hover .auth-sheen { animation: none }
    .auth-panel::before, .auth-panel::after { transition: none }
  }
`

// Shell. Desktop: full-bleed space, hole on the right, glass panel on the left.
// Phones: the hole is a band across the top; the panel sits below it.
// `mode` ('login' | 'register') shows the Sign in / Create account switch.
// (`eyebrow` is accepted for compatibility but intentionally not rendered.)
// eslint-disable-next-line no-unused-vars
export function AuthLayout({ eyebrow, mode, title, subtitle, children, footer, warp = false, onWarped }) {
  const panelRef = useRef(null)
  const contentRef = useRef(null)

  // Sign-in exit (~1.5s): the card spirals into the black hole while the shader
  // collapses the horizon over the screen; then onWarped() navigates home.
  // The motion is one continuous curve sampled into 60 keyframes (no velocity
  // jumps between hand-made steps). Transform/opacity/filter only.
  useEffect(() => {
    if (!warp) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) { onWarped?.(); return }

    const DURATION = 1500
    const anims = []
    const panel = panelRef.current
    const content = contentRef.current

    // logo + tagline simply fade
    content?.querySelectorAll('[data-warp-fade]').forEach((el) => {
      anims.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: 'ease-out', fill: 'forwards' }))
    })

    if (panel) {
      // the moving card drops its backdrop blur (expensive to recomposite every frame)
      panel.style.backdropFilter = 'none'
      panel.style.background = 'rgba(14,12,10,0.88)'
      panel.style.willChange = 'transform, opacity, filter'

      const wide = window.innerWidth >= 1024
      const hx = wide ? window.innerWidth * 0.66 : window.innerWidth * 0.5
      const hy = wide ? window.innerHeight * 0.5 : window.innerHeight * 0.19
      const rect = panel.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const R0 = Math.hypot(cx - hx, cy - hy)
      const th0 = Math.atan2(cy - hy, cx - hx)      // angle of the card as seen from the hole
      const SWEEP = -1.25                            // radians of orbit, same sense as the disk
      const th0deg = (th0 * 180) / Math.PI

      // E: 0 -> 1, starts at rest, accelerates smoothly into the plunge
      const E = (u) => u * u * (0.35 + 0.65 * u)
      const frames = []
      const N = 60
      for (let i = 0; i <= N; i++) {
        const u = i / N
        const e = E(u)
        const R = R0 * (1 - e)
        const th = th0 + SWEEP * Math.pow(e, 1.4)    // orbit swings faster as it falls in
        const dx = hx + R * Math.cos(th) - cx
        const dy = hy + R * Math.sin(th) - cy
        const turn = ((th - th0) * 180) / Math.PI     // the card turns with its orbit
        const size = Math.pow(1 - e, 0.75)
        const radial = Math.max(0.002, size * (1 + 2.2 * e * e))      // stretched toward the hole
        const tangential = Math.max(0.002, size * (1 - 0.75 * e))     // squeezed across it
        // heat up near the disk, then redshift and dim at the horizon
        const heat = Math.sin(Math.min(1, e / 0.75) * Math.PI) * 0.9
        const red = Math.max(0, (e - 0.55) / 0.45)
        frames.push({
          offset: u,
          transform:
            `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${turn.toFixed(2)}deg) ` +
            `rotate(${th0deg.toFixed(2)}deg) scale(${radial.toFixed(4)}, ${tangential.toFixed(4)}) rotate(${(-th0deg).toFixed(2)}deg)`,
          filter:
            `drop-shadow(0 0 ${(28 * heat).toFixed(1)}px rgba(255,170,60,${(0.55 * heat).toFixed(2)})) ` +
            `sepia(${(0.25 * heat + red).toFixed(2)}) saturate(${(1 + 2 * red).toFixed(2)}) ` +
            `hue-rotate(${(-38 * red).toFixed(1)}deg) brightness(${(1 + 0.25 * heat - 0.85 * red).toFixed(2)})`,
          opacity: u < 0.88 ? 1 : Math.max(0, 1 - (u - 0.88) / 0.12),
        })
      }
      anims.push(panel.animate(frames, { duration: DURATION, easing: 'linear', fill: 'forwards' }))
    }

    const done = setTimeout(() => onWarped?.(), DURATION + 150)
    return () => { clearTimeout(done); anims.forEach((x) => x.cancel()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warp])

  const onMove = (e) => {
    const el = panelRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - r.left}px`)
    el.style.setProperty('--my', `${e.clientY - r.top}px`)
    el.style.setProperty('--spot', '1')
  }
  const onLeave = () => panelRef.current?.style.setProperty('--spot', '0')

  return (
    <div className="dark relative min-h-dvh overflow-hidden bg-black text-[#F6EBDD] font-['Inter'] [color-scheme:dark] selection:bg-[#FFB347]/30">
      <style>{AUTH_CSS}</style>

      <div className="absolute inset-x-0 top-0 h-[38vh] lg:inset-0 lg:h-auto">
        <BlackHole className="h-full w-full" collapse={warp} />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-black lg:hidden" />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 hidden w-[50%] bg-gradient-to-r from-black/80 via-black/50 to-transparent lg:block" />
      </div>

      <div ref={contentRef} inert={warp} className="relative flex min-h-dvh flex-col px-5 pt-[30vh] pb-8 sm:px-12 lg:pt-0">
        <header data-warp-fade className="hidden items-center pt-10 lg:flex">
          <Brand size={17} />
        </header>

        <main className="flex flex-1 items-center py-6">
          <div
            ref={panelRef}
            onPointerMove={onMove}
            onPointerLeave={onLeave}
            className="auth-panel relative w-full max-w-[440px] rounded-[28px] border border-white/[0.08] bg-[rgba(14,12,10,0.55)] p-7 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-9 lg:ml-[5vw]"
          >
            {mode && <ModeSwitch mode={mode} />}

            <h1 className="font-['Fraunces'] text-[32px] sm:text-[38px] font-normal leading-[1.05] tracking-[-0.02em] text-balance">
              {title}
            </h1>
            {subtitle && <p className="mt-2.5 text-[15px] leading-relaxed text-[#8E8780]">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <p className="mt-7 text-center text-[14px] text-[#8E8780]">{footer}</p>}
          </div>
        </main>

        <p data-warp-fade className="hidden text-[12px] text-[#5E5852] lg:block">Answers with sources, from the live web.</p>
      </div>
    </div>
  )
}

// Sign in / Create account switch; the gold-tinted pill marks the current page.
function ModeSwitch({ mode }) {
  const tab = (to, id, label) => (
    <Link
      to={to}
      aria-current={mode === id ? 'page' : undefined}
      className={`relative z-10 flex-1 rounded-full py-2 text-center text-[13.5px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB347]/50 ${
        mode === id ? 'text-black' : 'text-[#8E8780] hover:text-[#F6EBDD]'
      }`}
    >
      {label}
    </Link>
  )
  return (
    <nav aria-label="Account" className="relative mb-8 flex rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 w-[calc(50%-4px)] rounded-full bg-[#F6EBDD] shadow-[0_4px_16px_-4px_rgba(255,179,71,0.5)] transition-transform duration-300 ease-out ${
          mode === 'register' ? 'translate-x-full' : 'translate-x-0'
        }`}
        style={{ left: 4 }}
      />
      {tab('/login', 'login', 'Sign in')}
      {tab('/register', 'register', 'Create account')}
    </nav>
  )
}

/**
 * Text box with a floating label: the label sits inside the box and glides up
 * when you focus or type. A gold line draws out from the centre on focus.
 * Password fields get a show/hide toggle and a Caps Lock warning.
 */
export function Field({ label, error, hint, type = 'text', icon: Icon, right, className = '', placeholder, onKeyDown, onKeyUp, onBlur, ...props }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const isPassword = type === 'password'
  const checkCaps = (e) => { if (isPassword && e.getModifierState) setCaps(e.getModifierState('CapsLock')) }
  const message = error || (isPassword && caps ? 'Caps Lock is on' : hint)
  const pad = Icon ? 'pl-11' : 'pl-4'

  return (
    <div className={className}>
      {right && <div className="mb-1.5 flex justify-end">{right}</div>}
      <div
        className={`group relative h-[58px] overflow-hidden rounded-2xl border bg-white/[0.035] transition-[border-color,background-color,box-shadow] duration-200
          ${error
            ? 'border-[#FF6B6B]/55 bg-[#FF6B6B]/[0.04]'
            : 'border-white/[0.09] hover:border-white/[0.16] hover:bg-white/[0.05] focus-within:border-[#FFB347]/45 focus-within:bg-white/[0.06] focus-within:shadow-[0_0_0_4px_rgba(255,179,71,0.08)]'}`}
      >
        {Icon && (
          <Icon
            size={17}
            strokeWidth={1.7}
            aria-hidden="true"
            className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 transition-colors duration-200 ${error ? 'text-[#FF8A8A]' : 'text-[#6F6861] group-focus-within:text-[#FFB347]'}`}
          />
        )}
        <input
          id={id}
          type={isPassword && show ? 'text' : type}
          placeholder={placeholder || ' '}
          aria-invalid={!!error}
          aria-describedby={message ? `${id}-msg` : undefined}
          onKeyDown={(e) => { checkCaps(e); onKeyDown?.(e) }}
          onKeyUp={(e) => { checkCaps(e); onKeyUp?.(e) }}
          onBlur={(e) => { setCaps(false); onBlur?.(e) }}
          className={`auth-input peer h-full w-full bg-transparent pt-[18px] text-[15.5px] text-[#F6EBDD] outline-none placeholder:text-transparent focus:placeholder:text-[#5A544E] ${pad} ${isPassword ? 'pr-12' : 'pr-4'}`}
          {...props}
        />
        {/* floating label: centred when empty, small and raised when focused or filled */}
        <label
          htmlFor={id}
          className={`pointer-events-none absolute top-[9px] origin-left text-[12px] font-medium transition-all duration-200 ease-out
            ${Icon ? 'left-11' : 'left-4'}
            ${error ? 'text-[#FF8A8A]' : 'text-[#9C948B] peer-focus:text-[#FFB347]'}
            peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-[15px] peer-placeholder-shown:font-normal
            peer-focus:top-[9px] peer-focus:translate-y-0 peer-focus:text-[12px] peer-focus:font-medium`}
        >
          {label}
        </label>
        {/* focus line */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-5 bottom-0 h-px origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#FFB347] to-transparent transition-transform duration-300 ease-out peer-focus:scale-x-100 ${error ? 'hidden' : ''}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#7D766F] transition-colors hover:bg-white/[0.07] hover:text-[#F6EBDD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB347]/60"
          >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {message && (
        <p
          id={`${id}-msg`}
          aria-live="polite"
          className={`mt-2 pl-1 text-[12.5px] ${error ? 'text-[#FF8A8A]' : caps && isPassword ? 'text-[#FFB347]' : 'text-[#7D766F]'}`}
        >
          {message}
        </p>
      )}
    </div>
  )
}

export function FormAlert({ children, tone = 'error' }) {
  // render nothing unless there is real text (an empty string still counts as a child)
  const hasContent = React.Children.toArray(children).some((c) => (typeof c === 'string' ? c.trim() : !!c))
  if (!hasContent) return null
  const tones = {
    error: 'border-[#FF6B6B]/25 bg-[#FF6B6B]/[0.07] text-[#FFB4B4]',
    info: 'border-[#FFB347]/25 bg-[#FFB347]/[0.07] text-[#FFD9A6]',
  }
  return (
    <div role="alert" className={`mb-6 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[13.5px] leading-relaxed ${tones[tone]}`}>
      <AlertCircle size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export function SubmitButton({ loading, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="auth-btn group relative flex h-[54px] w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-b from-[#FFF4E4] to-[#F1DFC6] text-[15px] font-semibold text-black shadow-[0_10px_30px_-12px_rgba(255,179,71,0.55),inset_0_1px_0_rgba(255,255,255,0.8)] transition-[transform,box-shadow,filter] duration-200 hover:shadow-[0_14px_36px_-10px_rgba(255,179,71,0.75),inset_0_1px_0_rgba(255,255,255,0.8)] hover:brightness-[1.03] active:scale-[0.985] disabled:cursor-wait disabled:opacity-75 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB347]/35"
    >
      <span aria-hidden="true" className="auth-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[120%] bg-gradient-to-r from-transparent via-white/70 to-transparent" />
      {loading && <Loader2 size={17} className="relative animate-spin" />}
      <span className="relative">{children}</span>
    </button>
  )
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
