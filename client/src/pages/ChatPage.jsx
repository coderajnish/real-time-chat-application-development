import { useEffect, useState } from 'react';
import ChatWindow from '../components/ChatWindow.jsx';
import MessageInput from '../components/MessageInput.jsx';
import { useChat } from '../hooks/useChat.js';
import { useChatContext } from '../context/ChatContext.jsx';
import { messageService } from '../services/messageService.js';
import { API_URL, socket } from '../socket/socket.js';

/**
 * Main chat screen: sidebar (presence + server info) + message feed.
 */
export default function ChatPage() {
  const { username, isConnected, connectionError, onlineUsers, logout, connectSocket } = useChatContext();
  const {
    messages,
    isHistoryLoading,
    historyError,
    typingUsers,
    sendError,
    sendMessage,
    emitTyping,
    loadHistory,
    clearSendError,
    deleteMessage,
    clearMessages,
  } = useChat({ username });

  const [health, setHealth] = useState(null);

  useEffect(() => {
    let isActive = true;
    messageService
      .getHealth()
      .then((data) => {
        if (isActive) setHealth(data);
      })
      .catch(() => {
        if (isActive) setHealth(null);
      });
    return () => {
      isActive = false;
    };
  }, [isConnected]);

  // Live client count: the server broadcasts `clients:count` whenever
  // a tab connects or disconnects, so the sidebar number updates in
  // real time without needing a refresh.
  useEffect(() => {
    const handleClientsCount = ({ count }) => {
      setHealth((previous) => (previous ? { ...previous, connectedClients: count } : previous));
    };
    socket.on('clients:count', handleClientsCount);
    return () => {
      socket.off('clients:count', handleClientsCount);
    };
  }, []);

  const handleRetry = () => {
    connectSocket();
    messageService
      .getHealth()
      .then((data) => setHealth(data))
      .catch(() => setHealth(null));
  };

  const otherUsers = onlineUsers.filter((user) => user !== username);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <span className="sidebar__logo" aria-hidden="true">💬</span>
          <div>
            <div className="sidebar__title">ChatApp</div>
            <div className="sidebar__subtitle">Real-time room</div>
          </div>
        </div>

        <div className="sidebar__section">
          <div className="sidebar__section-title">Online now</div>
          {onlineUsers.length === 0 ? (
            <p className="sidebar__empty">No one else is online.</p>
          ) : (
            <ul className="online-list">
              {onlineUsers.map((user) => (
                <li key={user} className="online-list__item">
                  <span className={`online-dot ${user === username ? 'online-dot--self' : ''}`} aria-hidden="true" />
                  <span className="online-list__name">{user}</span>
                  {user === username && <span className="online-list__you">you</span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="sidebar__footer">
          <div className="server-chip">
            <span className={`server-chip__dot ${isConnected ? 'server-chip__dot--on' : 'server-chip__dot--off'}`} aria-hidden="true" />
            <span>{isConnected ? 'Connected' : 'Offline'}</span>
          </div>
          <div className="server-chip server-chip--muted">
            <span>Storage: {health ? health.storage : '…'}</span>
          </div>
          {health && health.connectedClients > 0 && (
            <div className="server-chip server-chip--muted">
              <span>{health.connectedClients} connected {health.connectedClients === 1 ? 'client' : 'clients'}</span>
            </div>
          )}
          <button className="logout-button" type="button" onClick={logout}>
            Log out ({username})
          </button>
          <button
            className="logout-button logout-button--danger"
            type="button"
            onClick={() => {
              if (window.confirm('Delete ALL messages for everyone? This cannot be undone.')) {
                clearMessages();
              }
            }}
          >
            Clear chat
          </button>
        </div>
      </aside>

      <main className="chat-main">
        <header className="chat-header">
          <div>
            <h1 className="chat-header__title">General chat</h1>
            <p className="chat-header__subtitle">
              {otherUsers.length > 0
                ? `Online: ${otherUsers.slice(0, 3).join(', ')}${otherUsers.length > 3 ? ` +${otherUsers.length - 3} more` : ''}`
                : 'You are the only one here'}
            </p>
          </div>
          <span className={`status-pill ${isConnected ? 'status-pill--on' : 'status-pill--off'}`}>
            <span className="status-pill__dot" aria-hidden="true" />
            {isConnected ? 'Live' : 'Reconnecting…'}
          </span>
        </header>

        {!isConnected && (
          <div className="connection-banner" role="alert">
            <span className="connection-banner__icon" aria-hidden="true">⚠</span>
            <div className="connection-banner__body">
              <strong>{connectionError ? 'Connection lost' : 'Connecting to the chat server…'}</strong>
              <span>
                {connectionError
                  ? `${connectionError} · Backend: ${API_URL}`
                  : 'Trying to reconnect automatically.'}
              </span>
              <span className="connection-banner__hint">
                The backend is not reachable. Start it locally with{' '}
                <code>cd server && npm install && npm run dev</code>, then click Retry now.
              </span>
            </div>
            <button type="button" className="connection-banner__retry" onClick={handleRetry}>
              Retry now
            </button>
          </div>
        )}

        <ChatWindow
          messages={messages}
          isHistoryLoading={isHistoryLoading}
          historyError={historyError}
          typingUsers={typingUsers}
          username={username}
          onRetryHistory={loadHistory}
          onDeleteMessage={deleteMessage}
        />

        <MessageInput
          onSend={sendMessage}
          onTyping={emitTyping}
          sendError={sendError}
          onDismissSendError={clearSendError}
          disabled={!isConnected}
        />
      </main>
    </div>
  );
}
