import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { PERMISSION, ROLE_LABEL } from '../auth/permissions'
import { isSupabaseConfigured } from '../services/supabaseClient'
import {
  addInternalNote,
  assignConversation,
  claimConversation,
  createConversation,
  listConversations,
  listInternalNotes,
  listMessages,
  listStoreStaff,
  listSupportBranches,
  markConversationRead,
  pinConversation,
  pinMessage,
  recallMessage,
  sendMessage,
  setConversationStatus,
  subscribeCustomerChat,
  subscribeInternalInbox,
} from '../services/chatService'
import {
  CHAT_MESSAGE_MAX_LENGTH,
  countTotalUnread,
  mergeChatMessage,
  RECALLED_MESSAGE_TEXT,
  sortChatConversations,
  validateChatDraft,
} from '../utils/chatHelpers'

function humanChatError(error, fallback) {
  const message = String(error?.message || '').trim()
  if (
    message.includes('Tin nhắn') ||
    message.includes('Chi nhánh') ||
    message.includes('Hội thoại') ||
    message.includes('Nhân sự') ||
    message.includes('Quản lý') ||
    message.includes('Bạn không có quyền') ||
    message.includes('Bạn chưa được phân công')
  ) {
    return message
  }
  const lower = message.toLowerCase()
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Mất kết nối mạng. Vui lòng kiểm tra kết nối rồi thử lại.'
  }
  return fallback
}

