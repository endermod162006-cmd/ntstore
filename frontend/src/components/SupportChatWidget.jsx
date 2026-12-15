import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  ArrowUpRight,
  ChevronLeft,
  Circle,
  LogIn,
  MessageCircle,
  MessageSquarePlus,
  Minus,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { PERMISSION } from '../auth/permissions'
import { useSupportChat } from '../hooks/useSupportChat'
import { ChatThreadMessages } from './ChatThreadMessages'
import { RECALLED_MESSAGE_TEXT } from '../utils/chatHelpers'

/**
 * Compact storefront support chat launcher & floating drawer positioned at bottom-right.
 * Customer messages mask internal staff identities as "Hỗ trợ T-clothes" and hide when shopping modals open.
 */
export function SupportChatWidget({ suppressed = false }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [showListInWidget, setShowListInWidget] = useState(false)
  const launcherRef = useRef(null)
  const closeButtonRef = useRef(null)

  const isAuthenticated = auth.status === 'authenticated'
  const isCustomer = isAuthenticated && auth.hasPermission(PERMISSION.chatSend)
  const isStaff = isAuthenticated && !isCustomer && auth.hasPermission(PERMISSION.managementAccess)

  // Keep hook active only for authenticated users (customer or staff unread counter)
  const chat = useSupportChat({
    customerView: !isStaff,
    activeThreadAutoRead: isOpen && !showListInWidget && isCustomer,
  })

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        launcherRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      closeButtonRef.current?.focus({ preventScroll: true })
    }
  }, [isOpen])

  if (suppressed) return null

  const unread = chat.totalUnread
  const active = chat.activeConversation
  const showNewForm = isCustomer && (chat.creatingNew || (!active && !chat.loading))

  return (
    <div className={`chat-widget ${isOpen ? 'is-open' : ''}`}>
      {!isOpen && (
        <button
          ref={launcherRef}
          type="button"
          className="chat-widget__launcher"
          aria-expanded="false"
          aria-controls="tclothes-support-chat-panel"
          aria-label={unread > 0 ? `Mở chat Hỗ trợ T-clothes, ${unread} tin nhắn mới` : 'Mở chat Hỗ trợ T-clothes'}
          onClick={() => setIsOpen(true)}
        >
          <MessageCircle size={22} aria-hidden="true" />
          <span className="chat-widget__launcher-text">Hỗ trợ</span>
          {unread > 0 && (
            <span className="chat-widget__badge" aria-hidden="true">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      )}

      {isOpen && (
        <section
          id="tclothes-support-chat-panel"
          className="chat-widget__panel"
          role="dialog"
          aria-label="Hỗ trợ trực tuyến T-clothes"
        >
          <header className="chat-widget__header">
            <div className="chat-widget__title-wrap">
              {isCustomer && !showListInWidget && chat.conversations.length > 0 && (
                <button
                  type="button"
                  className="chat-widget__icon-btn"
                  aria-label="Xem danh sách hội thoại"
                  onClick={() => setShowListInWidget(true)}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
              )}
              <div>
                <strong>{isStaff ? 'Hộp thư nội bộ T-clothes' : 'Hỗ trợ T-clothes'}</strong>
                <span className={`chat-widget__status is-${chat.realtimeStatus.toLowerCase()}`}>
                  <Circle size={8} aria-hidden="true" />
                  {!isAuthenticated
                    ? 'Sẵn sàng hỗ trợ'
                    : chat.realtimeStatus === 'SUBSCRIBED'
                      ? 'Trực tuyến realtime'
                      : 'Đang đồng bộ...'}
                </span>
              </div>
            </div>

            <div className="chat-widget__header-actions">
              {isAuthenticated && (
                <Link
                  to={isStaff ? '/management/messages' : '/account/messages'}
                  className="chat-widget__icon-btn"
                  title="Mở trang tin nhắn đầy đủ"
                  aria-label="Mở trang tin nhắn đầy đủ"
                  onClick={() => setIsOpen(false)}
                >
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              )}
              <button
                ref={closeButtonRef}
                type="button"
                className="chat-widget__icon-btn"
                aria-label="Thu gọn khung chat"
                onClick={() => {
                  setIsOpen(false)
                  launcherRef.current?.focus()
                }}
              >
                {isCustomer ? <Minus size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
              </button>
            </div>
          </header>

          {!isAuthenticated ? (
            <div className="chat-widget__guest">
              <MessageCircle size={32} aria-hidden="true" />
              <h3>Xin chào! Bạn cần T-clothes hỗ trợ gì?</h3>
              <p>
                Vui lòng đăng nhập để gửi tin nhắn trực tiếp cho bộ phận Hỗ trợ T-clothes, nhận phản hồi theo thời gian thực và lưu lại lịch sử trao đổi.
              </p>
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  setIsOpen(false)
                  navigate('/dang-nhap?next=%2Faccount%2Fmessages')
                }}
              >
                <LogIn size={16} aria-hidden="true" />
                <span>Đăng nhập để nhắn tin</span>
              </button>
              <button
                type="button"
                className="button button--outline"
                onClick={() => {
                  setIsOpen(false)
                  navigate('/dang-ky')
                }}
              >
                Đăng ký tài khoản khách hàng
              </button>
            </div>
          ) : isStaff ? (
            <div className="chat-widget__guest">
              <MessageCircle size={32} aria-hidden="true" />
              <h3>Hộp thư nhân viên hỗ trợ</h3>
              <p>
                {unread > 0
                  ? `Hiện có ${unread} tin nhắn khách hàng chưa đọc trong phạm vi xử lý của bạn.`
                  : 'Mở hộp thư quản trị để xem danh sách hội thoại theo chi nhánh, phân công và trả lời khách hàng.'}
              </p>
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  setIsOpen(false)
                  navigate('/management/messages')
                }}
              >
                <ArrowUpRight size={16} aria-hidden="true" />
                <span>Mở hộp thư /management/messages</span>
              </button>
            </div>
          ) : (
            <div className="chat-widget__body">
              {chat.error && <p className="chat-widget__alert is-error" role="alert">{chat.error}</p>}
              {chat.notice && <p className="chat-widget__alert is-success" role="status">{chat.notice}</p>}

              {showListInWidget ? (
                <div className="chat-widget__list-view">
                  <div className="chat-widget__list-actions">
                    <button
                      type="button"
                      className="button button--primary"
                      onClick={() => {
                        chat.startNewConversation()
                        setShowListInWidget(false)
                      }}
                    >
                      <MessageSquarePlus size={15} aria-hidden="true" />
                      <span>Hội thoại mới</span>
                    </button>
                  </div>
                  <div className="chat-widget__thread-items">
                    {chat.conversations.map((conv) => {
                      const latest = conv.latest_message
                      const convUnread = conv.unread_count || 0
                      return (
                        <button
                          key={conv.id}
                          type="button"
                          className={`chat-conversation ${conv.id === chat.selectedId && !chat.creatingNew ? 'is-selected' : ''}`}
                          onClick={() => {
                            chat.selectConversation(conv.id)
                            setShowListInWidget(false)
                          }}
                        >
                          <span className="chat-conversation__top">
                            <strong>Hỗ trợ T-clothes</strong>
                            {convUnread > 0 && <span className="chat-unread-pill">{convUnread}</span>}
                          </span>
                          <span className="chat-conversation__preview">
                            {latest ? (latest.is_recalled ? RECALLED_MESSAGE_TEXT : latest.body) : 'Bắt đầu trao đổi'}
                          </span>
                          <span className="chat-conversation__meta">
                            {conv.branch_name || 'Điều phối chung'} · {conv.status === 'OPEN' ? 'Đang xử lý' : 'Đã đóng'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : showNewForm ? (
                <div className="chat-widget__new-form">
                  <div className="chat-branch-picker is-compact">
                    <label htmlFor="widget-branch-select">Chi nhánh cần hỏi</label>
                    <select
                      id="widget-branch-select"
                      value={chat.selectedBranchId}
                      onChange={(event) => chat.setSelectedBranchId(event.target.value)}
                    >
                      <option value="">Để cửa hàng tự điều phối</option>
                      {chat.branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>{branch.name}</option>
                      ))}
                    </select>
                  </div>
                  <ChatThreadMessages
                    compact
                    messages={[]}
                    customerView
                    role={auth.role}
                    userId={auth.user?.id}
                    canReply={chat.canReply}
                    draft={chat.draft}
                    onDraftChange={chat.setDraft}
                    onSubmit={chat.submitMessage}
                    onRetryMessage={chat.retryFailedMessage}
                    onDiscardMessage={chat.discardFailedMessage}
                    sending={chat.sending}
                    failedNewThread={chat.failedNewThread}
                    placeholder="Nhắn cho Hỗ trợ T-clothes..."
                    composerId="chat-widget-new-input"
                  />
                </div>
              ) : (
                <>
                  <div className="chat-widget__thread-bar">
                    <span>
                      {active?.branch_name || 'Điều phối chung'} · {active?.status === 'OPEN' ? 'Đang xử lý' : 'Đã đóng'}
                    </span>
                    <button
                      type="button"
                      className="chat-widget__new-link"
                      onClick={() => chat.startNewConversation()}
                    >
                      + Hội thoại mới
                    </button>
                  </div>
                  <ChatThreadMessages
                    compact
                    messages={chat.messages}
                    customerView
                    role={auth.role}
                    userId={auth.user?.id}
                    conversationStatus={active?.status || 'OPEN'}
                    canReply={chat.canReply}
                    draft={chat.draft}
                    onDraftChange={chat.setDraft}
                    onSubmit={chat.submitMessage}
                    onRetryMessage={chat.retryFailedMessage}
                    onDiscardMessage={chat.discardFailedMessage}
                    onRecallMessage={chat.recallChatMessage}
                    recallingId={chat.recallingId}
                    sending={chat.sending}
                    loading={chat.messagesLoading}
                    placeholder="Nhập tin nhắn..."
                    disabledPlaceholder="Hội thoại đã đóng — bấm '+ Hội thoại mới' nếu cần hỗ trợ"
                    composerId="chat-widget-composer"
                  />
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
