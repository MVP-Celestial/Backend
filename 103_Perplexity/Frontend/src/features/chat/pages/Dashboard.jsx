import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSelector } from 'react-redux'
import { motion, AnimatePresence, LayoutGroup, MotionConfig } from 'framer-motion'
import StreamingMarkdown from '../components/StreamingMarkdown'
import { useChat } from '../hooks/useChat'
import { getChats, getMessages, getModels, updateChat, deleteChat, setMessageFeedback } from '../service/chat.api'
import ResponseActions from '../components/ResponseActions'
import SourcesPanel from '../components/SourcesPanel'
import ThreadList from '../components/ThreadList'
import ModelPicker from '../components/ModelPicker'
import { useDispatch } from 'react-redux'
import { setCurrentChatId, setLoading, setError } from '../chat.slice'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import LibraryView from '../../explore/pages/LibraryView'
import ImagesView from '../../explore/pages/ImagesView'
import DiscoverView from '../../explore/pages/DiscoverView'
import FinanceView from '../../finance/pages/FinanceView'
import ProfileMenu from '../components/ProfileMenu'
import ThinkingIndicator from '../components/ThinkingIndicator'
import { getSocket } from '../service/chat.socket'
import { MetalFx } from 'metal-fx'
import { VoiceBeam, useMicrophone } from 'voice-glow'
import { useDictation, useReadAloud } from '../hooks/useSpeech'
import { logout } from '../../auth/service/auth.api'
import { setUser } from '../../auth/auth.slice'
import {
  Compass,
  MessagesSquare,
  History,
  FolderKanban,
  Share2,
  Database,
  Headphones,
  Settings2,
  Paperclip,
  ChevronDown,
  Plus,
  ArrowUp,
  PanelLeft,
  Sun,
  Moon,
  Globe,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
} from 'lucide-react'

// --- static content ---------------------------------------------------




// intro shimmer timing (ms) — visible, then fades out
const GLOW_VISIBLE_MS = 2200
const GLOW_FADE_MS = 600

// --- component ----------------------------------------------------------
// Requires Tailwind CSS (JIT / v3+, for arbitrary-value classes like bg-[#423368]).
// Requires `darkMode: 'class'` in tailwind.config.js for the dark: variants below
// to be driven by the toggle rather than the OS setting.
// Add Fraunces + Inter in your index.html <head>, or via @import in your global CSS:
// <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
// then reference them with font-['Fraunces'] / font-['Inter'] as used below, or wire
// them into tailwind.config.js under theme.extend.fontFamily.

// minimum time the thinking orb stays visible before the answer appears
const MIN_THINKING_MS = 2000

// Spring for the prompt -> thread morph (composer docking + prompt heading).
const MORPH_SPRING = { type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }

