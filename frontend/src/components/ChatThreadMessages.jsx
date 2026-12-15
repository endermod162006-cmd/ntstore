import { useEffect, useRef } from 'react'
import { Check, CheckCheck, Clock, LoaderCircle, Pin, PinOff, RefreshCw, RotateCcw, Send, Trash2 } from 'lucide-react'
import {
  CHAT_MESSAGE_MAX_LENGTH,
  RECALLED_MESSAGE_TEXT,
  canRecallChatMessage,
  formatMessageSenderDisplay,
} from '../utils/chatHelpers'

const formatTime = (value) => {
  if (!value) return ''
  try {
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
  } catch {
    return ''
  }
}

/**
 * Shared accessible thread message list and composer with retry, recall, and read-receipt states.
 */
export function ChatThreadMessages({
  messages,
  customerView = false,
  role = null,
  userId = null,
  conversationStatus = 'OPEN',
  canPinMessage = false,
  canReply = false,
  draft = '',
  onDraftChange,
  onSubmit,
  onRetryMessage,
  onDiscardMessage,
  onRecallMessage,
  onTogglePinMessage,
  recallingId = '',
  sending = false,
  loading = false,
  placeholder = 'Nhập tin nhắn...',
  disabledPlaceholder = 'Hội thoại đã được xử lý',
  composerId = 'chat-message-input',
  failedNewThread = null,
  compact = false,
}) {
  const endRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages.length, messages[messages.length - 1]?.body, failedNewThread?.clientMessageId])

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (draft.trim() && canReply && (!customerView || conversationStatus === 'OPEN') && !sending) {
        onSubmit?.(event)
      }
    }
  }

  const trimmedLength = draft.trim().length
  const overLimit = trimmedLength > CHAT_MESSAGE_MAX_LENGTH
  const composerDisabled = !canReply || (customerView && conversationStatus !== 'OPEN')

  return (
    <>
      <div
        ref={listRef}
        className={`chat-message-list ${compact ? 'is-compact' : ''}`}
        aria-live="polite"
        aria-relevant="additions text"
        role="log"
      >
        {loading && !messages.length && (
          <p className="chat-empty"><LoaderCircle size={16} className="spin" aria-hidden="true" /> Đang tải tin nhắn...</p>
        )}

        {messages.map((message) => {
          const isOwn = typeof message.is_own === 'boolean'
            ? message.is_own
            : Boolean(userId && message.sender_id === userId)
          const isRecalled = Boolean(message.is_recalled)
          const isSending = message.localStatus === 'sending'
          const isFailed = message.localStatus === 'failed'
          const senderLabel = formatMessageSenderDisplay({ message, customerView })
          const recallAllowed = canRecallChatMessage({
            message: { ...message, is_own: isOwn },
            role: role || (customerView ? 'CUSTOMER' : null),
            userId,
            conversationStatus,
          })

          return (
            <article
              key={message.id}
              className={`chat-message ${isOwn ? 'is-own' : ''} ${isRecalled ? 'is-recalled' : ''} ${isFailed ? 'is-failed' : ''}`}
            >
              <span className="chat-message__sender">{senderLabel}</span>
              <div className="chat-message__bubble">
                <p className={isRecalled ? 'chat-message__recalled-text' : undefined}>
                  {isRecalled ? RECALLED_MESSAGE_TEXT : message.body}
                </p>
                {!customerView && isRecalled && message.recalled_by_role && (
                  <small className="chat-message__audit-note">
                    Thu hồi bởi {message.recalled_by_name || message.recalled_by_role}
                  </small>
                )}
                <div className="chat-message__footer">
                  <span className="chat-message__time">
                    {isSending ? (
                      <><Clock size={11} aria-hidden="true" /> Đang gửi...</>
                    ) : isFailed ? (
                      <>Gửi thất bại</>
                    ) : (
                      <>
                        {formatTime(message.created_at)}
                        {message.is_pinned ? ' · Đã ghim' : ''}
                      </>
                    )}
                  </span>

                  {isOwn && !isSending && !isFailed && (
                    <span className="chat-message__receipt" aria-label={message.is_read_by_recipient ? 'Đã xem' : 'Đã gửi'}>
                      {message.is_read_by_recipient ? (
                        <><CheckCheck size={12} aria-hidden="true" /> Đã xem</>
                      ) : (
                        <><Check size={12} aria-hidden="true" /> Đã gửi</>
                      )}
                    </span>
                  )}
                </div>

                {isFailed && (
                  <div className="chat-message__retry-row" role="alert">
                    <span>{message.localError || 'Không gửi được tin nhắn.'}</span>
                    <div className="chat-message__retry-actions">
                      <button
                        type="button"
                        className="chat-inline-pill"
                        onClick={() => void onRetryMessage?.(message)}
                      >
                        <RefreshCw size={12} aria-hidden="true" /> Thử lại
                      </button>
                      <button
                        type="button"
                        className="chat-inline-pill chat-inline-pill--danger"
                        onClick={() => onDiscardMessage?.(message.id)}
                      >
                        <Trash2 size={12} aria-hidden="true" /> Bỏ
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {(recallAllowed || (canPinMessage && !isSending && !isFailed && !isRecalled)) && (
                <div className="chat-message__controls">
                  {recallAllowed && (
                    <button
                      type="button"
                      className="chat-msg-control"
                      disabled={recallingId === message.id}
                      onClick={() => void onRecallMessage?.(message.id)}
                      aria-label={`Thu hồi tin nhắn gửi lúc ${formatTime(message.created_at)}`}
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      <span>{recallingId === message.id ? 'Đang thu hồi...' : 'Thu hồi'}</span>
                    </button>
                  )}
                  {canPinMessage && !isSending && !isFailed && !isRecalled && (
                    <button
                      type="button"
                      className="chat-pin-message"
                      onClick={() => void onTogglePinMessage?.(message)}
                      aria-label={message.is_pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
                    >
                      {message.is_pinned ? <PinOff size={13} /> : <Pin size={13} />}
                    </button>
                  )}
                </div>
              )}
            </article>
          )
        })}

        {failedNewThread && (
          <article className="chat-message is-own is-failed">
            <span className="chat-message__sender">{customerView ? 'Bạn' : 'Nhân viên hỗ trợ'}</span>
            <div className="chat-message__bubble">
              <p>{failedNewThread.body}</p>
              <div className="chat-message__retry-row" role="alert">
                <span>{failedNewThread.error}</span>
                <div className="chat-message__retry-actions">
                  <button
                    type="button"
                    className="chat-inline-pill"
                    onClick={() => void onRetryMessage?.(failedNewThread)}
                  >
                    <RefreshCw size={12} aria-hidden="true" /> Thử lại
                  </button>
                  <button
                    type="button"
                    className="chat-inline-pill chat-inline-pill--danger"
                    onClick={() => onDiscardMessage?.(failedNewThread.clientMessageId)}
                  >
                    <Trash2 size={12} aria-hidden="true" /> Bỏ
                  </button>
                </div>
              </div>
            </div>
          </article>
        )}

        {!loading && !messages.length && !failedNewThread && (
          <p className="chat-empty">Chưa có tin nhắn nào trong hội thoại này.</p>
        )}
        <span ref={endRef} aria-hidden="true" />
      </div>

      <form className={`chat-composer ${compact ? 'is-compact' : ''}`} onSubmit={onSubmit}>
        <div className="chat-composer__field">
          <label className="sr-only" htmlFor={composerId}>Nội dung tin nhắn</label>
          <textarea
            id={composerId}
            value={draft}
            onChange={(event) => onDraftChange?.(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={compact ? 2 : 2}
            maxLength={CHAT_MESSAGE_MAX_LENGTH + 100}
            placeholder={composerDisabled && customerView && conversationStatus !== 'OPEN' ? disabledPlaceholder : placeholder}
            disabled={composerDisabled}
            aria-invalid={overLimit ? 'true' : undefined}
          />
          {trimmedLength > 4500 && (
            <span className={`chat-composer__counter ${overLimit ? 'is-over' : ''}`}>
              {trimmedLength}/{CHAT_MESSAGE_MAX_LENGTH}
            </span>
          )}
        </div>
        <button
          className="button button--primary"
          type="submit"
          disabled={!draft.trim() || overLimit || composerDisabled}
          aria-label="Gửi tin nhắn"
        >
          <Send size={16} aria-hidden="true" />
          <span>Gửi</span>
        </button>
      </form>
    </>
  )
}
