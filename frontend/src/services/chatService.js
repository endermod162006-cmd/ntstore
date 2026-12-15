import { supabase } from './supabaseClient'

function requireClient() {
  if (!supabase) throw new Error('Supabase chưa được cấu hình.')
  return supabase
}

async function resolveActiveStoreId(client) {
  const { data: store, error } = await client
    .from('stores')
    .select('id, slug')
    .eq('is_active', true)
    .order('slug', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!store?.id) throw new Error('Cửa hàng chưa sẵn sàng nhận tin nhắn.')
  return store.id
}

export async function listSupportBranches(storeId = null) {
  const client = requireClient()
  const targetStoreId = storeId || await resolveActiveStoreId(client)
  const { data, error } = await client
    .from('branches')
    .select('id, code, name, is_active, is_default_online, sort_order')
    .eq('store_id', targetStoreId)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return { storeId: targetStoreId, branches: data || [] }
}

export async function listConversations() {
  const { data, error } = await requireClient().rpc('list_chat_conversations_v2')
  if (error) throw error
  return Array.isArray(data) ? data : []
}

export async function listMessages(conversationId) {
  const { data, error } = await requireClient().rpc('list_chat_messages_v2', {
    _conversation_id: conversationId,
  })
  if (error) throw error
  return Array.isArray(data) ? data : []
}

export async function createConversation({
  storeId = null,
  branchId = null,
  initialMessage,
  clientMessageId = null,
}) {
  const client = requireClient()
  const resolvedStoreId = storeId || await resolveActiveStoreId(client)
  const { data, error } = await client.rpc('create_customer_conversation_v2', {
    _store_id: resolvedStoreId,
    _initial_message: initialMessage,
    _branch_id: branchId || null,
    _client_message_id: clientMessageId || null,
  })
  if (error) throw error
  return data
}

export async function sendMessage({ conversationId, body, clientMessageId = null }) {
  const { data, error } = await requireClient().rpc('send_chat_message_v2', {
    _conversation_id: conversationId,
    _body: body,
    _client_message_id: clientMessageId || null,
  })
  if (error) throw error
  return data
}

export async function recallMessage(messageId, reason = '') {
  const { data, error } = await requireClient().rpc('recall_chat_message_v2', {
    _message_id: messageId,
    _reason: reason,
  })
  if (error) throw error
  return data
}

export async function markConversationRead(conversationId) {
  const { data, error } = await requireClient().rpc('mark_chat_conversation_read_v2', {
    _conversation_id: conversationId,
  })
  if (error) throw error
  return data
}

export async function claimConversation(conversationId) {
  const { error } = await requireClient().rpc('claim_conversation_v2', {
    _conversation_id: conversationId,
  })
  if (error) throw error
}

export async function listInternalNotes(conversationId) {
  const { data, error } = await requireClient().rpc('list_chat_internal_notes_v2', {
    _conversation_id: conversationId,
  })
  if (error) throw error
  return Array.isArray(data) ? data : []
}

export async function addInternalNote(conversationId, authorId, body) {
  const { error } = await requireClient().from('internal_notes').insert({
    conversation_id: conversationId,
    author_id: authorId,
    body: body.trim(),
  })
  if (error) throw error
}

export async function listStoreStaff(storeId, branchId = null) {
  const { data, error } = await requireClient().rpc('list_chat_assignable_staff', {
    _store_id: storeId,
    _branch_id: branchId || null,
  })
  if (error) throw error
  return data || []
}

export async function assignConversation({ conversationId, branchId = null, staffId = null }) {
  const { error } = await requireClient().rpc('assign_conversation_v2', {
    _conversation_id: conversationId,
    _branch_id: branchId || null,
    _staff_id: staffId || null,
  })
  if (error) throw error
}

export async function setConversationStatus(conversationId, status) {
  const { error } = await requireClient().rpc('set_conversation_status', {
    _conversation_id: conversationId,
    _new_status: status,
  })
  if (error) throw error
}

export async function pinConversation(conversationId, pinned) {
  const { error } = await requireClient().rpc('set_conversation_pinned', {
    _conversation_id: conversationId,
    _pinned: pinned,
  })
  if (error) throw error
}

export async function pinMessage(messageId, pinned) {
  const { error } = await requireClient().rpc('set_message_pinned', {
    _message_id: messageId,
    _pinned: pinned,
  })
  if (error) throw error
}

function normalizeCustomerRealtimeEvent(row) {
  if (!row?.message_id) return null
  const isOwn = Boolean(row.is_from_customer)
  return {
    id: row.message_id,
    conversation_id: row.conversation_id,
    sender_kind: row.sender_kind,
    is_own: isOwn,
    sender_label: isOwn ? 'Bạn' : 'Hỗ trợ T-clothes',
    sender_role_label: isOwn ? 'Khách hàng' : 'Hỗ trợ T-clothes',
    body: row.body,
    is_recalled: Boolean(row.is_recalled),
    is_pinned: Boolean(row.is_pinned),
    recalled_at: row.recalled_at || null,
    client_message_id: isOwn ? row.client_message_id || null : null,
    created_at: row.created_at,
  }
}

/**
 * Subscribe customer browser strictly to sanitized customer projection tables (never raw staff IDs).
 */
export function subscribeCustomerChat({ userId, onThreadEvent, onMessageEvent, onStatus }) {
  const client = requireClient()
  const channel = client
    .channel(`customer-chat:${userId}:${crypto.randomUUID()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'chat_customer_threads',
        filter: `customer_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new?.conversation_id) onThreadEvent?.(payload.new)
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'chat_customer_events',
        filter: `customer_id=eq.${userId}`,
      },
      (payload) => {
        const message = normalizeCustomerRealtimeEvent(payload.new)
        if (message) onMessageEvent?.(message, payload.eventType)
      },
    )
    .subscribe((status) => onStatus?.(status))

  return () => {
    void client.removeChannel(channel)
  }
}

/**
 * Subscribe internal staff/manager/owner inbox to RLS-scoped store/branch conversations, messages & read receipts.
 */
export function subscribeInternalInbox({ onConversationEvent, onMessageEvent, onReadEvent, onStatus }) {
  const client = requireClient()
  const channel = client
    .channel(`internal-chat-inbox:${crypto.randomUUID()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversations',
      },
      (payload) => {
        if (payload.new?.id) onConversationEvent?.(payload.new, payload.eventType)
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages',
      },
      (payload) => {
        if (payload.new?.id) onMessageEvent?.(payload.new, payload.eventType)
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'message_reads',
      },
      (payload) => {
        if (payload.new?.message_id) onReadEvent?.(payload.new)
      },
    )
    .subscribe((status) => onStatus?.(status))

  return () => {
    void client.removeChannel(channel)
  }
}
