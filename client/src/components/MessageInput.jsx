import { useRef, useState } from 'react';

const TYPING_EMIT_INTERVAL_MS = 1200;

/**
 * Composer bar: text input + send button.
 * Emits typing:start (throttled) while the user types and typing:stop
 * when the message is sent or the input loses focus.
 */
export default function MessageInput({ onSend, onTyping, sendError, onDismissSendError, disabled }) {
  const [text, setText] = useState('');
  const [isTypingActive, setIsTypingActive] = useState(false);
  const lastTypingEmitAt = useRef(0);
  // IME composition (Japanese/Chinese/Korean keyboards): pressing Enter to
  // confirm a candidate character fires a submit event — that must not
  // send a half-composed message.
  const isComposingRef = useRef(false);

  const stopTyping = () => {
    if (isTypingActive) {
      setIsTypingActive(false);
      onTyping(false);
    }
  };

  const handleChange = (event) => {
    const value = event.target.value;
    setText(value);
    if (!value.trim()) return;
    const now = Date.now();
    if (now - lastTypingEmitAt.current > TYPING_EMIT_INTERVAL_MS) {
      lastTypingEmitAt.current = now;
      setIsTypingActive(true);
      onTyping(true);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isComposingRef.current) return;
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value);
    setText('');
    stopTyping();
  };

  return (
    <form className="message-input" onSubmit={handleSubmit}>
      {sendError && (
        <div className="send-error" role="alert">
          <span>⚠ {sendError}</span>
          <button type="button" className="send-error__dismiss" onClick={onDismissSendError} aria-label="Dismiss error">
            ✕
          </button>
        </div>
      )}
      <div className="message-input__row">
        <input
          className="message-input__field"
          type="text"
          value={text}
          onChange={handleChange}
          onBlur={stopTyping}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
          }}
          placeholder={disabled ? 'Connecting to the chat…' : 'Type a message…'}
          maxLength={1000}
          disabled={disabled}
          aria-label="Message text"
        />
        <button
          className="message-input__send"
          type="submit"
          disabled={disabled || !text.trim()}
          aria-label="Send message"
        >
          Send
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M3.4 20.4 20.85 12.92a1 1 0 0 0 0-1.84L3.4 3.6a.98.98 0 0 0-1.39 1.05L3.5 11 16 12 3.5 13l-1.49 6.35a.98.98 0 0 0 1.39 1.05Z"
              fill="currentColor"
            />
          </svg>
        </button>
      </div>
    </form>
  );
}
