import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CHAT_MESSAGE_MAX_LENGTH,
  RECALLED_MESSAGE_TEXT,
  canRecallChatMessage,
  countTotalUnread,
  formatMessageSenderDisplay,
  mergeChatMessage,
  sortChatConversations,
  validateChatDraft,
} from '../src/utils/chatHelpers.js'

test('validateChatDraft rejects empty/whitespace and oversized messages while preserving literal text', () => {
  assert.equal(validateChatDraft('').valid, false)
  assert.equal(validateChatDraft('   \n\t ').valid, false)

  const xssPayload = '<script>alert("xss")</script> Áo sơ mi size L'
  const validResult = validateChatDraft(`  ${xssPayload}  `)
  assert.equal(validResult.valid, true)
  assert.equal(validResult.body, xssPayload)

  const over = 'a'.repeat(CHAT_MESSAGE_MAX_LENGTH + 1)
  assert.equal(validateChatDraft(over).valid, false)
})

test('mergeChatMessage upgrades optimistic retry bubble by client_message_id without duplicates and sorts stably', () => {
  const clientId = '11111111-1111-1111-1111-111111111111'
  const t1 = '2026-12-16T01:00:00.000Z'
  const t2 = '2026-12-16T01:00:01.000Z'

  const initial = [
    { id: 'msg-1', conversation_id: 'c1', body: 'Tin 1', created_at: t1 },
    { id: clientId, client_message_id: clientId, conversation_id: 'c1', body: 'Tin retry', created_at: t2, localStatus: 'failed', localError: 'Mất mạng' },
  ]

  // Server confirms persisted row matching client_message_id
  const confirmed = mergeChatMessage(initial, {
    id: 'msg-2',
    client_message_id: clientId,
    conversation_id: 'c1',
    body: 'Tin retry',
    created_at: t2,
    is_recalled: false,
  })
  assert.equal(confirmed.length, 2)
  assert.equal(confirmed[1].id, 'msg-2')
  assert.equal(confirmed[1].localStatus, undefined)

  // Realtime recall update arrives matching server id
  const recalled = mergeChatMessage(confirmed, {
    id: 'msg-2',
    conversation_id: 'c1',
    body: RECALLED_MESSAGE_TEXT,
    is_recalled: true,
    created_at: t2,
  })
  assert.equal(recalled.length, 2)
  assert.equal(recalled[1].is_recalled, true)
  assert.equal(recalled[1].body, RECALLED_MESSAGE_TEXT)
})

test('sortChatConversations puts pinned threads first and orders by latest activity descending', () => {
  const sorted = sortChatConversations([
    { id: 'old-open', is_pinned: false, last_message_at: '2026-12-16T01:00:00Z' },
    { id: 'new-open', is_pinned: false, last_message_at: '2026-12-16T03:00:00Z' },
    { id: 'pinned-old', is_pinned: true, last_message_at: '2026-12-16T00:30:00Z' },
  ])
  assert.deepEqual(sorted.map((c) => c.id), ['pinned-old', 'new-open', 'old-open'])
})

test('canRecallChatMessage enforces role ownership and status boundaries accurately', () => {
  const customerMsg = { id: 'm1', sender_kind: 'CUSTOMER', sender_id: 'cust-1', is_own: true, is_recalled: false }
  const staffMsg = { id: 'm2', sender_kind: 'STAFF', sender_id: 'staff-1', is_own: false, is_recalled: false }
  const ownStaffMsg = { id: 'm3', sender_kind: 'STAFF', sender_id: 'staff-1', is_own: true, is_recalled: false }

  assert.equal(canRecallChatMessage({ message: customerMsg, role: 'CUSTOMER', userId: 'cust-1', conversationStatus: 'OPEN' }), true)
  assert.equal(canRecallChatMessage({ message: staffMsg, role: 'CUSTOMER', userId: 'cust-1', conversationStatus: 'OPEN' }), false)
  assert.equal(canRecallChatMessage({ message: customerMsg, role: 'CUSTOMER', userId: 'cust-1', conversationStatus: 'CLOSED' }), false)

  assert.equal(canRecallChatMessage({ message: ownStaffMsg, role: 'SALES_STAFF', userId: 'staff-1', conversationStatus: 'OPEN' }), true)
  assert.equal(canRecallChatMessage({ message: customerMsg, role: 'SALES_STAFF', userId: 'staff-1', conversationStatus: 'OPEN' }), false)

  assert.equal(canRecallChatMessage({ message: customerMsg, role: 'BRANCH_MANAGER', userId: 'mgr-1', conversationStatus: 'CLOSED' }), true)
  assert.equal(canRecallChatMessage({ message: staffMsg, role: 'OWNER', userId: 'owner-1', conversationStatus: 'CLOSED' }), true)
  assert.equal(canRecallChatMessage({ message: { ...customerMsg, is_recalled: true }, role: 'OWNER', userId: 'owner-1', conversationStatus: 'OPEN' }), false)
})

test('formatMessageSenderDisplay masks staff identity in customer view while preserving rich sender details internally', () => {
  const staffReply = {
    sender_kind: 'STAFF',
    is_own: false,
    sender_label: 'Nguyễn Văn Quản Lý',
    sender_role_label: 'Quản lý chi nhánh',
    sender_branch_name: 'Hà Nội',
  }
  assert.equal(formatMessageSenderDisplay({ message: staffReply, customerView: true }), 'Hỗ trợ T-clothes')
  assert.equal(formatMessageSenderDisplay({ message: { sender_kind: 'CUSTOMER', is_own: true }, customerView: true }), 'Bạn')
  assert.equal(formatMessageSenderDisplay({ message: staffReply, customerView: false }), 'Nguyễn Văn Quản Lý · Quản lý chi nhánh (Hà Nội)')
})

test('countTotalUnread sums positive unread counts safely', () => {
  assert.equal(countTotalUnread([{ unread_count: 2 }, { unread_count: 0 }, { unread_count: 3 }]), 5)
  assert.equal(countTotalUnread([]), 0)
})