const newPromptId = () => `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

// shared style for the round/pill controls in the composer
const pillBase =
  'inline-flex h-10 shrink-0 items-center rounded-full text-[14px] text-[#3A3632] dark:text-[#D6D4D0] hover:bg-[#F1EDE6] dark:hover:bg-[#2B2B2D] transition-colors'

const Dashboard = () => {
  const chat = useChat()
  const dispatch = useDispatch()
  const { user } = useSelector((state) => state.auth)
  const { currentChatId, isLoading, error } = useSelector((state) => state.chat)

  const [query, setQuery] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [previousChats, setPreviousChats] = useState([])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [incognito, setIncognito] = useState(false)
  const navigate = useNavigate()
  // arrived from the sign-in warp: fade/zoom the app in out of the black
  const [emerge] = useState(() => !!window.history.state?.usr?.fromWarp)
  useEffect(() => {
    // play it once: a refresh shouldn't replay the entrance
    if (emerge) window.history.replaceState({ ...window.history.state, usr: null }, '')
  }, [emerge])
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  // which page the main area shows; the sidebar stays mounted across all of them
  const view = { '/library': 'library', '/images': 'images', '/discover': 'discover', '/finance': 'finance' }[pathname] || 'chat'

  const handleSignOut = async () => {
    try { await logout() } catch { /* clear local state regardless */ }
    dispatch(setUser(null))
    dispatch(setCurrentChatId(null))
    navigate('/login')
  }
  const [glowPhase, setGlowPhase] = useState('hidden') // 'in' | 'fading' | 'hidden'
  const [dark, setDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  )
  const inputRef = useRef(null)
  // in-flight request: { id, controller } — used for stop, stale-response guards and the orb
  const requestRef = useRef(null)
  const [pendingRequestId, setPendingRequestId] = useState(null)
  // id the NEXT submitted prompt will get. An invisible copy of the draft text in
  // the composer shares this layoutId with the thread heading, so on submit the
  // text "lifts" out of the input and lands as the heading (FLIP).
  const [draftId, setDraftId] = useState(newPromptId)
  // extra server-side context for this thread (e.g. 'finance:IN' adds live market numbers)
  const [threadContext, setThreadContext] = useState(null)
  // which answer's sources are open in the right-hand panel (message id)
  const [sourcesFor, setSourcesFor] = useState(null)

  // --- voice: mic stream drives the glow, Web Speech API does the dictation ---
  const mic = useMicrophone()
  const dictation = useDictation({ onText: (text) => setQuery(text) })
  const readAloud = useReadAloud()
  const voiceActive = dictation.listening

  // Grow the prompt box to fit its text (up to 160px). Runs on every change to
  // the text, so dictated words resize it just like typed ones.
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
    if (voiceActive) el.scrollTop = el.scrollHeight // keep the newest words in view
  }, [query, sidebarOpen, voiceActive])

  // Voice glow style: soft "mobile" glow on phones, pixel "dither" beam on desktop.
  const [isPhone, setIsPhone] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const onChange = (e) => setIsPhone(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const startVoice = async () => {
    readAloud.stop()
    dictation.start(query)
    await mic.start() // only for the glow; dictation works even if this fails
  }
  const stopVoice = () => {
    dictation.stop()
    mic.stop()
  }
  // recognition ended by itself (silence / error): release the mic too
  useEffect(() => {
    if (!dictation.listening && mic.state === 'live') mic.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dictation.listening])
  const scrollRef = useRef(null)
  const bottomRef = useRef(null)

  // Auto-scroll: on send, when the orb appears and when the answer arrives,
  // glide to the newest content (instant if the user prefers reduced motion).
  useEffect(() => {
    if (!messages.length) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' })
    })
  }, [messages.length, pendingRequestId, error])
  const [models, setModels] = useState([])
  const [model, setModel] = useState(() => localStorage.getItem('model') || '')

  // Load the models the backend supports; fall back to its default if the
  // saved choice no longer exists.
  useEffect(() => {
    getModels()
      .then(({ models: list = [], defaultModel }) => {
        setModels(list)
        setModel((saved) => (list.some((m) => m.id === saved) ? saved : defaultModel || list[0]?.id || ''))
      })
      .catch(() => {
        // Server unreachable or outdated: fall back to the server's default model
        // (the server picks it when no model is sent).
        setModels([{ id: '', label: 'Default model' }])
        setModel('')
      })
  }, [])

  useEffect(() => { if (model) localStorage.setItem('model', model) }, [model])
  const fileInputRef = useRef(null)

  const handleFilesSelected = (event) => {
    const selectedFiles = Array.from(event.target.files || [])
    if (selectedFiles.length) {
      setAttachOpen(false)
    }
    event.target.value = ''
  }

  useEffect(() => {
    chat.initializeSocketConnection?.()
    // abort any in-flight request when leaving the dashboard
    return () => requestRef.current?.controller.abort()
  }, [])

  // Cancel the in-flight request (stop button, new thread, switching threads).
  const cancelPending = () => {
    if (!requestRef.current) return
    requestRef.current.controller.abort()
    requestRef.current = null
    setPendingRequestId(null)
    dispatch(setLoading(false))
  }

  useEffect(() => {
    getChats()
      .then((data) => setPreviousChats(data.chats || []))
      .catch(() => setPreviousChats([]))
  }, [])

  const openPreviousChat = async (chatItem) => {
    setThreadContext(null)
    if (view !== 'chat') navigate('/')
    setSourcesFor(null)
    readAloud.stop()
    cancelPending()
    try {
      const data = await getMessages(chatItem._id)
      setMessages((data.messages || []).map((message) => ({
        id: message._id,
        sender: message.sender === 'assistant' ? 'assistant' : 'user',
        content: message.content,
        citations: message.citations || [],
        feedback: message.feedback ?? null,
      })))
      dispatch(setCurrentChatId(chatItem._id))
    } catch {
      // Leave the current conversation visible if history loading fails.
    }
  }

  // pin / rename / archive: update the list right away, undo if the server rejects it
  const handleUpdateChat = async (id, updates) => {
    const before = previousChats.find((c) => c._id === id)
    const apply = (patch) => setPreviousChats((cur) => cur.map((c) => (c._id === id ? { ...c, ...patch } : c)))
    apply(updates)
    try {
      await updateChat(id, updates)
    } catch (err) {
      apply(Object.fromEntries(Object.keys(updates).map((k) => [k, before?.[k]])))
      dispatch(setError(err.response?.data?.message || 'Unable to update thread'))
    }
  }

  const handleDeleteChat = async (id) => {
    try {
      await deleteChat(id)
      setPreviousChats((cur) => cur.filter((c) => c._id !== id))
      if (id === currentChatId) startNewThread()
    } catch (err) {
      dispatch(setError(err.response?.data?.message || 'Unable to delete thread'))
    }
  }

  const startNewThread = () => {
    setThreadContext(null)
    if (view !== 'chat') navigate('/')
    setSourcesFor(null)
    readAloud.stop()
    cancelPending()
    setMessages([])
    setQuery('')
    dispatch(setCurrentChatId(null))
    playIntroGlow()
  }

  // plays the shimmering gradient border once: on dashboard mount, and again
  // whenever a new chat/thread is started, or the theme is toggled
  const glowTimersRef = useRef([])
  const playIntroGlow = () => {
    glowTimersRef.current.forEach(clearTimeout)
    setGlowPhase('in')
    const fadeTimer = setTimeout(() => setGlowPhase('fading'), GLOW_VISIBLE_MS)
    const hideTimer = setTimeout(() => setGlowPhase('hidden'), GLOW_VISIBLE_MS + GLOW_FADE_MS)
    glowTimersRef.current = [fadeTimer, hideTimer]
  }

  useEffect(() => {
    playIntroGlow()
    return () => glowTimersRef.current.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])


  const handleSubmit = async (e, override) => {
    e?.preventDefault?.()
    const trimmed = (override?.text ?? query).trim()
    const context = override ? override.context ?? null : threadContext
    if (!trimmed || isLoading) return
    if (voiceActive) stopVoice()

    const promptId = draftId
    setMessages((current) => [...current, { id: promptId, sender: 'user', content: trimmed }])
    setQuery('')
    setDraftId(newPromptId())

    const startedAt = Date.now()
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const controller = new AbortController()
    requestRef.current = { id: requestId, controller }
    setPendingRequestId(requestId)

    try {
      const data = await chat.handleSendMessage(trimmed, currentChatId, {
        model: model || undefined,
        context: context || undefined,
        socketId: getSocket()?.id,
        requestId,
        signal: controller.signal,
      })
      // Keep the thinking orb on screen for at least MIN_THINKING_MS,
      // even when the answer comes back faster.
      const remaining = MIN_THINKING_MS - (Date.now() - startedAt)
      if (remaining > 0) await new Promise((r) => setTimeout(r, remaining))
      // a newer request / thread switch superseded this one: drop the response
      if (requestRef.current?.id !== requestId) return
      setPreviousChats((current) => [data.chat, ...current.filter((item) => item._id !== data.chat._id)])
      setMessages((current) => [...current, {
        id: data.aiMsg._id || `assistant-${Date.now()}`,
        sender: 'assistant',
        content: data.aiMsg.content,
        citations: data.aiMsg.citations || [],
        feedback: null,
        streaming: true, // reveal progressively; cleared by onStreamDone
      }])
    } catch {
      // Errors are stored in Redux by the hook; cancellations are silent.
      // Either way the user's message stays visible.
    } finally {
      if (requestRef.current?.id === requestId) {
        requestRef.current = null
        setPendingRequestId(null)
      }
    }
  }

  // ---- streaming hooks -------------------------------------------------------
  // To plug in a real token stream: add the assistant message with
  // { content: '', streaming: true }, then append each delta with
  // appendToMessage(id, delta). StreamingMarkdown chases the growing text.
  // eslint-disable-next-line no-unused-vars
  const appendToMessage = (id, delta) =>
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, content: m.content + delta } : m)))

  // like / dislike: update immediately, roll back if the server rejects it
  const handleFeedback = async (id, feedback) => {
    const before = messages.find((m) => m.id === id)?.feedback ?? null
    const apply = (value) => setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, feedback: value } : m)))
    apply(feedback)
    try {
      await setMessageFeedback(id, feedback)
    } catch {
      apply(before)
    }
  }

  const toggleSources = (id) => setSourcesFor((cur) => (cur === id ? null : id))
  const sourcesMessage = sourcesFor && messages.find((m) => m.id === sourcesFor)

  const onStreamDone = (id) =>
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, streaming: false } : m)))

  // Follow the answer while it streams, but only if the reader is already near
  // the bottom (don't yank them back if they scrolled up to re-read).
  const stickToBottom = () => {
    const el = scrollRef.current
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 140) el.scrollTop = el.scrollHeight
  }

  // A question asked on the Finance page arrives as router state: start a fresh
  // thread with it (and keep its market context for follow-ups in that thread).
  const location = useLocation()
  const handledAskRef = useRef(null)
  useEffect(() => {
    const ask = location.state?.ask
    if (view !== 'chat' || !ask?.text || handledAskRef.current === location.key) return
    handledAskRef.current = location.key
    navigate('.', { replace: true, state: null }) // don't resend on refresh
    startNewThread()
    setThreadContext(ask.context || null)
    handleSubmit(null, ask)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, view])

  // Resend the last unanswered prompt (after an error).
  const retryLast = () => {
    const last = messages.at(-1)
    if (last?.sender !== 'user' || isLoading) return
    setMessages((cur) => cur.slice(0, -1))
    dispatch(setError(null))
    handleSubmit(null, { text: last.content, context: threadContext })
  }


  const toggleTheme = (event) => {
    const next = !dark

    // Reduced motion, or a browser without support (Firefox, older Safari):
    // just flip the theme instantly, no circle.
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduceMotion) {
      setDark(next)
      playIntroGlow()
      return
    }

    // Origin point: center of whichever toggle button was clicked
    // (there are two — the rail button and the small-screen header button).
    const rect = event.currentTarget.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    // Stop every ordinary CSS transition (color fades, hover states) from
    // running underneath the reveal — they'd otherwise repaint in parallel
    // with the clip-path animation and cause stutter.
    document.documentElement.classList.add('vt-active')

    const transition = document.startViewTransition(() => {
      // flushSync forces React to commit this state update synchronously,
      // so the DOM is already updated by the time the transition snapshots
      // the "new" state. Without it the reveal can flicker or no-op.
      flushSync(() => setDark(next))
    })

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 600,
          easing: 'cubic-bezier(.16,1,.3,1)', // ease-out-expo: quick start, glides to a stop
          pseudoElement: '::view-transition-new(root)',
        }
      )
    })

    // Re-enable transitions and replay the shimmer only once the circle is
    // fully done, so the two never compete for paint time at once.
    transition.finished.then(() => {
      document.documentElement.classList.remove('vt-active')
      playIntroGlow()
    })
  }

  return (
    <div className={`${dark ? 'dark' : ''} ${emerge ? 'app-emerge' : ''}`}>
      <div className="flex h-screen overflow-hidden bg-[#FAF8F4] dark:bg-[#131314] text-[#1B1B1B] dark:text-[#E8E6E3] font-['Inter']">
        <style>{`
          @keyframes appEmerge {
            from { opacity: 0; transform: scale(1.06); filter: blur(10px) brightness(1.6); }
            to   { opacity: 1; transform: none; filter: none; }
          }
          .app-emerge { animation: appEmerge .8s cubic-bezier(.2,.8,.2,1); background: #000; }
          @media (prefers-reduced-motion: reduce) { .app-emerge { animation: none } }
          @keyframes caretBlink { 0%, 100% { opacity: .55 } 50% { opacity: 0 } }
          .is-streaming > :last-child::after {
            content: ''; display: inline-block; width: .45em; height: 1.05em;
            margin-left: 2px; vertical-align: -0.15em; border-radius: 2px;
            background: currentColor; animation: caretBlink 1s steps(2) infinite;
          }
          @media (prefers-reduced-motion: reduce) { .is-streaming > :last-child::after { animation: none } }
          @keyframes shimmerMove {
            0% { transform: translateX(0%); }
            100% { transform: translateX(-66.6667%); }
          }
          .hide-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
          .hide-scrollbar::-webkit-scrollbar { display: none; }
          .chat-markdown p { margin: 0 0 0.75rem; }
          .chat-markdown p:last-child { margin-bottom: 0; }
          .chat-markdown ul { list-style: disc; margin: 0.5rem 0 0.75rem 1.25rem; }
          .chat-markdown ol { list-style: decimal; margin: 0.5rem 0 0.75rem 1.25rem; }
          .chat-markdown h1, .chat-markdown h2, .chat-markdown h3 { font-weight: 600; margin: 0.75rem 0 0.35rem; }
          .chat-markdown code { background: rgba(127, 127, 127, 0.16); border-radius: 0.25rem; padding: 0.1rem 0.25rem; }
          .chat-markdown pre { overflow-x: auto; background: rgba(127, 127, 127, 0.12); border-radius: 0.5rem; padding: 0.75rem; margin: 0.75rem 0; }
          .chat-markdown pre code { background: transparent; padding: 0; }

          ::view-transition-old(root),
          ::view-transition-new(root) {
            animation: none;
            mix-blend-mode: normal;
          }
          ::view-transition-old(root) { z-index: 1; }
          ::view-transition-new(root) { z-index: 2; }

          /* While a theme view-transition is running, kill every ordinary CSS
             transition (color fades, hover states, etc.) so nothing else is
             competing with the clip-path reveal for paint time. */
          html.vt-active *,
          html.vt-active *::before,
          html.vt-active *::after {
            transition: none !important;
          }
        `}</style>

        <Sidebar
          open={sidebarOpen}
          onOpenChange={setSidebarOpen}
          view={view}
          newsCategory={searchParams.get('c') || 'top'}
          onNewChat={startNewThread}
          chats={previousChats}
          currentChatId={currentChatId}
          onOpenChat={openPreviousChat}
          onUpdateChat={handleUpdateChat}
          onDeleteChat={handleDeleteChat}
          user={user}
          dark={dark}
          onToggleTheme={toggleTheme}
          profileMenu={
            <ProfileMenu
              user={user}
              dark={dark}
              onToggleTheme={toggleTheme}
              incognito={incognito}
              onIncognitoChange={setIncognito}
              onSignOut={handleSignOut}
              placement={sidebarOpen ? 'top' : 'right'}
            />
          }
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {view === 'library' && <LibraryView />}
          {view === 'images' && <ImagesView />}
          {view === 'discover' && <DiscoverView />}
          {view === 'finance' && (
            <FinanceView onAsk={(text, context) => navigate('/', { state: { ask: { text, context } } })} />
          )}
          {view === 'chat' && (
          <>
          {/* top bar */}
          <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-8 py-1">
            <div className="flex items-center gap-2.5">
              {/* small-screen theme toggle, since the rail is hidden below sm */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-pressed={dark}
                className="sm:hidden inline-flex items-center justify-center w-9 h-9 border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#1E1F20] rounded-lg text-[#6B6560] dark:text-[#9AA0A6]"
              >
                {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
              </button>
              <button
                type="button"
                onClick={startNewThread}
                className="sm:hidden inline-flex items-center gap-1.5 border-none bg-[#1B1B1B] dark:bg-[#E8E6E3] hover:bg-[#423368] dark:hover:bg-[#8E7BBE] text-white dark:text-[#131314] rounded-lg px-3.5 py-2 text-[13px] font-medium"
              >
                <Plus size={14} strokeWidth={1.8} />
                New thread
              </button>
            </div>
          </header>

          {/* hero <-> thread. Shared-layout (FLIP) transition: the composer keeps
              layoutId="chat-input-box" and springs from the centre to the bottom
              dock; the submitted prompt flies from the input into the heading. */}
          <MotionConfig reducedMotion="user">
          <LayoutGroup>
          <main className={`relative min-h-0 flex-1 overflow-hidden flex flex-col items-center px-5 pb-3 pt-1 ${messages.length ? 'justify-start' : 'justify-center'}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              {!messages.length && (
                <motion.div
                  key="hero"
                  className="flex flex-col items-center"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -18, filter: 'blur(4px)', transition: { duration: 0.22, ease: 'easeIn' } }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                >
                  <div
                    className="w-8 h-8 rounded-full mb-6"
                    style={{ background: 'radial-gradient(circle at 35% 30%, #B7A9E0, #423368 75%)' }}
                    aria-hidden="true"
                  />
                  <h1 className="mb-8 text-center text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.01em]">
                    What do you want to know?
                  </h1>
                </motion.div>
              )}
            </AnimatePresence>

            {messages.length > 0 && (
              <motion.div
                ref={scrollRef}
                key="thread"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25 }}
                style={{ overflowAnchor: 'none' }}
                className="hide-scrollbar w-full max-w-170 min-h-0 flex-1 overflow-y-auto pt-8 pb-6 mb-4"
              >
                {messages.map((message, i) => (
                  message.sender === 'user' ? (
                    <motion.h2
                      key={message.id}
                      layoutId={`prompt-${message.id}`}
                      layout="position"
                      transition={MORPH_SPRING}
                      className={`ml-auto w-fit max-w-[85%] rounded-2xl border border-[#DDD5EC] dark:border-white/[0.08] bg-[#EFEAF6] dark:bg-[#26232F] px-4 py-3 text-[16px] font-normal leading-relaxed text-[#1B1B1B] dark:text-[#ECEAE5] whitespace-pre-wrap break-words ${i > 0 ? 'mt-10' : ''}`}
                    >
                      {message.content}
                    </motion.h2>
                  ) : (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                      className="mt-5 text-[#1B1B1B] dark:text-[#E8E6E3]"
                    >
                      <StreamingMarkdown
                        text={message.content}
                        animate={!!message.streaming}
                        onProgress={message.streaming ? stickToBottom : undefined}
                        onDone={() => message.streaming && onStreamDone(message.id)}
                        className="chat-markdown text-[15px] leading-7"
                      />
                      {!message.streaming && (
                        <ResponseActions
                          message={message}
                          onFeedback={handleFeedback}
                          onShowSources={toggleSources}
                          sourcesOpen={sourcesFor === message.id}
                          readAloud={readAloud}
                        />
                      )}
                    </motion.div>
                  )
                ))}

                <AnimatePresence>
                  {pendingRequestId && (
                    <motion.div
                      key={pendingRequestId}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0, transition: { delay: 0.18, duration: 0.25 } }}
                      exit={{ opacity: 0, transition: { duration: 0.15 } }}
                      className="mt-5"
                    >
                      <ThinkingIndicator requestId={pendingRequestId} socket={getSocket()} dark={dark} />
                    </motion.div>
                  )}
                </AnimatePresence>

                {error && !pendingRequestId && (
                  <div role="alert" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-3 text-[13.5px] text-[#C62A2F] dark:text-[#FF9592]">
                    <span className="flex-1">{error}</span>
                    {messages.at(-1)?.sender === 'user' && (
                      <button
                        type="button"
                        onClick={retryLast}
                        className="rounded-lg border border-current/30 px-3 py-1 text-[13px] font-medium hover:bg-[#E5484D]/15"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
                <div ref={bottomRef} aria-hidden="true" />
              </motion.div>
            )}

            {/* composer: the shared-layout element that docks to the bottom */}
            <motion.div
              layoutId="chat-input-box"
              layout="position"
              transition={MORPH_SPRING}
              className={`relative w-full max-w-170 shrink-0 rounded-2xl ${
                glowPhase !== 'hidden' ? 'p-0.5 overflow-hidden' : ''
              }`}
            >
              {glowPhase !== 'hidden' && (
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-2xl overflow-hidden transition-opacity ease-out ${
                    glowPhase === 'fading' ? 'opacity-0 duration-600' : 'opacity-100 duration-300'
                  }`}
                >
                  <div
                    className="absolute inset-y-0"
                    style={{
                      left: 0,
                      width: '300%',
                      backgroundImage:
                        'linear-gradient(115deg, #6C5CE7, #4B8BF5, #22C1C3, #F7CB45, #FF6B9D, #6C5CE7)',
                      backgroundSize: '100% 100%',
                      animation: 'shimmerMove 2.5s linear infinite',
                      willChange: 'transform',
                    }}
                  />
                </div>
              )}
              {/* Voice glow lives on a backdrop layer: it draws under its own
                  children, so it can't wrap the (opaque) form directly. The layer
                  carries the bar's background; the form above is transparent. */}
              <VoiceBeam
                stream={mic.stream}
                active={voiceActive || !!pendingRequestId}
                processing={!!pendingRequestId}
                theme={dark ? 'dark' : 'light'}
                colorVariant="colorful"
                key={isPhone ? 'phone' : 'desktop'}
                type={isPhone ? 'mobile' : 'default'}
                look={isPhone ? 'glow' : 'dither'}
                aria-hidden="true"
                className={`!absolute z-0 bg-white dark:bg-[#1C1C1D] ${glowPhase !== 'hidden' ? 'inset-0.5 rounded-[14px]' : 'inset-0 rounded-2xl'}`}
              >
                <div />
              </VoiceBeam>
              <form
                onSubmit={handleSubmit}
                className="relative z-10 rounded-2xl border border-[#E4DED2] dark:border-white/[0.06] bg-transparent px-2 py-2 shadow-[0_1px_2px_rgba(27,27,27,0.04)] dark:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)] transition-colors focus-within:border-[#CFC7DD] dark:focus-within:border-white/[0.12]"
              >
                <div className="flex items-end gap-1">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setAttachOpen((value) => !value)}
                      aria-haspopup="menu"
                      aria-expanded={attachOpen}
                      aria-label="Attach"
                      title="Attach"
                      className={pillBase + ' w-10 justify-center'}
                    >
                      <Plus size={18} strokeWidth={1.8} />
                    </button>

                    {attachOpen && (
                      <div role="menu" className="absolute bottom-[calc(100%+8px)] left-0 z-30 min-w-56 rounded-xl border border-[#3C3F41] bg-[#2B2B2B] p-1 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex w-full items-center justify-between gap-5 rounded-lg px-3 py-2 text-left text-[14px] text-[#F1F1F1] hover:bg-[#414141]"
                        >
                          <span className="flex items-center gap-2">
                            <Paperclip size={16} strokeWidth={1.8} />
                            Add files
                          </span>
                          <span className="text-[10px] text-[#A8A8A8]">Ctrl U</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.txt,.csv,.md"
                    onChange={handleFilesSelected}
                    className="hidden"
                  />

                  <div className="relative flex-1 min-w-0">
                  {query.trim() && (
                    <motion.span
                      layoutId={`prompt-${draftId}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2 right-2 top-2 truncate whitespace-nowrap text-[15.5px] leading-6 text-transparent select-none"
                    >
                      {query.trim()}
                    </motion.span>
                  )}
                  <textarea
                    ref={inputRef}
                    rows={1}
                    placeholder="Ask anything..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSubmit(e)
                      }
                    }}
                    className="block w-full hide-scrollbar border-none outline-none resize-none bg-transparent px-2 py-2 text-[15.5px] leading-6 text-[#1B1B1B] dark:text-[#E8E6E3] placeholder:text-[#9B958C] dark:placeholder:text-[#5F6064] max-h-40"
                  />
                  </div>


                  <ModelPicker
                    models={models}
                    value={model}
                    onChange={setModel}
                    className={pillBase + ' px-2 gap-1 !text-[12px] !text-[#6B6560] dark:!text-[#9AA0A6] disabled:opacity-60'}
                  />

                  <button
                    type="button"
                    onClick={voiceActive ? stopVoice : startVoice}
                    disabled={!dictation.supported}
                    aria-pressed={voiceActive}
                    aria-label={voiceActive ? 'Stop dictation' : 'Dictate'}
                    title={
                      !dictation.supported ? 'Voice input is not supported in this browser'
                        : dictation.error === 'not-allowed' ? 'Microphone permission denied'
                        : voiceActive ? 'Stop dictation' : 'Dictate'
                    }
                    className={pillBase + ' w-10 justify-center disabled:opacity-40 disabled:cursor-default ' + (voiceActive ? 'text-[#E5484D] dark:text-[#FF8589]' : '')}
                  >
                    {dictation.supported ? <Mic size={18} strokeWidth={1.8} /> : <MicOff size={18} strokeWidth={1.8} />}
                  </button>

                  <MetalFx
                    preset="chromatic"
                    variant="circle"
                    theme={dark ? 'dark' : 'light'}
                    innerShadow
                    strength={query.trim() || pendingRequestId ? 1 : 0.55}
                    className="send-metal ml-0.5 shrink-0"
                  >
                    <button
                      type={pendingRequestId ? 'button' : 'submit'}
                      onClick={pendingRequestId ? cancelPending : undefined}
                      disabled={!pendingRequestId && !query.trim()}
                      aria-label={pendingRequestId ? 'Stop generating' : 'Send'}
                      title={pendingRequestId ? 'Stop generating' : 'Send'}
                      className="w-10 h-10 rounded-full flex items-center justify-center bg-[#F4F2EE] dark:bg-[#141415] text-[#1B1B1B] dark:text-white cursor-pointer transition-opacity disabled:cursor-default disabled:opacity-60"
                    >
                      {pendingRequestId
                        ? <Square size={13} strokeWidth={0} fill="currentColor" />
                        : <ArrowUp size={18} strokeWidth={2.2} />}
                    </button>
                  </MetalFx>
                </div>
              </form>
            </motion.div>

            <AnimatePresence>
              {sourcesMessage?.citations?.length > 0 && (
                <SourcesPanel
                  key={sourcesMessage.id}
                  citations={sourcesMessage.citations}
                  onClose={() => setSourcesFor(null)}
                />
              )}
            </AnimatePresence>
          </main>
          </LayoutGroup>
          </MotionConfig>
          </>
          )}
        </div>
      </div>
    </div>
  )
}

export default Dashboard
