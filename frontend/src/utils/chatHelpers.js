export const CHAT_MESSAGE_MAX_LENGTH = 5000
export const CHAT_NOTE_MAX_LENGTH = 3000
export const RECALLED_MESSAGE_TEXT = 'Tin nhắn đã thu hồi'

/**
 * Validate and normalize a chat message draft against length and non-empty rules.
 */
export function validateChatDraft(rawValue, maxLength = CHAT_MESSAGE_MAX_LENGTH) {
  const body = String(rawValue ?? '').trim()
  if (!body) {
    return { valid: false, body: '', error: 'Vui lòng nhập nội dung tin nhắn.' }
  }
  if (body.length > maxLength) {
    return {
      valid: false,
      body: '',
      error: `Tin nhắn không được vượt quá ${maxLength} ký tự (hiện có ${body.length}).`,
    }
  }
  return { valid: true, body, error: '' }
}

function compareMessagesChronologically(a, b) {
  const timeA = Date.parse(a?.created_at || 0) || 0
  const timeB = Date.parse(b?.created_at || 0) || 0
  if (timeA !== timeB) return timeA - timeB
  return String(a?.id || '').localeCompare(String(b?.id || ''))
}

/**
 * Merge an incoming server or optimistic chat message stably without duplicating retried messages.
 */
export function mergeChatMessage(messages, incoming) {
  if (!incoming || !incoming.id) return messages
  const list = Array.isArray(messages) ? messages : []

  const existingIndex = list.findIndex(
    (item) =>
      item.id === incoming.id ||
      (incoming.client_message_id && item.client_message_id && item.client_message_id === incoming.client_message_id),
  )

  if (existingIndex === -1) {
    return [...list, incoming].sort(compareMessagesChronologically)
  }

  const next = [...list]
  const current = next[existingIndex]
  next[existingIndex] = {
    ...current,
    ...incoming,
    localStatus: incoming.localStatus || undefined,
    localError: incoming.localError || '',
  }
  return next.sort(compareMessagesChronologically)
}

/**
 * Sort conversations with pinned threads first, then most recent activity descending.
 */
export function sortChatConversations(conversations) {
  if (!Array.isArray(conversations)) return []
  return [...conversations].sort((a, b) => {
    const pinnedDiff = Number(Boolean(b?.is_pinned)) - Number(Boolean(a?.is_pinned))
    if (pinnedDiff !== 0) return pinnedDiff
    const timeA = Date.parse(a?.last_message_at || a?.updated_at || a?.created_at || 0) || 0
    const timeB = Date.parse(b?.last_message_at || b?.updated_at || b?.created_at || 0) || 0
    return timeB - timeA
  })
}

/**
 * Mirror server-side recall eligibility for UI affordances; PostgreSQL RPC enforces the real gate.
 */
export function canRecallChatMessage({ message, role, userId, conversationStatus = 'OPEN' } = {}) {
  if (!message || message.is_recalled || message.localStatus === 'sending' || message.localStatus === 'failed') {
    return false
  }
  if (role === 'OWNER') return true
  if (role === 'BRANCH_MANAGER') return true
  if (role === 'SALES_STAFF') {
    if (conversationStatus !== 'OPEN') return false
    if (message.sender_kind === 'CUSTOMER') return false
    if (userId && message.sender_id) return message.sender_id === userId
    return Boolean(message.is_own)
  }
  if (role === 'CUSTOMER') {
    if (conversationStatus !== 'OPEN') return false
    if (typeof message.is_own === 'boolean') return message.is_own && message.sender_kind !== 'STAFF'
    return message.sender_kind === 'CUSTOMER'
  }
  return false
}

/**
 * Format sender label safely so CUSTOMER views never expose store staff names, roles, or IDs.
 */
export function formatMessageSenderDisplay({ message, customerView = false } = {}) {
  if (!message) return ''
  if (customerView) {
    const isCustomerOwn = typeof message.is_own === 'boolean'
      ? message.is_own
      : message.sender_kind === 'CUSTOMER'
    return isCustomerOwn ? 'Bạn' : 'Hỗ trợ T-clothes'
  }
  const name = String(message.sender_label || '').trim()
  const roleLabel = String(message.sender_role_label || '').trim()
  const branchName = String(message.sender_branch_name || '').trim()
  if (name && roleLabel && roleLabel !== name) {
    return branchName && message.sender_kind === 'STAFF'
      ? `${name} · ${roleLabel} (${branchName})`
      : `${name} · ${roleLabel}`
  }
  return name || roleLabel || (message.sender_kind === 'CUSTOMER' ? 'Khách hàng' : 'Nhân viên hỗ trợ')
}

/**
 * Compute aggregate unread message count across visible conversations.
 */
export function countTotalUnread(conversations) {
  if (!Array.isArray(conversations)) return 0
  return conversations.reduce((sum, item) => sum + Math.max(0, Number(item?.unread_count) || 0), 0)
}
