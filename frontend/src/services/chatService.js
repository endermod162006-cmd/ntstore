import { supabase } from './supabaseClient'

function requireClient() {
  if (!supabase) throw new Error('Supabase chưa được cấu hình.')
  return supabase
}

export async function listConversations() {
  const client = requireClient()
  const { data, error } = await client.from('conversations')
    .select('id, store_id, customer_id, assigned_staff_id, status, is_pinned, updated_at')
    .order('is_pinned', { ascending: false })
    .order('updated_at', { ascending: false })
  if (error) throw error
  const conversations = data || []
  if (!conversations.length) return []

  const { data: messages, error: messagesError } = await client.from('messages')
    .select('id, conversation_id, sender_id, body, created_at, is_pinned')
    .in('conversation_id', conversations.map((item) => item.id))
    .order('created_at', { ascending: false })
  if (messagesError) throw messagesError
  const latestByConversation = new Map()
  for (const message of messages || []) {
    if (!latestByConversation.has(message.conversation_id)) latestByConversation.set(message.conversation_id, message)
  }
  return conversations.map((conversation) => ({
    ...conversation,
    latestMessage: latestByConversation.get(conversation.id) || null,
  }))
}

export async function listMessages(conversationId) {
  const { data, error } = await requireClient().from('messages')
    .select('id, conversation_id, sender_id, body, created_at, is_pinned, pinned_by')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function createConversation(initialMessage) {
  const client = requireClient()
  const { data: store, error: storeError } = await client.from('stores')
    .select('id, slug')
    .eq('is_active', true)
    .order('slug', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (storeError) throw storeError
  if (!store) throw new Error('Cửa hàng chưa sẵn sàng nhận tin nhắn.')
  const { data, error } = await client.rpc('create_customer_conversation', {
    _store_id: store.id,
    _initial_message: initialMessage,
  })
  if (error) throw error
  return data
}

export async function sendMessage(conversationId, senderId, body) {
  const { data, error } = await requireClient().from('messages')
    .insert({ conversation_id: conversationId, sender_id: senderId, body: body.trim() })
    .select('id, conversation_id, sender_id, body, created_at, is_pinned, pinned_by')
    .single()
  if (error) throw error
  return data
}

export async function markMessageRead(messageId, userId) {
  const { error } = await requireClient().from('message_reads').upsert({
    message_id: messageId,
    user_id: userId,
    read_at: new Date().toISOString(),
  }, { onConflict: 'message_id,user_id' })
  if (error) throw error
}

export async function listInternalNotes(conversationId) {
  const { data, error } = await requireClient().from('internal_notes')
    .select('id, author_id, body, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function addInternalNote(conversationId, authorId, body) {
  const { error } = await requireClient().from('internal_notes').insert({
    conversation_id: conversationId,
    author_id: authorId,
    body: body.trim(),
  })
  if (error) throw error
}

export async function listStoreStaff(storeId) {
  const { data, error } = await requireClient().rpc('list_store_staff', { _store_id: storeId })
  if (error) throw error
  return data || []
}

export async function assignConversation(conversationId, staffId) {
  const { error } = await requireClient().rpc('assign_conversation', {
    _conversation_id: conversationId,
    _staff_id: staffId,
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

export function subscribeMessages(conversationId, onMessage, onStatus) {
  const client = requireClient()
  const channel = client.channel(`conversation:${conversationId}:${crypto.randomUUID()}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'messages',
      filter: `conversation_id=eq.${conversationId}`,
    }, (payload) => {
      if (payload.new?.id) onMessage(payload.new)
    })
    .subscribe(onStatus)
  return () => { void client.removeChannel(channel) }
}
