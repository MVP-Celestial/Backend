import React, { useEffect, useRef, useState } from 'react'
import {
  Settings,
  CircleArrowUp,
  Glasses,
  Moon,
  Sun,
  Monitor,
  Languages,
  CircleHelp,
  Download,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Check,
  BookOpen,
  Keyboard,
  MessageSquareWarning,
} from 'lucide-react'

const LANGUAGES = ['Default', 'English', 'हिन्दी', 'Español', 'Français', 'Deutsch', '日本語']

const itemCls =
  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[14px] text-[#1B1B1B] dark:text-[#E8E6E3] hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C]'
const subCls = 'text-[12.5px] text-[#6B6560] dark:text-[#9AA0A6]'
const kbdCls = 'ml-auto text-[12px] text-[#9B958C] dark:text-[#80868B]'
const divider = <div className="my-1.5 h-px bg-[#E4DED2] dark:bg-[#3C3F41]" />

function MenuItem({ icon: Icon, label, sub, right, onClick }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={itemCls}>
      <Icon size={17} strokeWidth={1.8} className="shrink-0 self-start mt-0.5" />
      <span className="flex-1 min-w-0">
        <span className="block">{label}</span>
        {sub && <span className={`block ${subCls}`}>{sub}</span>}
      </span>
      {right}
    </button>
  )
}

/**
 * Profile popover opened from the avatar at the bottom of the rail.
 * Props:
 *  - user           { name, username, email }
 *  - dark           current theme boolean
 *  - onToggleTheme  (event) => void  — flips the theme (uses the circular reveal)
 *  - incognito, onIncognitoChange
 *  - onSignOut      () => void
 *  - placement      'right' (collapsed rail) | 'top' (expanded sidebar)
 */
