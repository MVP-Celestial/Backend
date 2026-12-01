import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronDown, ChevronRight, Ellipsis, ImageIcon, Library, Moon, Newspaper, PanelLeft, Plus, Search, Sun, TrendingUp, X,
} from 'lucide-react'
import ThreadList from './ThreadList'
import { BrandMark, Wordmark } from '../../shared/Brand'
import { NEWS_TABS } from '../../explore/constants'

const APP_NAME = 'Lumine'

const rowCls = (active) =>
  `flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[14.5px] transition-colors ${
    active
      ? 'bg-[#EAE5DC] text-[#1B1B1B] dark:bg-[#26262A] dark:text-[#ECEAE5]'
      : 'text-[#3A3632] dark:text-[#D6D4D0] hover:bg-[#EAE5DC]/70 dark:hover:bg-[#232326]'
  }`

const iconBtn =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B6560] dark:text-[#9AA0A6] hover:bg-[#EAE5DC] dark:hover:bg-[#26262A] hover:text-[#1B1B1B] dark:hover:text-white transition-colors'

function Logo({ withName }) {
  return (
    <span className="flex items-center gap-2">
      <BrandMark size={28} />
      {withName && <Wordmark size={19} />}
    </span>
  )
}

/**
 * Lumine sidebar.
 * Open:      logo · search · collapse / New Chat, Library, Images, More / Sessions / profile.
 * Collapsed: a narrow icon rail with the same destinations.
 */
export default function Sidebar({
  open, onOpenChange, view, newsCategory,
  onNewChat,
  chats, currentChatId, onOpenChat, onUpdateChat, onDeleteChat,
  user, dark, onToggleTheme, profileMenu,
}) {
  const navigate = useNavigate()
  const [hoverLogo, setHoverLogo] = useState(false)
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [more, setMore] = useState(null) // { top, left } of the More popover
  const moreRef = useRef(null)
  const searchRef = useRef(null)
  // sessions list expanded / collapsed (remembered in this browser)
  const [sessionsOpen, setSessionsOpen] = useState(() => localStorage.getItem('sidebar:sessions') !== 'closed')
  useEffect(() => { localStorage.setItem('sidebar:sessions', sessionsOpen ? 'open' : 'closed') }, [sessionsOpen])

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return q ? chats.filter((c) => c.title?.toLowerCase().includes(q)) : chats
  }, [chats, filter])

  const openMore = (e) => {
    if (more) return setMore(null)
    const r = e.currentTarget.getBoundingClientRect()
    setMore({ top: Math.min(r.top, window.innerHeight - 240), left: r.right + 8 })
  }

  useEffect(() => {
    if (!more) return
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (e.type === 'mousedown' && (moreRef.current?.contains(e.target) || e.target.closest('[data-more-trigger]'))) return
      setMore(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
      window.removeEventListener('resize', close)
    }
  }, [more])

  const toggleSearch = () => {
    if (!open) onOpenChange(true)
    if (!searching) setSessionsOpen(true) // searching always shows the list
    setSearching((v) => !v)
    if (searching) setFilter('')
    else requestAnimationFrame(() => searchRef.current?.focus())
  }

  const NAV = [
    { id: 'chat', label: 'New Chat', icon: Plus, onClick: onNewChat },
    { id: 'library', label: 'Library', icon: Library, onClick: () => navigate('/library') },
    { id: 'images', label: 'Images', icon: ImageIcon, onClick: () => navigate('/images') },
    { id: 'finance', label: 'Finance', icon: TrendingUp, onClick: () => navigate('/finance') },
  ]

  return (
    <aside
      className={`hidden sm:flex h-full shrink-0 flex-col border-r border-[#E4DED2] dark:border-[#232326] bg-[#F3F0EA] dark:bg-[#18181A] transition-[width] duration-200 ${open ? 'w-64' : 'w-[60px]'}`}
      aria-label="Sidebar"
    >
      {/* header */}
      {open ? (
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <Logo withName />
          <div className="flex items-center gap-0.5">
            <button type="button" onClick={toggleSearch} aria-label="Search sessions" title="Search sessions" aria-pressed={searching} className={iconBtn}>
              <Search size={17} strokeWidth={1.8} />
            </button>
            <button type="button" onClick={() => onOpenChange(false)} aria-label="Collapse sidebar" title="Collapse sidebar" className={iconBtn}>
              <PanelLeft size={17} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-center pt-4 pb-3">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            onMouseEnter={() => setHoverLogo(true)}
            onMouseLeave={() => setHoverLogo(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className={`${iconBtn} h-9 w-9`}
          >
            {hoverLogo ? <PanelLeft size={17} strokeWidth={1.8} /> : <Logo />}
          </button>
        </div>
      )}

      {/* primary nav */}
      <nav className={`flex flex-col gap-0.5 ${open ? 'px-2' : 'items-center px-1.5'}`}>
        {NAV.map(({ id, label, icon: Icon, onClick }) => (
          open ? (
            <button key={id} type="button" onClick={onClick} className={rowCls(view === id && id !== 'chat')}>
              <Icon size={18} strokeWidth={1.8} /> {label}
            </button>
          ) : (
            <button key={id} type="button" onClick={onClick} aria-label={label} title={label} className={`${iconBtn} h-10 w-10 ${view === id && id !== 'chat' ? 'bg-[#EAE5DC] dark:bg-[#26262A] text-[#1B1B1B] dark:text-white' : ''}`}>
              <Icon size={18} strokeWidth={1.8} />
            </button>
          )
        ))}
        <button
          type="button"
          data-more-trigger
          onClick={openMore}
          aria-haspopup="menu"
          aria-expanded={!!more}
          aria-label="More"
          title={open ? undefined : 'More'}
          className={open ? rowCls(view === 'discover' || !!more) : `${iconBtn} h-10 w-10 ${view === 'discover' ? 'bg-[#EAE5DC] dark:bg-[#26262A] text-[#1B1B1B] dark:text-white' : ''}`}
        >
          <Ellipsis size={18} strokeWidth={1.8} />
          {open && <>More<ChevronRight size={15} className="ml-auto text-[#9B958C]" /></>}
        </button>
      </nav>

      {/* sessions */}
      {open ? (
        <div className="mt-6 flex min-h-0 flex-1 flex-col px-2">
          <button
            type="button"
            onClick={() => setSessionsOpen((v) => !v)}
            aria-expanded={sessionsOpen}
            aria-controls="sidebar-sessions"
            title={sessionsOpen ? 'Hide sessions' : 'Show sessions'}
            className="mb-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] text-[#6B6560] dark:text-[#80868B] transition-colors hover:bg-[#EAE5DC]/70 dark:hover:bg-[#232326] hover:text-[#1B1B1B] dark:hover:text-[#ECEAE5]"
          >
            Sessions
            <ChevronDown size={15} strokeWidth={1.8} className={`transition-transform duration-300 ${sessionsOpen ? '' : '-rotate-90'}`} />
          </button>

          {/* grid-rows 1fr -> 0fr animates the height; `inert` keeps hidden rows out of tab order */}
          <div
            id="sidebar-sessions"
            inert={!sessionsOpen}
            className={`grid min-h-0 transition-[grid-template-rows,opacity] duration-300 ease-out ${
              sessionsOpen ? 'flex-1 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
          >
          <div className="flex min-h-0 flex-col overflow-hidden">
          {searching && (
            <label className="mx-0.5 mb-2 flex items-center gap-2 rounded-lg border border-[#E4DED2] dark:border-[#2E3033] bg-white dark:bg-[#1E1F20] px-2.5 py-1.5">
              <Search size={14} className="shrink-0 text-[#9B958C]" />
              <input
                ref={searchRef}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { setFilter(''); setSearching(false) } }}
                placeholder="Search sessions"
                className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#9B958C]"
              />
              {filter && (
                <button type="button" onClick={() => setFilter('')} aria-label="Clear search" className="text-[#9B958C] hover:text-[#1B1B1B] dark:hover:text-white">
                  <X size={14} />
                </button>
              )}
            </label>
          )}
          {filter && !filtered.length ? (
            <p className="px-2.5 text-[13px] text-[#9B958C]">No sessions match “{filter}”.</p>
          ) : (
            <ThreadList
              chats={filtered}
              currentChatId={view === 'chat' ? currentChatId : null}
              onOpen={onOpenChat}
              onUpdate={onUpdateChat}
              onDelete={onDeleteChat}
            />
          )}
          </div>
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* footer: profile + theme */}
      <div className={`flex items-center border-t border-[#E4DED2] dark:border-[#232326] py-3 ${open ? 'gap-2.5 px-4' : 'flex-col gap-2 px-1.5'}`}>
        {profileMenu}
        {open && <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{user?.name || user?.username || 'Guest'}</span>}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={dark ? 'Light mode' : 'Dark mode'}
          aria-pressed={dark}
          className={iconBtn}
        >
          {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
        </button>
      </div>

      {/* More popover: news feeds */}
      {more && (
        <div
          ref={moreRef}
          role="menu"
          style={{ top: more.top, left: more.left }}
          className="fixed z-50 w-56 rounded-xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#232325] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
        >
          <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#9B958C] dark:text-[#6B6560]">Discover</p>
          {NEWS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitem"
              onClick={() => { setMore(null); navigate(`/discover?c=${t.id}`) }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[14px] hover:bg-[#F1EDE6] dark:hover:bg-[#2F2F31]"
            >
              <Newspaper size={15} strokeWidth={1.8} className="text-[#9B958C]" />
              <span className="flex-1">{t.label}</span>
              {view === 'discover' && newsCategory === t.id && <span className="h-1.5 w-1.5 rounded-full bg-[#8E7BBE]" />}
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}
