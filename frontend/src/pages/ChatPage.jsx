import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Circle, LockKeyhole, Pin, PinOff, Search, Send } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PERMISSION } from '../auth/permissions'
import { isSupabaseConfigured } from '../services/supabaseClient'
import {
  addInternalNote,
  assignConversation,
  createConversation,
  listConversations,
  listInternalNotes,
  listMessages,
  listStoreStaff,
  markMessageRead,
  pinConversation,
  pinMessage,
  sendMessage,
  setConversationStatus,
  subscribeMessages,
} from '../services/chatService'

const formatTime = (value) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))

function mergeMessage(messages, incoming) {
  const index = messages.findIndex((message) => message.id === incoming.id)
  if (index === -1) return [...messages, incoming].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  const next = [...messages]
  next[index] = { ...next[index], ...incoming }
  return next
}

export default function ChatPage({ customerView = false }) {
  const auth = useAuth()
  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [messages, setMessages] = useState([])
  const [notes, setNotes] = useState([])
  const [staff, setStaff] = useState([])
  const [draft, setDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState('CONNECTING')

  const canReply = customerView
    ? auth.hasPermission(PERMISSION.chatSend)
    : auth.hasPermission(PERMISSION.chatReply)
  const canPin = !customerView && auth.hasPermission(PERMISSION.chatPin)
  const canPinMessage = !customerView && auth.hasPermission(PERMISSION.chatMessagePin)
  const canAssign = !customerView && auth.hasPermission(PERMISSION.chatAssign)
  const canClose = !customerView && auth.hasPermission(PERMISSION.chatClose)
  const canAddNote = !customerView && auth.hasPermission(PERMISSION.chatNoteCreate)
  const activeConversation = conversations.find((conversation) => conversation.id === selectedId) || null

  const refreshConversations = useCallback(async () => {
    if (!isSupabaseConfigured || auth.status !== 'authenticated') {
      setLoading(false)
      return
    }
    try {
      const items = await listConversations()
      setConversations(items)
      if (!selectedId && items.length) setSelectedId(items[0].id)
      if (selectedId && !items.some((item) => item.id === selectedId)) setSelectedId(items[0]?.id || '')
      setError('')
    } catch {
      setError('Không thể tải hội thoại. Kiểm tra migration, quyền truy cập và kết nối Supabase.')
    } finally {
      setLoading(false)
    }
  }, [auth.status, selectedId])

  useEffect(() => { void refreshConversations() }, [refreshConversations])

  useEffect(() => {
    if (!selectedId || !isSupabaseConfigured) {
      setMessages([])
      setNotes([])
      return undefined
    }
    let active = true
    const syncMessages = async () => {
      try {
        const items = await listMessages(selectedId)
        if (!active) return
        setMessages(items)
        const latestIncoming = [...items].reverse().find((message) => message.sender_id !== auth.user?.id)
        if (latestIncoming && auth.user?.id) void markMessageRead(latestIncoming.id, auth.user.id).catch(() => {})
      } catch {
        if (active) setError('Không thể tải tin nhắn của hội thoại này.')
      }
    }
    void syncMessages()
    const unsubscribe = subscribeMessages(selectedId, (message) => {
      if (!active) return
      setMessages((current) => mergeMessage(current, message))
      if (message.sender_id !== auth.user?.id && auth.user?.id) void markMessageRead(message.id, auth.user.id).catch(() => {})
      void refreshConversations()
    }, (status) => {
      if (!active) return
      setRealtimeStatus(status)
      if (status === 'SUBSCRIBED') void syncMessages()
    })

    if (canAddNote) {
      void listInternalNotes(selectedId).then((items) => { if (active) setNotes(items) }).catch(() => {
        if (active) setError('Không thể tải ghi chú nội bộ.')
      })
    } else setNotes([])

    return () => {
      active = false
      unsubscribe()
    }
  }, [auth.user?.id, canAddNote, refreshConversations, selectedId])

  useEffect(() => {
    if (!canAssign || !auth.storeId) {
      setStaff([])
      return undefined
    }
    let active = true
    void listStoreStaff(auth.storeId).then((items) => { if (active) setStaff(items) }).catch(() => {
      if (active) setNotice('Không tải được danh sách nhân viên để phân công.')
    })
    return () => { active = false }
  }, [auth.storeId, canAssign])

  const visibleConversations = useMemo(() => conversations.filter((conversation) => {
    if (!search.trim()) return true
    const latest = conversation.latestMessage?.body || ''
    const identity = customerView ? 'cửa hàng' : conversation.customer_id
    return `${latest} ${identity} ${conversation.status}`.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))
  }), [conversations, customerView, search])

  const submitMessage = async (event) => {
    event.preventDefault()
    const body = draft.trim()
    if (!body || body.length > 5000) return
    setSending(true)
    setError('')
    setNotice('')
    try {
      if (customerView && !activeConversation) {
        const newId = await createConversation(body)
        setDraft('')
        setSelectedId(newId)
        await refreshConversations()
      } else if (activeConversation && canReply && (customerView ? activeConversation.status === 'OPEN' : true)) {
        const message = await sendMessage(activeConversation.id, auth.user.id, body)
        setMessages((current) => mergeMessage(current, message))
        setDraft('')
        void refreshConversations()
      }
    } catch {
      setError('Không thể gửi tin nhắn. Kiểm tra quyền truy cập và kết nối rồi thử lại.')
    } finally {
      setSending(false)
    }
  }

  const submitNote = async (event) => {
    event.preventDefault()
    if (!activeConversation || !noteDraft.trim()) return
    setSending(true)
    setError('')
    try {
      await addInternalNote(activeConversation.id, auth.user.id, noteDraft)
      setNotes(await listInternalNotes(activeConversation.id))
      setNoteDraft('')
      setNotice('Đã lưu ghi chú nội bộ.')
    } catch {
      setError('Không thể lưu ghi chú nội bộ.')
    } finally {
      setSending(false)
    }
  }

  const runConversationAction = async (action, successMessage) => {
    if (!activeConversation) return
    setError('')
    try {
      await action()
      await refreshConversations()
      setNotice(successMessage)
    } catch {
      setError('Thao tác không thành công. Máy chủ đã từ chối hoặc kết nối bị gián đoạn.')
    }
  }

  return (
    <section className="workspace-page chat-page">
      <span className="workspace-kicker">{customerView ? 'Hỗ trợ khách hàng' : 'Hộp thư cửa hàng'}</span>
      <h1>{customerView ? 'Tin nhắn với cửa hàng' : 'Hội thoại khách hàng'}</h1>
      <p className="workspace-lead">Tin nhắn được lưu trong database. Realtime kiểm tra quyền của từng người tham gia ở phía Supabase.</p>
      {error && <p className="workspace-form__status is-error" role="alert">{error}</p>}
      {notice && <p className="workspace-form__status is-success" role="status">{notice}</p>}
      {!isSupabaseConfigured && <p className="workspace-notice">Cần cấu hình Supabase để sử dụng chat.</p>}

      <div className="chat-layout">
        <aside className="chat-conversations" aria-label="Danh sách hội thoại">
          <label className="chat-search"><Search size={16} aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm hội thoại được phép xem" /></label>
          {loading ? <p className="chat-empty">Đang tải hội thoại...</p> : visibleConversations.length ? visibleConversations.map((conversation) => (
            <button type="button" key={conversation.id} className={`chat-conversation ${selectedId === conversation.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(conversation.id)}>
              <span className="chat-conversation__top"><strong>{customerView ? 'T-clothes' : `Khách ${conversation.customer_id.slice(0, 8)}`}</strong>{conversation.is_pinned && <Pin size={14} aria-label="Đã ghim" />}</span>
              <span className="chat-conversation__preview">{conversation.latestMessage?.body || 'Chưa có tin nhắn'}</span>
              <span className="chat-conversation__meta">{conversation.status === 'OPEN' ? 'Đang mở' : 'Đã xử lý'} · {formatTime(conversation.updated_at)}</span>
            </button>
          )) : <p className="chat-empty">{customerView ? 'Bạn chưa có hội thoại. Gửi lời nhắn để bắt đầu.' : 'Chưa có hội thoại trong phạm vi được phân công.'}</p>}
          {!customerView && realtimeStatus !== 'SUBSCRIBED' && <p className="chat-connection" role="status"><Circle size={9} /> Đang kết nối realtime...</p>}
        </aside>

        <section className="chat-thread" aria-label="Nội dung hội thoại">
          {activeConversation ? <>
            <header className="chat-thread__header">
              <div><strong>{customerView ? 'T-clothes · Hỗ trợ' : `Hội thoại ${activeConversation.id.slice(0, 8)}`}</strong><span>{activeConversation.status === 'OPEN' ? 'Đang mở' : 'Đã xử lý'} · {realtimeStatus === 'SUBSCRIBED' ? 'Đang trực tuyến' : 'Đang kết nối lại'}</span></div>
              <div className="chat-thread__actions">
                {canPin && <button type="button" className="chat-action" onClick={() => void runConversationAction(() => pinConversation(activeConversation.id, !activeConversation.is_pinned), activeConversation.is_pinned ? 'Đã bỏ ghim.' : 'Đã ghim hội thoại.')} aria-label={activeConversation.is_pinned ? 'Bỏ ghim hội thoại' : 'Ghim hội thoại'}>{activeConversation.is_pinned ? <PinOff size={17} /> : <Pin size={17} />}</button>}
                {canClose && <button type="button" className="button button--outline chat-close-button" onClick={() => void runConversationAction(() => setConversationStatus(activeConversation.id, activeConversation.status === 'OPEN' ? 'CLOSED' : 'OPEN'), activeConversation.status === 'OPEN' ? 'Đã đánh dấu hội thoại hoàn tất.' : 'Đã mở lại hội thoại.')}>{activeConversation.status === 'OPEN' ? 'Đánh dấu hoàn tất' : 'Mở lại'}</button>}
              </div>
            </header>

            {canAssign && <div className="chat-assignment"><label htmlFor="chat-assignee">Nhân viên phụ trách</label><select id="chat-assignee" value={activeConversation.assigned_staff_id || ''} onChange={(event) => event.target.value && void runConversationAction(() => assignConversation(activeConversation.id, event.target.value), 'Đã cập nhật người phụ trách.')}><option value="">Chưa phân công</option>{staff.map((person) => <option key={person.staff_id} value={person.staff_id}>{person.full_name || person.email}</option>)}</select></div>}

            <div className="chat-message-list" aria-live="polite" aria-relevant="additions text">
              {messages.map((message) => {
                const own = message.sender_id === auth.user?.id
                return <article key={message.id} className={`chat-message ${own ? 'is-own' : ''}`}>
                  {!own && <span className="chat-message__sender">{customerView ? 'T-clothes' : 'Khách hàng'}</span>}
                  <div className="chat-message__bubble"><p>{message.body}</p><span>{formatTime(message.created_at)}{message.is_pinned ? ' · Đã ghim' : ''}</span></div>
                  {canPinMessage && <button type="button" className="chat-pin-message" onClick={() => void runConversationAction(() => pinMessage(message.id, !message.is_pinned), message.is_pinned ? 'Đã bỏ ghim tin nhắn.' : 'Đã ghim tin nhắn.')} aria-label={message.is_pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}>{message.is_pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>}
                </article>
              })}
              {!messages.length && <p className="chat-empty">Chưa có tin nhắn.</p>}
            </div>

            {canAddNote && <section className="chat-notes" aria-label="Ghi chú nội bộ"><h2><LockKeyhole size={15} aria-hidden="true" /> Ghi chú nội bộ</h2>{notes.map((note) => <p className="chat-note" key={note.id}>{note.body}<small>{formatTime(note.created_at)}</small></p>)}<form onSubmit={submitNote}><input aria-label="Ghi chú nội bộ" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} maxLength={3000} placeholder="Chỉ Staff/Owner xem được ghi chú này" /><button className="button button--outline" disabled={sending || !noteDraft.trim()}>Lưu ghi chú</button></form></section>}

            <form className="chat-composer" onSubmit={submitMessage}>
              <label className="sr-only" htmlFor="chat-message">Tin nhắn</label>
              <textarea id="chat-message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={5000} rows={2} placeholder={activeConversation.status === 'CLOSED' && customerView ? 'Hội thoại đã được xử lý' : 'Nhập tin nhắn...'} disabled={!canReply || (customerView && activeConversation.status !== 'OPEN')} />
              <button className="button button--primary" type="submit" disabled={sending || !draft.trim() || !canReply || (customerView && activeConversation.status !== 'OPEN')}><Send size={16} aria-hidden="true" /> Gửi</button>
            </form>
          </> : <div className="chat-empty chat-thread__empty"><Check size={24} aria-hidden="true" /><p>{customerView ? 'Gửi tin nhắn đầu tiên để được cửa hàng hỗ trợ.' : 'Chọn hội thoại trong danh sách để xem và trả lời.'}</p>{customerView && <form className="chat-composer" onSubmit={submitMessage}><label className="sr-only" htmlFor="chat-message">Tin nhắn đầu tiên</label><textarea id="chat-message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={5000} rows={3} placeholder="Bạn cần hỗ trợ về sản phẩm nào?" disabled={!canReply} /><button className="button button--primary" type="submit" disabled={sending || !draft.trim() || !canReply}><Send size={16} aria-hidden="true" /> Gửi</button></form>}</div>}
        </section>
      </div>
    </section>
  )
}