export default function ProfileMenu({
  user,
  dark,
  onToggleTheme,
  incognito,
  onIncognitoChange,
  onSignOut,
  placement = 'right',
}) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('main') // main | appearance | language | help
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('themeMode') || 'system')
  const [language, setLanguage] = useState(() => localStorage.getItem('language') || 'Default')
  const rootRef = useRef(null)

  const initial = (user?.name || user?.username || '?').charAt(0).toUpperCase()

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // global shortcuts: Ctrl+; incognito, Ctrl+Shift+, settings
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key === ';') {
        e.preventDefault()
        onIncognitoChange?.(!incognito)
      } else if (e.shiftKey && (e.key === ',' || e.key === '<')) {
        e.preventDefault()
        setView('main')
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [incognito, onIncognitoChange])

  useEffect(() => { if (!open) setView('main') }, [open])

  const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches

  const chooseTheme = (mode, event) => {
    setThemeMode(mode)
    localStorage.setItem('themeMode', mode)
    const wantDark = mode === 'system' ? systemDark() : mode === 'dark'
    if (wantDark !== dark) onToggleTheme?.(event)
  }

  const chooseLanguage = (lang) => {
    setLanguage(lang)
    localStorage.setItem('language', lang)
    setView('main')
  }

  const appearanceLabel =
    themeMode === 'system' ? `System (${dark ? 'Dark' : 'Light'})` : themeMode === 'dark' ? 'Dark' : 'Light'

  const position =
    placement === 'top' ? 'bottom-[calc(100%+8px)] left-0' : 'bottom-0 left-[calc(100%+12px)]'

  const BackHeader = ({ title }) => (
    <button type="button" onClick={() => setView('main')} className={`${itemCls} font-semibold`}>
      <ChevronLeft size={17} strokeWidth={1.8} />
      {title}
    </button>
  )

  const Option = ({ selected, icon: Icon, label, onClick }) => (
    <button type="button" role="menuitemradio" aria-checked={selected} onClick={onClick} className={itemCls}>
      {Icon && <Icon size={17} strokeWidth={1.8} />}
      <span className="flex-1">{label}</span>
      {selected && <Check size={16} strokeWidth={2} className="text-[#423368] dark:text-[#B7A9E0]" />}
    </button>
  )

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={`w-8 h-8 rounded-full bg-[#423368] text-white text-[13px] font-semibold flex items-center justify-center ring-offset-2 ring-offset-[#FAF8F4] dark:ring-offset-[#131314] ${open ? 'ring-2 ring-[#8E7BBE]' : 'hover:ring-2 hover:ring-[#8E7BBE]/60'}`}
      >
        {initial}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${position} z-50 w-[300px] rounded-2xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#1E1F20] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.28)]`}
        >
          {view === 'main' && (
            <>
              <button type="button" className={`${itemCls} py-2.5`} onClick={() => setOpen(false)}>
                <span className="w-10 h-10 shrink-0 rounded-full bg-[#423368] text-white text-[15px] font-semibold flex items-center justify-center">
                  {initial}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-[15px] font-medium">{user?.username || user?.name || 'Guest'}</span>
                  <span className={`block truncate ${subCls}`}>{user?.email || ''}</span>
                </span>
                <ChevronRight size={16} className="text-[#9B958C]" />
              </button>

              {divider}
              <MenuItem icon={Settings} label="All settings" right={<span className={kbdCls}>Shift+Ctrl+,</span>} onClick={() => setOpen(false)} />
              <MenuItem icon={CircleArrowUp} label="Upgrade plan" onClick={() => setOpen(false)} />

              {divider}
              <MenuItem
                icon={Glasses}
                label="Incognito"
                onClick={() => onIncognitoChange?.(!incognito)}
                right={
                  <span className="ml-auto flex items-center gap-2.5">
                    <span className={kbdCls}>Ctrl+;</span>
                    <span
                      role="switch"
                      aria-checked={incognito}
                      className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${incognito ? 'bg-[#423368] dark:bg-[#8E7BBE] justify-end' : 'bg-[#E4DED2] dark:bg-[#3C3F41] justify-start'}`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white block" />
                    </span>
                  </span>
                }
              />
              <MenuItem
                icon={dark ? Moon : Sun}
                label="Appearance"
                sub={appearanceLabel}
                onClick={() => setView('appearance')}
                right={<ChevronRight size={16} className="text-[#9B958C]" />}
              />
              <MenuItem
                icon={Languages}
                label="Language"
                sub={language}
                onClick={() => setView('language')}
                right={<ChevronRight size={16} className="text-[#9B958C]" />}
              />

              {divider}
              <MenuItem icon={CircleHelp} label="Help" onClick={() => setView('help')} right={<ChevronRight size={16} className="text-[#9B958C]" />} />
              <MenuItem icon={Download} label="Install apps" onClick={() => setOpen(false)} />

              {divider}
              <MenuItem icon={LogOut} label="Sign out" onClick={() => { setOpen(false); onSignOut?.() }} />
            </>
          )}

          {view === 'appearance' && (
            <>
              <BackHeader title="Appearance" />
              {divider}
              <Option icon={Monitor} label="System" selected={themeMode === 'system'} onClick={(e) => chooseTheme('system', e)} />
              <Option icon={Sun} label="Light" selected={themeMode === 'light'} onClick={(e) => chooseTheme('light', e)} />
              <Option icon={Moon} label="Dark" selected={themeMode === 'dark'} onClick={(e) => chooseTheme('dark', e)} />
            </>
          )}

          {view === 'language' && (
            <>
              <BackHeader title="Language" />
              {divider}
              {LANGUAGES.map((l) => (
                <Option key={l} label={l} selected={language === l} onClick={() => chooseLanguage(l)} />
              ))}
            </>
          )}

          {view === 'help' && (
            <>
              <BackHeader title="Help" />
              {divider}
              <MenuItem icon={BookOpen} label="Help center" onClick={() => setOpen(false)} />
              <MenuItem icon={Keyboard} label="Keyboard shortcuts" onClick={() => setOpen(false)} />
              <MenuItem icon={MessageSquareWarning} label="Report a problem" onClick={() => setOpen(false)} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