export function useSupportChat({ customerView = false, activeThreadAutoRead = true } = {}) {
  const auth = useAuth()
  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [creatingNew, setCreatingNew] = useState(false)
  const [branches, setBranches] = useState([])
  const [activeStoreId, setActiveStoreId] = useState(null)
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [messages, setMessages] = useState([])
  const [notes, setNotes] = useState([])
  const [staff, setStaff] = useState([])
  const [draft, setDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [recallingId, setRecallingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState('CONNECTING')
  const [failedNewThread, setFailedNewThread] = useState(null)

  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const autoReadRef = useRef(activeThreadAutoRead)
  autoReadRef.current = activeThreadAutoRead
  const creatingNewRef = useRef(creatingNew)
  creatingNewRef.current = creatingNew

  const canReply = customerView
    ? auth.hasPermission(PERMISSION.chatSend)
    : auth.hasPermission(PERMISSION.chatReply)
  const canPin = !customerView && auth.hasPermission(PERMISSION.chatPin)
  const canPinMessage = !customerView && auth.hasPermission(PERMISSION.chatMessagePin)
  const canAssign = !customerView && auth.hasPermission(PERMISSION.chatAssign)
  const canClose = !customerView && auth.hasPermission(PERMISSION.chatClose)
  const canAddNote = !customerView && auth.hasPermission(PERMISSION.chatNoteCreate)
  const isOwner = auth.role === 'OWNER'
  const isBranchScopedUnassigned = !customerView && auth.needsBranchAssignment

  const sortedConversations = useMemo(() => sortChatConversations(conversations), [conversations])
  const activeConversation = useMemo(
    () => (creatingNew ? null : sortedConversations.find((item) => item.id === selectedId) || null),
    [creatingNew, selectedId, sortedConversations],
  )
  const totalUnread = useMemo(() => countTotalUnread(sortedConversations), [sortedConversations])

  const markReadIfVisible = useCallback(async (conversationId) => {
    if (!conversationId || !autoReadRef.current || auth.status !== 'authenticated') return
    try {
      const marked = await markConversationRead(conversationId)
      if (marked > 0) {
        setConversations((current) =>
          current.map((item) => (item.id === conversationId ? { ...item, unread_count: 0 } : item)),
        )
      }
    } catch {
      // Non-fatal read acknowledgement failure
    }
  }, [auth.status])

  const refreshConversations = useCallback(async () => {
    if (!isSupabaseConfigured || auth.status !== 'authenticated') {
      setConversations([])
      setLoading(false)
      return []
    }
    try {
      const items = sortChatConversations(await listConversations())
      setConversations(items)
      setSelectedId((current) => {
        if (creatingNewRef.current) return current
        if (current && items.some((item) => item.id === current)) return current
        return items[0]?.id || ''
      })
      setError('')
      return items
    } catch (err) {
      setError(humanChatError(err, 'Không thể tải danh sách hội thoại. Kiểm tra quyền truy cập và kết nối Supabase.'))
      return []
    } finally {
      setLoading(false)
    }
  }, [auth.status])

  const syncSelectedMessages = useCallback(async (conversationId = selectedIdRef.current) => {
    if (!conversationId || !isSupabaseConfigured || auth.status !== 'authenticated') {
      setMessages([])
      setNotes([])
      return
    }
    setMessagesLoading(true)
    try {
      const serverMessages = await listMessages(conversationId)
      setMessages((current) => {
        const unsentLocal = current.filter(
          (item) =>
            item.conversation_id === conversationId &&
            (item.localStatus === 'sending' || item.localStatus === 'failed') &&
            !serverMessages.some(
              (srv) =>
                srv.id === item.id ||
                (srv.client_message_id && item.client_message_id && srv.client_message_id === item.client_message_id),
            ),
        )
        return unsentLocal.reduce((acc, localItem) => mergeChatMessage(acc, localItem), serverMessages)
      })
      if (autoReadRef.current) {
        await markReadIfVisible(conversationId)
      }
    } catch (err) {
      setError(humanChatError(err, 'Không thể tải tin nhắn của hội thoại này.'))
    } finally {
      setMessagesLoading(false)
    }
  }, [auth.status, markReadIfVisible])

  useEffect(() => {
    if (auth.status !== 'authenticated') {
      setConversations([])
      setMessages([])
      setNotes([])
      setSelectedId('')
      setLoading(false)
      return
    }
    setLoading(true)
    void refreshConversations()
  }, [auth.status, auth.user?.id, refreshConversations])

  useEffect(() => {
    if (!isSupabaseConfigured || (!customerView && !isOwner)) return undefined
    let active = true
    void listSupportBranches(auth.storeId || null)
      .then(({ storeId, branches: loaded }) => {
        if (!active) return
        setActiveStoreId(storeId)
        setBranches(loaded)
      })
      .catch(() => {})
    return () => { active = false }
  }, [auth.storeId, customerView, isOwner])

  useEffect(() => {
    if (!canAssign || !auth.storeId) {
      setStaff([])
      return undefined
    }
    let active = true
    void listStoreStaff(auth.storeId, null)
      .then((items) => { if (active) setStaff(items) })
      .catch(() => {
        if (active) setNotice('Không tải được danh sách nhân viên để phân công.')
      })
    return () => { active = false }
  }, [auth.storeId, canAssign])

  useEffect(() => {
    if (!activeConversation?.id || !isSupabaseConfigured || auth.status !== 'authenticated') {
      setMessages([])
      setNotes([])
      return undefined
    }
    let active = true
    void syncSelectedMessages(activeConversation.id)

    if (canAddNote) {
      void listInternalNotes(activeConversation.id)
        .then((items) => { if (active) setNotes(items) })
        .catch(() => { if (active) setError('Không thể tải ghi chú nội bộ.') })
    } else {
      setNotes([])
    }
    return () => { active = false }
  }, [activeConversation?.id, auth.status, canAddNote, syncSelectedMessages])

  useEffect(() => {
    if (activeThreadAutoRead && activeConversation?.id) {
      void markReadIfVisible(activeConversation.id)
    }
  }, [activeConversation?.id, activeThreadAutoRead, markReadIfVisible])

  useEffect(() => {
    if (!isSupabaseConfigured || auth.status !== 'authenticated' || !auth.user?.id) {
      return undefined
    }
    setRealtimeStatus('CONNECTING')

    const handleRealtimeState = (status) => {
      if (status === 'SUBSCRIBED') {
        setRealtimeStatus('SUBSCRIBED')
        void refreshConversations()
        if (selectedIdRef.current && !creatingNewRef.current) {
          void syncSelectedMessages(selectedIdRef.current)
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setRealtimeStatus('DISCONNECTED')
      } else {
        setRealtimeStatus('CONNECTING')
      }
    }

    const unsubscribe = customerView
      ? subscribeCustomerChat({
          userId: auth.user.id,
          onThreadEvent: () => {
            void refreshConversations()
            if (selectedIdRef.current && !creatingNewRef.current) {
              void syncSelectedMessages(selectedIdRef.current)
            }
          },
          onMessageEvent: (incoming) => {
            if (incoming.conversation_id === selectedIdRef.current && !creatingNewRef.current) {
              setMessages((current) => mergeChatMessage(current, incoming))
              if (!incoming.is_own) void markReadIfVisible(incoming.conversation_id)
            }
            void refreshConversations()
          },
          onStatus: handleRealtimeState,
        })
      : subscribeInternalInbox({
          onConversationEvent: () => {
            void refreshConversations()
            if (selectedIdRef.current) void syncSelectedMessages(selectedIdRef.current)
          },
          onMessageEvent: (rawRow) => {
            if (rawRow.conversation_id === selectedIdRef.current) {
              void syncSelectedMessages(rawRow.conversation_id)
              if (canAddNote) {
                void listInternalNotes(rawRow.conversation_id).then(setNotes).catch(() => {})
              }
            }
            void refreshConversations()
          },
          onReadEvent: (readRow) => {
            if (selectedIdRef.current && readRow?.message_id) {
              void syncSelectedMessages(selectedIdRef.current)
            }
            void refreshConversations()
          },
          onStatus: handleRealtimeState,
        })

    const handleOnline = () => {
      void refreshConversations()
      if (selectedIdRef.current && !creatingNewRef.current) {
        void syncSelectedMessages(selectedIdRef.current)
      }
    }
    window.addEventListener('online', handleOnline)

    return () => {
      window.removeEventListener('online', handleOnline)
      unsubscribe()
    }
  }, [auth.status, auth.user?.id, canAddNote, customerView, markReadIfVisible, refreshConversations, syncSelectedMessages])

  const visibleConversations = useMemo(() => sortedConversations.filter((conversation) => {
    if (statusFilter === 'OPEN' && conversation.status !== 'OPEN') return false
    if (statusFilter === 'CLOSED' && conversation.status !== 'CLOSED') return false
    if (statusFilter === 'UNREAD' && (conversation.unread_count || 0) <= 0) return false
    if (statusFilter === 'UNASSIGNED' && conversation.assigned_staff_id) return false

    const keyword = search.trim().toLocaleLowerCase('vi')
    if (!keyword) return true
    const latest = conversation.latest_message?.body || ''
    const parts = customerView
      ? [latest, conversation.branch_name, conversation.status === 'OPEN' ? 'đang xử lý' : 'đã đóng']
      : [
          latest,
          conversation.customer_name,
          conversation.customer_email,
          conversation.branch_name,
          conversation.assigned_staff_name,
          conversation.status === 'OPEN' ? 'đang xử lý' : 'đã đóng',
        ]
    return parts.filter(Boolean).join(' ').toLocaleLowerCase('vi').includes(keyword)
  }), [customerView, search, sortedConversations, statusFilter])

  const sendMessageText = useCallback(async ({ rawText, existingClientMessageId = null, targetBranchId = selectedBranchId } = {}) => {
    const check = validateChatDraft(rawText, CHAT_MESSAGE_MAX_LENGTH)
    if (!check.valid) {
      setError(check.error)
      return false
    }
    if (!canReply) {
      setError('Tài khoản hiện tại không có quyền gửi tin nhắn trong phạm vi này.')
      return false
    }

    const clientMessageId = existingClientMessageId || crypto.randomUUID()
    setError('')
    setNotice('')

    if (customerView && (creatingNew || !activeConversation)) {
      setSending(true)
      setFailedNewThread(null)
      try {
        const result = await createConversation({
          storeId: activeStoreId,
          branchId: targetBranchId || null,
          initialMessage: check.body,
          clientMessageId,
        })
        setDraft('')
        setCreatingNew(false)
        setSelectedId(result.conversation_id)
        if (result.message) {
          setMessages([result.message])
        }
        await refreshConversations()
        return true
      } catch (err) {
        setFailedNewThread({
          clientMessageId,
          body: check.body,
          branchId: targetBranchId || null,
          error: humanChatError(err, 'Không thể bắt đầu hội thoại. Vui lòng thử lại.'),
        })
        setError(humanChatError(err, 'Không thể bắt đầu hội thoại. Kiểm tra kết nối và thử lại.'))
        return false
      } finally {
        setSending(false)
      }
    }

    if (!activeConversation) return false
    if (customerView && activeConversation.status !== 'OPEN') {
      setError('Hội thoại này đã đóng. Hãy tạo hội thoại mới nếu bạn cần hỗ trợ thêm.')
      return false
    }

    const targetConversationId = activeConversation.id
    const optimisticBubble = {
      id: clientMessageId,
      client_message_id: clientMessageId,
      conversation_id: targetConversationId,
      sender_id: customerView ? null : auth.user?.id || null,
      sender_kind: customerView ? 'CUSTOMER' : 'STAFF',
      is_own: true,
      sender_label: customerView ? 'Bạn' : (auth.profile?.fullName || auth.user?.email || 'Bạn'),
      sender_role_label: customerView ? 'Khách hàng' : (ROLE_LABEL[auth.role] || 'Nhân viên hỗ trợ'),
      sender_branch_name: customerView ? '' : (auth.branchName || ''),
      body: check.body,
      is_pinned: false,
      is_recalled: false,
      recalled_at: null,
      created_at: new Date().toISOString(),
      localStatus: 'sending',
      localError: '',
    }

    if (!existingClientMessageId) {
      setDraft('')
    }
    setMessages((current) => mergeChatMessage(current, optimisticBubble))
    setSending(true)

    try {
      const saved = await sendMessage({
        conversationId: targetConversationId,
        body: check.body,
        clientMessageId,
      })
      setMessages((current) => mergeChatMessage(current, saved))
      void refreshConversations()
      return true
    } catch (err) {
      const reason = humanChatError(err, 'Gửi tin nhắn thất bại.')
      setMessages((current) =>
        mergeChatMessage(current, {
          ...optimisticBubble,
          localStatus: 'failed',
          localError: reason,
        }),
      )
      setError(reason)
      return false
    } finally {
      setSending(false)
    }
  }, [activeConversation, activeStoreId, auth.profile?.fullName, auth.user?.email, auth.user?.id, canReply, creatingNew, customerView, refreshConversations, selectedBranchId])

  const submitMessage = useCallback(async (event) => {
    event?.preventDefault?.()
    await sendMessageText({ rawText: draft })
  }, [draft, sendMessageText])

  const retryFailedMessage = useCallback(async (failedMessage) => {
    if (!failedMessage?.body) return
    await sendMessageText({
      rawText: failedMessage.body,
      existingClientMessageId: failedMessage.client_message_id || failedMessage.id,
      targetBranchId: failedMessage.branchId ?? selectedBranchId,
    })
  }, [selectedBranchId, sendMessageText])

  const discardFailedMessage = useCallback((messageId) => {
    setMessages((current) => current.filter((item) => item.id !== messageId))
    setFailedNewThread(null)
    setError('')
  }, [])

  const recallChatMessage = useCallback(async (messageId) => {
    if (!messageId || recallingId) return
    setRecallingId(messageId)
    setError('')
    setNotice('')
    try {
      const result = await recallMessage(messageId)
      setMessages((current) =>
        current.map((item) =>
          item.id === messageId
            ? {
                ...item,
                body: result?.body || RECALLED_MESSAGE_TEXT,
                is_recalled: true,
                recalled_at: result?.recalled_at || new Date().toISOString(),
                recalled_by_role: result?.recalled_by_role || item.recalled_by_role,
              }
            : item,
        ),
      )
      setNotice('Đã thu hồi tin nhắn.')
      void refreshConversations()
    } catch (err) {
      setError(humanChatError(err, 'Không thể thu hồi tin nhắn này.'))
    } finally {
      setRecallingId('')
    }
  }, [recallingId, refreshConversations])

  const submitNote = useCallback(async (event) => {
    event.preventDefault()
    if (!activeConversation || !noteDraft.trim()) return
    setSending(true)
    setError('')
    try {
      await addInternalNote(activeConversation.id, auth.user.id, noteDraft)
      setNotes(await listInternalNotes(activeConversation.id))
      setNoteDraft('')
      setNotice('Đã lưu ghi chú nội bộ.')
    } catch (err) {
      setError(humanChatError(err, 'Không thể lưu ghi chú nội bộ.'))
    } finally {
      setSending(false)
    }
  }, [activeConversation, auth.user?.id, noteDraft])

  const runConversationAction = useCallback(async (action, successMessage) => {
    if (!activeConversation) return
    setError('')
    setNotice('')
    try {
      await action()
      await refreshConversations()
      await syncSelectedMessages(activeConversation.id)
      setNotice(successMessage)
    } catch (err) {
      setError(humanChatError(err, 'Thao tác không thành công. Máy chủ đã từ chối hoặc kết nối bị gián đoạn.'))
    }
  }, [activeConversation, refreshConversations, syncSelectedMessages])

  const selectConversation = useCallback((conversationId) => {
    setCreatingNew(false)
    setFailedNewThread(null)
    setError('')
    setNotice('')
    setSelectedId(conversationId)
  }, [])

  const startNewConversation = useCallback(() => {
    setCreatingNew(true)
    setFailedNewThread(null)
    setError('')
    setNotice('')
    setMessages([])
  }, [])

  return {
    auth,
    conversations: sortedConversations,
    visibleConversations,
    activeConversation,
    selectedId,
    creatingNew,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    messages,
    notes,
    staff,
    draft,
    setDraft,
    noteDraft,
    setNoteDraft,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    loading,
    messagesLoading,
    sending,
    recallingId,
    error,
    setError,
    notice,
    realtimeStatus,
    totalUnread,
    failedNewThread,
    canReply,
    canPin,
    canPinMessage,
    canAssign,
    canClose,
    canAddNote,
    isOwner,
    isBranchScopedUnassigned,
    selectConversation,
    startNewConversation,
    refreshConversations,
    syncSelectedMessages,
    submitMessage,
    retryFailedMessage,
    discardFailedMessage,
    recallChatMessage,
    submitNote,
    claimConversation: () =>
      runConversationAction(
        () => claimConversation(activeConversation.id),
        'Bạn đã nhận phụ trách hội thoại này.',
      ),
    assignConversation: (nextBranchId, nextStaffId) =>
      runConversationAction(
        () => assignConversation({
          conversationId: activeConversation.id,
          branchId: nextBranchId,
          staffId: nextStaffId,
        }),
        'Đã cập nhật phân công hội thoại.',
      ),
    togglePinConversation: () =>
      runConversationAction(
        () => pinConversation(activeConversation.id, !activeConversation.is_pinned),
        activeConversation?.is_pinned ? 'Đã bỏ ghim hội thoại.' : 'Đã ghim hội thoại.',
      ),
    toggleStatusConversation: () =>
      runConversationAction(
        () => setConversationStatus(
          activeConversation.id,
          activeConversation.status === 'OPEN' ? 'CLOSED' : 'OPEN',
        ),
        activeConversation?.status === 'OPEN' ? 'Đã đóng hội thoại.' : 'Đã mở lại hội thoại.',
      ),
    togglePinMessage: (message) =>
      runConversationAction(
        () => pinMessage(message.id, !message.is_pinned),
        message.is_pinned ? 'Đã bỏ ghim tin nhắn.' : 'Đã ghim tin nhắn.',
      ),
  }
}
