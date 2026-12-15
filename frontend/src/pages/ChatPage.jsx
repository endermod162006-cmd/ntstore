import { useMemo } from 'react'
import { Building2, Circle, Hand, LockKeyhole, MessageSquarePlus, Pin, PinOff, Search, Send } from 'lucide-react'
import { isSupabaseConfigured } from '../services/supabaseClient'
import { useSupportChat } from '../hooks/useSupportChat'
import { ChatThreadMessages } from '../components/ChatThreadMessages'
import { RECALLED_MESSAGE_TEXT } from '../utils/chatHelpers'

const formatTime = (value) => {
  if (!value) return ''
  try {
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
  } catch {
    return ''
  }
}

const INTERNAL_FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'UNREAD', label: 'Chưa đọc' },
  { key: 'OPEN', label: 'Đang xử lý' },
  { key: 'UNASSIGNED', label: 'Chờ nhận' },
  { key: 'CLOSED', label: 'Đã đóng' },
]

export default function ChatPage({ customerView = false }) {
  const chat = useSupportChat({ customerView, activeThreadAutoRead: true })
  const active = chat.activeConversation
  const showNewCustomerForm = customerView && (chat.creatingNew || (!active && !chat.loading))

  const assignableStaffForActive = useMemo(() => {
    if (!active) return []
    if (!chat.isOwner) return chat.staff
    if (!active.branch_id) return chat.staff
    return chat.staff.filter((person) => person.branch_id === active.branch_id)
  }, [active, chat.isOwner, chat.staff])

  const unreadBadgeTotal = chat.totalUnread

  return (
    <section className="workspace-page chat-page">
      <div className="chat-page__head">
        <div>
          <span className="workspace-kicker">{customerView ? 'Hỗ trợ khách hàng' : 'Hộp thư cửa hàng'}</span>
          <h1>
            {customerView ? 'Tin nhắn với T-clothes' : 'Hội thoại hỗ trợ khách hàng'}
            {unreadBadgeTotal > 0 && (
              <span className="chat-unread-total" aria-label={`${unreadBadgeTotal} tin chưa đọc`}>
                {unreadBadgeTotal} mới
              </span>
            )}
          </h1>
          <p className="workspace-lead">
            {customerView
              ? 'Gửi câu hỏi về size, sản phẩm hoặc đơn hàng. Mọi câu trả lời từ cửa hàng hiển thị dưới tên Hỗ trợ T-clothes theo thời gian thực.'
              : 'Xử lý tin nhắn khách hàng theo phân công và chi nhánh phụ trách. Mọi quyền xem, trả lời và thu hồi đều được xác minh phía Supabase.'}
          </p>
        </div>
        {customerView && !showNewCustomerForm && chat.canReply && (
          <button type="button" className="button button--primary" onClick={chat.startNewConversation}>
            <MessageSquarePlus size={16} aria-hidden="true" />
            <span>Hội thoại mới</span>
          </button>
        )}
      </div>

      {chat.error && <p className="workspace-form__status is-error" role="alert">{chat.error}</p>}
      {chat.notice && <p className="workspace-form__status is-success" role="status">{chat.notice}</p>}
      {!isSupabaseConfigured && <p className="workspace-notice">Cần cấu hình Supabase để sử dụng chat realtime.</p>}
      {chat.isBranchScopedUnassigned && (
        <p className="workspace-notice" role="status">
          Tài khoản chưa được phân công chi nhánh nên hộp thư nghiệp vụ đang tạm khóa cho tới khi Chủ cửa hàng gán chi nhánh.
        </p>
      )}

      <div className="chat-layout">
        <aside className="chat-conversations" aria-label="Danh sách hội thoại">
          <label className="chat-search">
            <Search size={16} aria-hidden="true" />
            <input
              value={chat.search}
              onChange={(event) => chat.setSearch(event.target.value)}
              placeholder={customerView ? 'Tìm hội thoại của bạn...' : 'Tìm khách hàng, email, chi nhánh...'}
              aria-label="Tìm kiếm hội thoại"
            />
          </label>

          {!customerView && (
            <div className="chat-filter-pills" role="group" aria-label="Lọc trạng thái hội thoại">
              {INTERNAL_FILTERS.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className={`chat-filter-pill ${chat.statusFilter === filter.key ? 'is-active' : ''}`}
                  onClick={() => chat.setStatusFilter(filter.key)}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          )}

          {chat.loading ? (
            <p className="chat-empty">Đang tải hội thoại...</p>
          ) : chat.visibleConversations.length ? (
            <div className="chat-conversation-list">
              {chat.visibleConversations.map((conversation) => {
                const isSelected = !chat.creatingNew && chat.selectedId === conversation.id
                const unread = conversation.unread_count || 0
                const latest = conversation.latest_message
                const previewText = latest
                  ? (latest.is_recalled ? RECALLED_MESSAGE_TEXT : latest.body)
                  : 'Chưa có tin nhắn'

                return (
                  <button
                    type="button"
                    key={conversation.id}
                    className={`chat-conversation ${isSelected ? 'is-selected' : ''} ${unread > 0 ? 'has-unread' : ''}`}
                    onClick={() => chat.selectConversation(conversation.id)}
                  >
                    <span className="chat-conversation__top">
                      <strong>
                        {customerView
                          ? 'Hỗ trợ T-clothes'
                          : (conversation.customer_name || 'Khách hàng')}
                      </strong>
                      <span className="chat-conversation__badges">
                        {unread > 0 && (
                          <span className="chat-unread-pill" aria-label={`${unread} tin chưa đọc`}>
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                        {conversation.is_pinned && <Pin size={13} aria-label="Đã ghim" />}
                      </span>
                    </span>
                    <span className="chat-conversation__preview">
                      {latest?.sender_label ? `${latest.sender_label}: ` : ''}
                      {previewText}
                    </span>
                    <span className="chat-conversation__meta">
                      <span>{conversation.branch_name || 'Điều phối chung'}</span>
                      <span>· {conversation.status === 'OPEN' ? 'Đang xử lý' : 'Đã đóng'}</span>
                      <span>· {formatTime(conversation.last_message_at || conversation.updated_at)}</span>
                    </span>
                    {!customerView && (
                      <span className="chat-conversation__assignee">
                        {conversation.assigned_staff_name
                          ? `Phụ trách: ${conversation.assigned_staff_name}`
                          : 'Chưa có nhân viên nhận'}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="chat-empty">
              {customerView
                ? 'Bạn chưa có hội thoại nào. Gửi tin nhắn đầu tiên để được hỗ trợ.'
                : 'Không có hội thoại phù hợp trong phạm vi được phân công.'}
            </p>
          )}

          <p className={`chat-connection is-${chat.realtimeStatus.toLowerCase()}`} role="status">
            <Circle size={9} aria-hidden="true" />
            <span>
              {chat.realtimeStatus === 'SUBSCRIBED'
                ? 'Realtime đang hoạt động'
                : chat.realtimeStatus === 'DISCONNECTED'
                  ? 'Mất kết nối — tự động kết nối lại'
                  : 'Đang kết nối realtime...'}
            </span>
          </p>
        </aside>

        <section className="chat-thread" aria-label="Nội dung hội thoại">
          {showNewCustomerForm ? (
            <div className="chat-new-thread">
              <div className="chat-new-thread__head">
                <h2>Bắt đầu hội thoại với Hỗ trợ T-clothes</h2>
                <p>Chọn chi nhánh bạn muốn hỏi (hoặc để cửa hàng tự điều phối) và nhập nội dung bên dưới.</p>
                {chat.conversations.length > 0 && (
                  <button
                    type="button"
                    className="button button--outline"
                    onClick={() => chat.selectConversation(chat.conversations[0].id)}
                  >
                    Quay lại hội thoại gần nhất
                  </button>
                )}
              </div>

              <div className="chat-branch-picker">
                <label htmlFor="chat-page-branch-select">Chi nhánh cần hỗ trợ</label>
                <select
                  id="chat-page-branch-select"
                  value={chat.selectedBranchId}
                  onChange={(event) => chat.setSelectedBranchId(event.target.value)}
                >
                  <option value="">Để cửa hàng điều phối tự động</option>
                  {chat.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
                </select>
              </div>

              <ChatThreadMessages
                messages={[]}
                customerView
                role={chat.auth.role}
                userId={chat.auth.user?.id}
                canReply={chat.canReply}
                draft={chat.draft}
                onDraftChange={chat.setDraft}
                onSubmit={chat.submitMessage}
                onRetryMessage={chat.retryFailedMessage}
                onDiscardMessage={chat.discardFailedMessage}
                sending={chat.sending}
                failedNewThread={chat.failedNewThread}
                placeholder="Bạn cần T-clothes tư vấn về sản phẩm, size hay đơn hàng?"
                composerId="chat-page-new-composer"
              />
            </div>
          ) : active ? (
            <>
              <header className="chat-thread__header">
                <div className="chat-thread__title">
                  <strong>
                    {customerView
                      ? 'Hỗ trợ T-clothes'
                      : `${active.customer_name || 'Khách hàng'}${active.customer_email ? ` · ${active.customer_email}` : ''}`}
                  </strong>
                  <span className="chat-thread__sub">
                    <Building2 size={13} aria-hidden="true" />
                    <span>{active.branch_name || 'Điều phối chung'}</span>
                    <span>· {active.status === 'OPEN' ? 'Đang xử lý' : 'Đã đóng'}</span>
                    <span>· {chat.realtimeStatus === 'SUBSCRIBED' ? 'Trực tuyến' : 'Đang đồng bộ...'}</span>
                  </span>
                </div>

                <div className="chat-thread__actions">
                  {!customerView && !active.assigned_staff_id && active.status === 'OPEN' && (
                    <button
                      type="button"
                      className="button button--primary chat-close-button"
                      onClick={() => void chat.claimConversation()}
                    >
                      <Hand size={14} aria-hidden="true" />
                      <span>Nhận hỗ trợ</span>
                    </button>
                  )}
                  {chat.canPin && (
                    <button
                      type="button"
                      className="chat-action"
                      onClick={() => void chat.togglePinConversation()}
                      aria-label={active.is_pinned ? 'Bỏ ghim hội thoại' : 'Ghim hội thoại'}
                    >
                      {active.is_pinned ? <PinOff size={17} /> : <Pin size={17} />}
                    </button>
                  )}
                  {chat.canClose && (
                    <button
                      type="button"
                      className="button button--outline chat-close-button"
                      onClick={() => void chat.toggleStatusConversation()}
                    >
                      {active.status === 'OPEN' ? 'Đánh dấu đã đóng' : 'Mở lại'}
                    </button>
                  )}
                </div>
              </header>

              {chat.canAssign && (
                <div className="chat-assignment">
                  {chat.isOwner && (
                    <div className="chat-assignment__group">
                      <label htmlFor="chat-branch-assign">Chi nhánh xử lý</label>
                      <select
                        id="chat-branch-assign"
                        value={active.branch_id || ''}
                        onChange={(event) => void chat.assignConversation(event.target.value || null, null)}
                      >
                        <option value="">Chưa gán chi nhánh</option>
                        {chat.branches.map((branch) => (
                          <option key={branch.id} value={branch.id}>{branch.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="chat-assignment__group">
                    <label htmlFor="chat-assignee">Người phụ trách</label>
                    <select
                      id="chat-assignee"
                      value={active.assigned_staff_id || ''}
                      onChange={(event) =>
                        void chat.assignConversation(active.branch_id || null, event.target.value || null)
                      }
                    >
                      <option value="">Chưa phân công</option>
                      {assignableStaffForActive.map((person) => (
                        <option key={person.staff_id} value={person.staff_id}>
                          {person.full_name || person.email} ({person.branch_name})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <ChatThreadMessages
                messages={chat.messages}
                customerView={customerView}
                role={chat.auth.role}
                userId={chat.auth.user?.id}
                conversationStatus={active.status}
                canPinMessage={chat.canPinMessage}
                canReply={chat.canReply}
                draft={chat.draft}
                onDraftChange={chat.setDraft}
                onSubmit={chat.submitMessage}
                onRetryMessage={chat.retryFailedMessage}
                onDiscardMessage={chat.discardFailedMessage}
                onRecallMessage={chat.recallChatMessage}
                onTogglePinMessage={chat.togglePinMessage}
                recallingId={chat.recallingId}
                sending={chat.sending}
                loading={chat.messagesLoading}
                composerId="chat-page-composer"
              />

              {chat.canAddNote && (
                <section className="chat-notes" aria-label="Ghi chú nội bộ">
                  <h2><LockKeyhole size={14} aria-hidden="true" /> Ghi chú nội bộ (khách hàng không nhìn thấy)</h2>
                  {chat.notes.map((note) => (
                    <p className="chat-note" key={note.id}>
                      <span>
                        <strong>{note.author_name || 'Nội bộ'}</strong>
                        {note.author_role_label ? ` (${note.author_role_label})` : ''}: {note.body}
                      </span>
                      <small>{formatTime(note.created_at)}</small>
                    </p>
                  ))}
                  <form onSubmit={chat.submitNote}>
                    <input
                      aria-label="Thêm ghi chú nội bộ"
                      value={chat.noteDraft}
                      onChange={(event) => chat.setNoteDraft(event.target.value)}
                      maxLength={3000}
                      placeholder="Chỉ nhân sự được phân công và quản trị viên xem được..."
                    />
                    <button type="submit" className="button button--outline" disabled={chat.sending || !chat.noteDraft.trim()}>
                      <Send size={14} aria-hidden="true" /> Lưu ghi chú
                    </button>
                  </form>
                </section>
              )}
            </>
          ) : (
            <div className="chat-empty chat-thread__empty">
              <p>Chọn một hội thoại trong danh sách để xem nội dung và phản hồi.</p>
            </div>
          )}
        </section>
      </div>
    </section>
  )
}
