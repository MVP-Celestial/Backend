import React, { useEffect, useRef, useState } from 'react'
import { Archive, ArchiveRestore, ChevronRight, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'

const MENU_WIDTH = 192
const MENU_HEIGHT = 176

/**
 * Sidebar thread list with a per-thread "…" menu: pin, rename, archive, delete.
 * While the menu is open: P = pin, R = rename, A = archive, Esc = close.
 */
export default function ThreadList({ chats, currentChatId, onOpen, onUpdate, onDelete }) {
  const [menu, setMenu] = useState(null) // { id, top, left }
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(null) // { id, title }
  const [showArchived, setShowArchived] = useState(false)
  const menuRef = useRef(null)
  const skipSaveRef = useRef(false)

  const archived = chats.filter((c) => c.status === 'archived')
  const active = chats.filter((c) => c.status !== 'archived')
  const pinned = active.filter((c) => c.pinned)
  const recent = active.filter((c) => !c.pinned)
  const menuChat = menu && chats.find((c) => c._id === menu.id)

  const closeMenu = () => {
    setMenu(null)
    setConfirmDelete(false)
  }

  const openMenu = (event, id) => {
    if (menu?.id === id) return closeMenu()
    const rect = event.currentTarget.getBoundingClientRect()
    // fixed positioning so the scrolling list can't clip the menu
    const below = rect.bottom + 6
    setConfirmDelete(false)
    setMenu({
      id,
      top: below + MENU_HEIGHT > window.innerHeight ? rect.top - MENU_HEIGHT - 6 : below,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8)),
    })
  }

  const togglePin = (c) => { closeMenu(); onUpdate(c._id, { pinned: !c.pinned }) }
  const startRename = (c) => { closeMenu(); skipSaveRef.current = false; setEditing({ id: c._id, title: c.title }) }
  const toggleArchive = (c) => {
    closeMenu()
    onUpdate(c._id, c.status === 'archived' ? { status: 'active' } : { status: 'archived', pinned: false })
  }
  const remove = (c) => {
    if (!confirmDelete) return setConfirmDelete(true)
    closeMenu()
    onDelete(c._id)
  }

  const finishRename = () => {
    if (!editing) return
    const title = editing.title.trim()
    const original = chats.find((c) => c._id === editing.id)?.title
    if (!skipSaveRef.current && title && title !== original) onUpdate(editing.id, { title })
    setEditing(null)
  }

  useEffect(() => {
    if (!menu) return
    const onDown = (e) => {
      // the "…" button toggles the menu itself
      if (!menuRef.current?.contains(e.target) && !e.target.closest('[data-thread-menu-trigger]')) closeMenu()
    }
    const onKey = (e) => {
      if (e.key === 'Escape') return closeMenu()
      if (!menuChat || e.ctrlKey || e.metaKey || e.altKey) return
      const action = { p: togglePin, r: startRename, a: toggleArchive }[e.key.toLowerCase()]
      if (action) {
        e.preventDefault()
        action(menuChat)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', closeMenu)
    window.addEventListener('scroll', closeMenu, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', closeMenu)
      window.removeEventListener('scroll', closeMenu, true)
    }
  })

  const renderRow = (c) => {
    const isCurrent = c._id === currentChatId
    const isMenuOpen = menu?.id === c._id

    if (editing?.id === c._id) {
      return (
        <input
          key={c._id}
          autoFocus
          value={editing.title}
          maxLength={160}
          aria-label="Thread name"
          onFocus={(e) => e.target.select()}
          onChange={(e) => setEditing({ id: c._id, title: e.target.value })}
          onBlur={finishRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') { skipSaveRef.current = true; e.currentTarget.blur() }
          }}
          className="w-full rounded-lg border border-[#8E7BBE] bg-white dark:bg-[#1E1F20] px-3 py-1.5 text-[13px] outline-none"
        />
      )
    }

    return (
      <div
        key={c._id}
        className={`group flex items-center rounded-lg pr-1 transition-colors hover:bg-[#EFEAF6] dark:hover:bg-[#2A2438] ${isCurrent || isMenuOpen ? 'bg-[#EFEAF6] dark:bg-[#2A2438]' : ''}`}
      >
        <button
          type="button"
          onClick={() => onOpen(c)}
          title={c.title}
          aria-current={isCurrent ? 'page' : undefined}
          className={`min-w-0 flex-1 truncate px-3 py-2 text-left text-[13px] group-hover:text-[#423368] dark:group-hover:text-[#B7A9E0] ${isCurrent ? 'text-[#423368] dark:text-[#B7A9E0]' : 'text-[#6B6560] dark:text-[#B8B4AE]'}`}
        >
          {c.title}
        </button>

        <div className={`shrink-0 items-center group-hover:flex group-focus-within:flex [@media(hover:none)]:flex ${isMenuOpen ? 'flex' : 'hidden'}`}>
          {c.status !== 'archived' && (
            <button
              type="button"
              onClick={() => togglePin(c)}
              aria-label={c.pinned ? 'Unpin' : 'Pin'}
              title={c.pinned ? 'Unpin' : 'Pin'}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[#6B6560] dark:text-[#9AA0A6] hover:text-[#1B1B1B] dark:hover:text-white"
            >
              {c.pinned ? <PinOff size={14} strokeWidth={1.8} /> : <Pin size={14} strokeWidth={1.8} />}
            </button>
          )}
          <button
            type="button"
            data-thread-menu-trigger
            onClick={(e) => openMenu(e, c._id)}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            aria-label="Thread options"
            title="Options"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#6B6560] dark:text-[#9AA0A6] hover:text-[#1B1B1B] dark:hover:text-white"
          >
            <MoreHorizontal size={16} strokeWidth={2} />
          </button>
        </div>
      </div>
    )
  }

  const heading = (text) => (
    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#9B958C] dark:text-[#6B6560]">{text}</p>
  )

  const itemCls =
    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13.5px] hover:bg-[#F1EDE6] dark:hover:bg-[#414141]'
  const keyHint = (k) => <span className="ml-auto text-[11px] text-[#9B958C] dark:text-[#A8A8A8]">{k}</span>

  return (
    <div className="hide-scrollbar w-full flex-1 overflow-y-auto space-y-0.5">
      {!active.length && <p className="px-2 text-[12px] text-[#9B958C]">No previous chats yet.</p>}
      {pinned.length > 0 && <>{heading('Pinned')}{pinned.map(renderRow)}</>}
      {recent.length > 0 && <>{pinned.length > 0 && heading('Recent')}{recent.map(renderRow)}</>}

      {archived.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="mt-3 flex w-full items-center gap-1.5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#9B958C] dark:text-[#6B6560] hover:text-[#6B6560] dark:hover:text-[#9AA0A6]"
          >
            <ChevronRight size={12} className={`transition-transform ${showArchived ? 'rotate-90' : ''}`} />
            Archived ({archived.length})
          </button>
          {showArchived && archived.map(renderRow)}
        </>
      )}

      {menuChat && (
        <div
          ref={menuRef}
          role="menu"
          style={{ top: menu.top, left: menu.left, width: MENU_WIDTH }}
          className="fixed z-50 rounded-xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#2B2B2B] p-1.5 text-[#1B1B1B] dark:text-[#E8E6E3] shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
        >
          {menuChat.status !== 'archived' && (
            <button type="button" role="menuitem" onClick={() => togglePin(menuChat)} className={itemCls}>
              {menuChat.pinned ? <PinOff size={15} /> : <Pin size={15} />}
              {menuChat.pinned ? 'Unpin' : 'Pin'}
              {keyHint('P')}
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => startRename(menuChat)} className={itemCls}>
            <Pencil size={15} /> Rename {keyHint('R')}
          </button>
          <button type="button" role="menuitem" onClick={() => toggleArchive(menuChat)} className={itemCls}>
            {menuChat.status === 'archived' ? <ArchiveRestore size={15} /> : <Archive size={15} />}
            {menuChat.status === 'archived' ? 'Unarchive' : 'Archive'}
            {keyHint('A')}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => remove(menuChat)}
            className={`${itemCls} text-[#D93036] dark:text-[#FF7B7F] ${confirmDelete ? 'bg-[#E5484D]/15' : ''}`}
          >
            <Trash2 size={15} /> {confirmDelete ? 'Click to confirm' : 'Delete'}
          </button>
        </div>
      )}
    </div>
  )
}
