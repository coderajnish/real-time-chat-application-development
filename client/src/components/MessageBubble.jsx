import { memo } from 'react';

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * A single chat bubble.
 * - Own messages: right-aligned gradient bubble with delivery/read ticks.
 * - Other messages: left-aligned dark bubble with the sender's name.
 * Wrapped in memo so read-receipt updates re-render only the affected
 * bubble instead of the whole message list (keeps scrolling smooth).
 */
function MessageBubble({ message, isOwn, onDelete }) {
  const time = formatTime(message.timestamp);
  const fullDate = new Date(message.timestamp).toLocaleString();
  const isRead = message.readBy && message.readBy.length > 0;

  const handleDelete = () => {
    if (window.confirm('Unsend this message?')) {
      onDelete(message._id);
    }
  };

  return (
    <div className={`message-row ${isOwn ? 'message-row--own' : 'message-row--other'}`}>
      <div className={`bubble ${isOwn ? 'bubble--own' : 'bubble--other'}`}>
        {!isOwn && <div className="bubble__username">{message.username}</div>}
        <div className="bubble__text">{message.text}</div>
        <div className="bubble__meta">
          <span className="bubble__time" title={fullDate}>
            {time}
          </span>
          {isOwn && (
            <span
              className={`bubble__status ${isRead ? 'bubble__status--read' : ''}`}
              title={isRead ? `Read by ${message.readBy.join(', ')}` : 'Delivered to the server'}
            >
              {isRead ? '✓✓' : '✓'}
            </span>
          )}
          {isOwn && (
            <button
              type="button"
              className="bubble__delete"
              onClick={handleDelete}
              title="Unsend message"
              aria-label="Unsend message"
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(MessageBubble);
