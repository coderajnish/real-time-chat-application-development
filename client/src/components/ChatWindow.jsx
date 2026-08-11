import { useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble.jsx';

/**
 * Scrollable message list with:
 * - loading state (history fetch via REST)
 * - error state with retry
 * - smart auto-scroll: follows the latest message when you are near the
 *   bottom (or when you send one yourself), but never yanks you away
 *   while you are reading older messages
 * - live typing indicator
 *
 * Auto-scroll uses a direct scrollTop jump (no smooth animation) so the
 * scrollbar never fights the user's drag — smooth-scrolling on every
 * incoming message makes the thumb feel sticky and laggy.
 */
export default function ChatWindow({ messages, isHistoryLoading, historyError, typingUsers, username, onRetryHistory, onDeleteMessage }) {
  const listRef = useRef(null);
  const nearBottomRef = useRef(true);
  const typingNames = Object.keys(typingUsers);

  const handleScroll = () => {
    const element = listRef.current;
    if (!element) return;
    const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
    nearBottomRef.current = distanceFromBottom < 120;
  };

  const isOwnLatest = messages.length > 0 && messages[messages.length - 1].username === username;

  useEffect(() => {
    if (!isHistoryLoading && (nearBottomRef.current || isOwnLatest)) {
      const element = listRef.current;
      if (element) {
        element.scrollTop = element.scrollHeight;
      }
      nearBottomRef.current = true;
    }
  }, [messages.length, typingNames.length, isHistoryLoading, isOwnLatest]);

  if (isHistoryLoading) {
    return (
      <div className="chat-window chat-window--state" role="status">
        <div className="spinner" aria-hidden="true" />
        <p className="state-label">Loading chat history…</p>
      </div>
    );
  }

  if (historyError) {
    return (
      <div className="chat-window chat-window--state" role="alert">
        <div className="state-icon" aria-hidden="true">📡</div>
        <p className="state-label">Could not load previous messages.</p>
        <p className="state-hint">{historyError}</p>
        <button className="retry-button" type="button" onClick={onRetryHistory}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="chat-window" ref={listRef} onScroll={handleScroll}>
      {messages.length === 0 && (
        <div className="chat-window__empty">
          <div className="empty-emoji" aria-hidden="true">👋</div>
          <p className="state-label">No messages yet</p>
          <p className="state-hint">Say hello — messages appear here in real time.</p>
        </div>
      )}

      {messages.map((message) => (
        <MessageBubble
          key={message._id}
          message={message}
          isOwn={message.username === username}
          onDelete={onDeleteMessage}
        />
      ))}

      {typingNames.length > 0 && (
        <div className="typing-row" aria-live="polite">
          <div className="typing-bubble">
            <span className="typing-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="typing-label">
              {typingNames.join(', ')} {typingNames.length > 1 ? 'are' : 'is'} typing…
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
