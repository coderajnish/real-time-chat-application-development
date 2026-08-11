import { useState } from 'react';
import { useChatContext } from '../context/ChatContext.jsx';

const USERNAME_PATTERN = /^[A-Za-z0-9_\- ]{3,24}$/;

/**
 * Username-based login (no password).
 * The name is persisted in localStorage, so a page refresh keeps the
 * session alive and the chat history is re-fetched from the REST API.
 */
export default function LoginPage() {
  const { login } = useChatContext();
  const [username, setUsername] = useState('');
  const [error, setError] = useState(null);

  const handleSubmit = (event) => {
    event.preventDefault();
    const value = username.trim();
    if (!USERNAME_PATTERN.test(value)) {
      setError('Use 3–24 characters: letters, numbers, spaces, dashes or underscores.');
      return;
    }
    setError(null);
    login(value);
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-card__logo" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3C7.03 3 3 6.58 3 11c0 2.07.94 3.95 2.48 5.34L4.6 20l3.7-1.68c1.1.38 2.22.58 3.7.58 4.97 0 9-3.58 9-8s-4.03-8-9-8Z"
              stroke="url(#lg1)" strokeWidth="1.6" strokeLinejoin="round"
            />
            <path d="M8.5 10.5h7M8.5 13.5h4.5" stroke="url(#lg1)" strokeWidth="1.6" strokeLinecap="round" />
            <defs>
              <linearGradient id="lg1" x1="3" y1="3" x2="21" y2="21">
                <stop stopColor="#818cf8" />
                <stop offset="1" stopColor="#c084fc" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <h1 className="login-card__title">Welcome to ChatApp</h1>
        <p className="login-card__subtitle">Pick a username to join the conversation. No password needed.</p>

        <form className="login-card__form" onSubmit={handleSubmit}>
          <input
            className="login-card__input"
            type="text"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Ada_Lovelace"
            maxLength={24}
            autoFocus
            aria-label="Username"
            aria-invalid={Boolean(error)}
          />
          {error && (
            <p className="login-card__error" role="alert">
              {error}
            </p>
          )}
          <button className="login-card__submit" type="submit" disabled={!username.trim()}>
            Join chat
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 12h14m0 0-6-6m6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>

        <p className="login-card__hint">Tip: open the app in two browser tabs with different usernames to see real-time chat in action.</p>
      </div>
    </div>
  );
}
