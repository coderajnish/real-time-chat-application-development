import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';

/**
 * ── Root preview client ─────────────────────────────────────────────────
 * This is a self-contained mirror of the standalone client project
 * (see /client) so the hosted preview behaves exactly like the real app.
 * The canonical, structured frontend lives in `client/` and the backend
 * in `server/`. Start the server (`cd server && npm install && npm run dev`)
 * and this preview connects to it in real time.
 *
 * REST API  → fetch history   (GET  /api/messages)
 * Socket.io → real-time chat  (message:send / message:new / typing / presence)
 */

interface Message {
  _id: string;
  username: string;
  text: string;
  timestamp: string;
  readBy: string[];
}

interface SendAck {
  ok: boolean;
  message?: Message;
  error?: string;
}

interface HealthInfo {
  status: string;
  storage: string;
  storageNote?: string | null;
  connectedClients: number;
  uptimeSeconds: number;
}

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:5000';
const USERNAME_KEY = 'chat-app:username';
const TYPING_TIMEOUT_MS = 3500;

const socket: Socket = io(API_URL, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1200,
  reconnectionDelayMax: 5000,
  timeout: 10000,
});

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/* ─────────────────────────────── App root ─────────────────────────────── */

export default function App() {
  const [username, setUsername] = useState<string | null>(() => localStorage.getItem(USERNAME_KEY));

  const handleLogin = (name: string) => {
    localStorage.setItem(USERNAME_KEY, name);
    setUsername(name);
  };

  const handleLogout = () => {
    localStorage.removeItem(USERNAME_KEY);
    setUsername(null);
  };

  return username ? <ChatRoom username={username} onLogout={handleLogout} /> : <LoginScreen onLogin={handleLogin} />;
}

/* ─────────────────────────────── Login ────────────────────────────────── */

function LoginScreen({ onLogin }: { onLogin: (name: string) => void }) {
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pattern = /^[A-Za-z0-9_\- ]{3,24}$/;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = username.trim();
    if (!pattern.test(value)) {
      setError('Use 3–24 characters: letters, numbers, spaces, dashes or underscores.');
      return;
    }
    setError(null);
    onLogin(value);
  };

  return (
    <div
      className="flex h-dvh items-center justify-center p-5"
      style={{
        background:
          'radial-gradient(1000px 500px at 85% -10%, rgba(124,58,237,0.22), transparent 60%), radial-gradient(800px 400px at -10% 110%, rgba(79,70,229,0.2), transparent 60%), #0a0e1e',
      }}
    >
      <div className="w-full max-w-md rounded-3xl border border-indigo-900/60 bg-[#131a3a]/80 p-10 text-center shadow-[0_30px_80px_rgba(0,0,0,0.45),0_0_60px_rgba(99,102,241,0.1)] backdrop-blur-sm">
        <div className="mb-5 flex justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-3xl shadow-lg shadow-indigo-500/30">
            💬
          </span>
        </div>
        <h1 className="m-0 text-2xl font-extrabold tracking-tight text-slate-100">Welcome to ChatApp</h1>
        <p className="mt-2 mb-7 text-[13.5px] leading-relaxed text-slate-400">
          Pick a username to join the conversation. No password needed.
        </p>

        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
          <input
            className="rounded-2xl border border-indigo-900/70 bg-[#0f1430] px-4 py-3.5 text-center text-[15px] text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/20"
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
          />
          {error && <p className="m-0 text-[12.5px] text-red-400">{error}</p>}
          <button
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-3.5 text-[15px] font-bold text-white transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            type="submit"
            disabled={!username.trim()}
          >
            Join chat
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 12h14m0 0-6-6m6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>

        <p className="mt-6 text-xs leading-relaxed text-slate-500">
          Tip: open two browser tabs with different usernames to see real-time chat in action.
        </p>
      </div>
    </div>
  );
}

/* ─────────────────────────────── Chat room ────────────────────────────── */

function ChatRoom({ username, onLogout }: { username: string; onLogout: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const [sendError, setSendError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [inputText, setInputText] = useState('');
  const [isTypingActive, setIsTypingActive] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const typingTimeouts = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastTypingEmitAt = useRef(0);
  const nearBottomRef = useRef(true);
  // Latest messages, readable from socket handlers without stale closures.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  // IME composition guard: Enter used to confirm a candidate character
  // must not send a half-composed message.
  const isComposingRef = useRef(false);

  const handleListScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    nearBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
  };

  const upsertMessage = useCallback((incoming: Message) => {
    setMessages((previous) => {
      const exists = previous.some((message) => message._id === incoming._id);
      if (!exists) return [...previous, incoming];
      return previous.map((message) => (message._id === incoming._id ? incoming : message));
    });
  }, []);

  /* Load previous messages via REST */
  const loadHistory = useCallback(async () => {
    setIsHistoryLoading(true);
    setHistoryError(null);
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${API_URL}/api/messages?limit=100`, {
        signal: controller.signal,
      });
      clearTimeout(abortTimer);
      if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
      const payload = (await response.json()) as { success: boolean; data: Message[] };
      // Merge instead of replace: a real-time message that arrived while
      // the fetch was in flight must never be wiped out by the snapshot.
      setMessages((previous) => {
        if (previous.length === 0) return payload.data;
        const idsInHistory = new Set(payload.data.map((message) => message._id));
        const merged = [...payload.data];
        previous.forEach((message) => {
          if (!idsInHistory.has(message._id)) merged.push(message);
        });
        return merged.sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
      });
      // Read receipts for history: senders should see ✓✓ once we have
      // actually loaded (and therefore seen) their messages.
      const unseenIds = payload.data
        .filter(
          (message) =>
            message.username !== username && !(message.readBy || []).includes(username)
        )
        .map((message) => message._id);
      if (unseenIds.length > 0 && socket.connected) {
        socket.emit('message:read:batch', { messageIds: unseenIds });
      }
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === 'AbortError';
      setHistoryError(
        aborted
          ? 'The server took too long to respond. Is the backend running?'
          : error instanceof Error
            ? error.message
            : 'Could not load chat history.'
      );
    } finally {
      clearTimeout(abortTimer);
      setIsHistoryLoading(false);
    }
  }, [username]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  /* Socket lifecycle + real-time events */
  useEffect(() => {
    const joinChat = (name: string, attempt = 1) => {
      let settled = false;
      const retryOrFail = (message: string) => {
        if (settled) return;
        settled = true;
        if (attempt < 3) setTimeout(() => joinChat(name, attempt + 1), 600);
        else setConnectionError(message);
      };
      // Safety net: if the ack packet is lost, retry instead of silently
      // never joining the room.
      const ackTimeout = setTimeout(() => {
        retryOrFail('The chat server did not respond to the join request. Try again.');
      }, 2500);

      socket.emit('user:join', { username: name }, (response: SendAck) => {
        clearTimeout(ackTimeout);
        if (settled) return;
        settled = true;
        if (response?.ok) return;
        if (attempt < 3) setTimeout(() => joinChat(name, attempt + 1), 600);
        else
          setConnectionError(
            response?.error || 'Could not join the chat room. Please log out and try again.'
          );
      });
    };

    const handleConnect = () => {
      setIsConnected(true);
      setConnectionError(null);
      joinChat(username);
      // If history loaded before this connection (e.g. slow reconnect),
      // mark the already-seen messages as read now — otherwise their
      // senders would never see ✓✓.
      const unseenIds = messagesRef.current
        .filter(
          (message) =>
            message.username !== username && !(message.readBy || []).includes(username)
        )
        .map((message) => message._id);
      if (unseenIds.length > 0) {
        socket.emit('message:read:batch', { messageIds: unseenIds });
      }
    };
    const handleDisconnect = () => {
      setIsConnected(false);
      // Presence is meaningless without a connection — clear stale users.
      setOnlineUsers([]);
    };
    const handleConnectError = (error: Error) => {
      setIsConnected(false);
      setConnectionError(error?.message || 'Connection to the chat server failed.');
    };
    const handleNewMessage = (payload: { message: Message }) => {
      upsertMessage(payload.message);
      if (payload.message.username !== username) {
        socket.emit('message:read', { messageId: payload.message._id });
      }
    };
    const handleReadUpdate = (payload: { message: Message }) => upsertMessage(payload.message);
    const handleTypingStart = (payload: { username: string }) => {
      setTypingUsers((previous) => ({ ...previous, [payload.username]: true }));
      const existing = typingTimeouts.current[payload.username];
      if (existing) clearTimeout(existing);
      typingTimeouts.current[payload.username] = setTimeout(() => {
        setTypingUsers((previous) => {
          const next = { ...previous };
          delete next[payload.username];
          return next;
        });
      }, TYPING_TIMEOUT_MS);
    };
    const handleTypingStop = (payload: { username: string }) => {
      const existing = typingTimeouts.current[payload.username];
      if (existing) clearTimeout(existing);
      setTypingUsers((previous) => {
        const next = { ...previous };
        delete next[payload.username];
        return next;
      });
    };
    const handleUserList = (payload: { users: string[] }) => setOnlineUsers(payload.users);
    const handleUserOnline = (payload: { username: string }) =>
      setOnlineUsers((previous) => (previous.includes(payload.username) ? previous : [...previous, payload.username]));
    const handleUserOffline = (payload: { username: string }) =>
      setOnlineUsers((previous) => previous.filter((user) => user !== payload.username));
    // Live client count: server broadcasts whenever a tab connects or
    // disconnects, so the sidebar number stays current without refresh.
    const handleClientsCount = (payload: { count: number }) => {
      setHealth((previous) =>
        previous ? { ...previous, connectedClients: payload.count } : previous
      );
    };
    // Real-time deletions: another client unsent a message or cleared
    // the whole chat — remove it locally, no refresh needed.
    const handleMessageDeleted = (payload: { messageId: string }) => {
      setMessages((previous) => previous.filter((message) => message._id !== payload.messageId));
    };
    const handleMessagesCleared = () => setMessages([]);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('message:new', handleNewMessage);
    socket.on('message:read:update', handleReadUpdate);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('user:list', handleUserList);
    socket.on('user:online', handleUserOnline);
    socket.on('user:offline', handleUserOffline);
    socket.on('clients:count', handleClientsCount);
    socket.on('message:deleted', handleMessageDeleted);
    socket.on('messages:cleared', handleMessagesCleared);

    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('message:new', handleNewMessage);
      socket.off('message:read:update', handleReadUpdate);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('user:list', handleUserList);
      socket.off('user:online', handleUserOnline);
      socket.off('user:offline', handleUserOffline);
      socket.off('clients:count', handleClientsCount);
      socket.off('message:deleted', handleMessageDeleted);
      socket.off('messages:cleared', handleMessagesCleared);
      Object.values(typingTimeouts.current).forEach((timeout) => clearTimeout(timeout));
      socket.disconnect();
    };
  }, [username, upsertMessage]);

  /* Server health (storage backend + client count) */
  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 5000);
    fetch(`${API_URL}/api/health`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (isActive && payload) setHealth(payload.data as HealthInfo);
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(abortTimer));
    return () => {
      isActive = false;
      clearTimeout(abortTimer);
      controller.abort();
    };
  }, [isConnected]);

  const handleRetry = () => {
    socket.connect();
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 5000);
    fetch(`${API_URL}/api/health`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (payload) setHealth(payload.data as HealthInfo);
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(abortTimer));
  };

  /* Smart auto-scroll: follow the latest message when near the bottom or
     when sending one yourself, but never yank the user while reading
     older messages. Uses a direct scrollTop jump (no smooth animation)
     so the scrollbar never fights the user's drag. */
  useEffect(() => {
    const isOwnLatest = messages.length > 0 && messages[messages.length - 1].username === username;
    if (!isHistoryLoading && (nearBottomRef.current || isOwnLatest)) {
      const element = listRef.current;
      if (element) {
        element.scrollTop = element.scrollHeight;
      }
      nearBottomRef.current = true;
    }
  }, [messages.length, typingUsers, isHistoryLoading, username]);

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault();
    if (isComposingRef.current) return;
    const text = inputText.trim();
    if (!text || !isConnected) return;
    setSendError(null);

    const trySend = (retried = false) => {
      let settled = false;
      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        setSendError(message);
      };
      // If the connection drops mid-request, the server's ack never
      // arrives — fail loudly instead of silently losing the message.
      const ackTimeout = setTimeout(() => {
        fail('The server did not confirm your message. Check your connection and try again.');
      }, 6000);

      socket.emit('message:send', { text }, (response: SendAck) => {
        clearTimeout(ackTimeout);
        if (settled || response?.ok) {
          settled = true;
          return;
        }
        const isJoinError =
          response?.error && response.error.toLowerCase().includes('join the chat');
        if (isJoinError && !retried) {
          // Self-heal: the server does not know us yet (e.g. it restarted).
          // Re-join and resend the message once.
          socket.emit('user:join', { username }, (joinResponse: SendAck) => {
            if (joinResponse?.ok) {
              // The resent message needs its own safety net too.
              const retryTimeout = setTimeout(() => {
                fail('The server did not confirm your message. Check your connection and try again.');
              }, 6000);
              socket.emit('message:send', { text }, (retryResponse: SendAck) => {
                clearTimeout(retryTimeout);
                if (retryResponse && retryResponse.ok === false) {
                  fail(retryResponse.error ?? 'The message could not be sent.');
                }
              });
            } else fail(joinResponse?.error ?? 'Could not rejoin the chat room.');
          });
          return;
        }
        fail(response?.error ?? 'The message could not be sent.');
      });
    };

    trySend();
    setInputText('');
    stopTyping();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setInputText(value);
    if (!value.trim() || !isConnected) return;
    const now = Date.now();
    if (now - lastTypingEmitAt.current > 1200) {
      lastTypingEmitAt.current = now;
      setIsTypingActive(true);
      socket.emit('typing:start');
    }
  };

  const stopTyping = () => {
    if (isTypingActive) {
      setIsTypingActive(false);
      socket.emit('typing:stop');
    }
  };

  const handleUnsend = async (messageId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/messages/${messageId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || 'Could not unsend the message.');
      }
      setMessages((previous) => previous.filter((message) => message._id !== messageId));
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Could not unsend the message.');
    }
  };

  const handleClearAll = async () => {
    try {
      const response = await fetch(`${API_URL}/api/messages`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || 'Could not clear the chat.');
      }
      setMessages([]);
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Could not clear the chat.');
    }
  };

  const typingNames = Object.keys(typingUsers);
  const otherUsers = onlineUsers.filter((user) => user !== username);

  return (
    <div
      className="flex h-dvh gap-3.5 p-3.5"
      style={{
        background:
          'radial-gradient(1000px 500px at 85% -10%, rgba(124,58,237,0.2), transparent 60%), radial-gradient(800px 400px at -10% 110%, rgba(79,70,229,0.18), transparent 60%), #0a0e1e',
      }}
    >
      {/* ── Sidebar ── */}
      <aside className="hidden w-[272px] flex-col rounded-[20px] border border-indigo-900/60 bg-[#131a3a]/70 p-5 backdrop-blur-sm md:flex">
        <div className="flex items-center gap-3 border-b border-indigo-900/60 pb-4">
          <span className="text-[26px]">💬</span>
          <div>
            <div className="text-[17px] font-bold text-slate-100">ChatApp</div>
            <div className="text-xs text-slate-500">Real-time room</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-5">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[1.2px] text-slate-500">Online now</div>
          {onlineUsers.length === 0 ? (
            <p className="text-[13px] text-slate-500">No one else is online.</p>
          ) : (
            <ul className="flex list-none flex-col gap-2.5 p-0">
              {onlineUsers.map((user) => (
                <li key={user} className="flex items-center gap-2.5 text-sm text-slate-200">
                  <span
                    className={`h-[9px] w-[9px] rounded-full ${
                      user === username ? 'bg-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.8)]' : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                    } animate-pulse`}
                  />
                  <span className="truncate">{user}</span>
                  {user === username && (
                    <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                      you
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-indigo-900/60 pt-3.5">
          <div className="flex w-fit items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-400">
            <span className={`h-[7px] w-[7px] rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-red-400'}`} />
            {isConnected ? 'Connected' : 'Offline'}
          </div>
          <div className="flex w-fit items-center gap-2 rounded-full border border-indigo-900/60 bg-indigo-500/5 px-2.5 py-1 text-xs text-slate-500">
            Storage: {health ? health.storage : '…'}
          </div>
          <button
            className="mt-1 rounded-xl border border-indigo-900/60 bg-transparent px-3 py-2 text-[13px] font-semibold text-slate-500 transition hover:border-red-500/50 hover:bg-red-500/5 hover:text-red-400"
            type="button"
            onClick={onLogout}
          >
            Log out ({username})
          </button>
          <button
            className="rounded-xl border border-red-500/35 bg-transparent px-3 py-2 text-[13px] font-semibold text-red-400 transition hover:border-red-500/60 hover:bg-red-500/15"
            type="button"
            onClick={() => {
              if (window.confirm('Delete ALL messages for everyone? This cannot be undone.')) {
                handleClearAll();
              }
            }}
          >
            Clear chat
          </button>
        </div>
      </aside>

      {/* ── Main column ── */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-indigo-900/60 bg-[#131a3a]/50 backdrop-blur-sm">
        <header className="flex items-center justify-between border-b border-indigo-900/60 bg-[#0a0e1e]/40 px-5 py-4">
          <div>
            <h1 className="m-0 text-[17px] font-bold text-slate-100">General chat</h1>
            <p className="m-0 mt-0.5 text-[12.5px] text-slate-500">
              {otherUsers.length > 0
                ? `Online: ${otherUsers.slice(0, 3).join(', ')}${otherUsers.length > 3 ? ` +${otherUsers.length - 3} more` : ''}`
                : 'You are the only one here'}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              isConnected
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border border-amber-500/30 bg-amber-500/10 text-amber-400'
            }`}
          >
            <span className="h-[7px] w-[7px] animate-pulse rounded-full bg-current" />
            {isConnected ? 'Live' : 'Reconnecting…'}
          </span>
        </header>

        {!isConnected && (
          <div className="mx-3.5 mt-3 flex items-center gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-300">
            <span aria-hidden="true">⚠</span>
            <div className="flex flex-1 flex-col">
              <strong>{connectionError ? 'Connection lost' : 'Connecting to the chat server…'}</strong>
              <span className="text-xs text-slate-500">
                {connectionError
                  ? `${connectionError} · Backend: ${API_URL}`
                  : 'Trying to reconnect automatically.'}
              </span>
              <span className="mt-0.5 text-[11.5px] leading-snug text-slate-500">
                Start the backend locally with{' '}
                <code className="rounded bg-slate-700/40 px-1.5 py-0.5 text-[11px] text-slate-200">
                  cd server && npm install && npm run dev
                </code>{' '}
                and click Retry now.
              </span>
            </div>
            <button
              className="shrink-0 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/25"
              type="button"
              onClick={handleRetry}
            >
              Retry now
            </button>
          </div>
        )}

        {/* ── Message list ── */}
        <div
          ref={listRef}
          className="chat-scroll flex flex-1 flex-col gap-2.5 overflow-y-auto px-5 pb-2 pt-5"
          onScroll={handleListScroll}
        >
          {isHistoryLoading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2" role="status">
              <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-indigo-900/70 border-t-indigo-500" />
              <p className="m-0 text-sm font-semibold text-slate-400">Loading chat history…</p>
            </div>
          ) : historyError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center" role="alert">
              <div className="text-3xl" aria-hidden="true">📡</div>
              <p className="m-0 text-sm font-semibold text-slate-300">Could not load previous messages.</p>
              <p className="m-0 max-w-xs text-[12.5px] text-slate-500">{historyError}</p>
              <button
                className="mt-2.5 rounded-xl bg-indigo-600 px-5 py-2 text-[13px] font-semibold text-white transition hover:brightness-110"
                type="button"
                onClick={() => loadHistory()}
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {messages.length === 0 && (
                <div className="m-auto text-center">
                  <div className="mb-1 text-4xl" aria-hidden="true">👋</div>
                  <p className="m-0 text-sm font-semibold text-slate-300">No messages yet</p>
                  <p className="m-0 text-[12.5px] text-slate-500">Say hello — messages appear here in real time.</p>
                </div>
              )}

              {messages.map((message) => {
                const isOwn = message.username === username;
                const isRead = message.readBy.length > 0;
                return (
                  <div key={message._id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`group flex max-w-[72%] flex-col gap-1 rounded-2xl px-3.5 pb-1.5 pt-2.5 md:max-w-[62%] ${
                        isOwn
                          ? 'rounded-br-md bg-gradient-to-br from-indigo-500 to-purple-600 shadow-[0_4px_18px_rgba(99,102,241,0.28)]'
                          : 'rounded-bl-md border border-indigo-900/60 bg-[#1b2347]'
                      }`}
                    >
                      {!isOwn && <div className="text-[11.5px] font-bold text-indigo-300">{message.username}</div>}
                      <div className="text-sm leading-relaxed text-slate-100 break-words">{message.text}</div>
                      <div className="flex items-center gap-1 text-[10.5px] opacity-65">
                        <span title={new Date(message.timestamp).toLocaleString()}>{formatTime(message.timestamp)}</span>
                        {isOwn && (
                          <span className={isRead ? 'text-sky-300' : ''} title={isRead ? `Read by ${message.readBy.join(', ')}` : 'Delivered to the server'}>
                            {isRead ? '✓✓' : '✓'}
                          </span>
                        )}
                        {isOwn && (
                          <button
                            className="cursor-pointer border-none bg-transparent p-0 text-[11px] text-slate-400 transition hover:text-red-300 max-md:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                            type="button"
                            title="Unsend message"
                            aria-label="Unsend message"
                            onClick={() => {
                              if (window.confirm('Unsend this message?')) handleUnsend(message._id);
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {typingNames.length > 0 && (
                <div className="flex justify-start" aria-live="polite">
                  <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md border border-indigo-900/60 bg-[#1b2347] px-3.5 py-2.5">
                    <span className="flex gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:0ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:300ms]" />
                    </span>
                    <span className="text-xs text-slate-500">
                      {typingNames.join(', ')} {typingNames.length > 1 ? 'are' : 'is'} typing…
                    </span>
                  </div>
                </div>
              )}

            </>
          )}
        </div>

        {/* ── Composer ── */}
        <form className="border-t border-indigo-900/60 bg-[#0a0e1e]/40 px-4 pb-4 pt-3" onSubmit={handleSend}>
          {sendError && (
            <div className="mb-2.5 flex items-center justify-between gap-2.5 rounded-xl border border-red-500/30 bg-red-500/8 px-3 py-2 text-[12.5px] text-red-400">
              <span>⚠ {sendError}</span>
              <button className="text-[13px] text-red-400" type="button" onClick={() => setSendError(null)} aria-label="Dismiss error">
                ✕
              </button>
            </div>
          )}
          <div className="flex gap-2.5">
            <input
              className="flex-1 rounded-2xl border border-indigo-900/70 bg-[#131a3a] px-4 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 disabled:opacity-55"
              type="text"
              value={inputText}
              onChange={handleInputChange}
              onBlur={stopTyping}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false;
              }}
              placeholder={isConnected ? 'Type a message…' : 'Connecting to the chat…'}
              maxLength={1000}
              disabled={!isConnected}
              aria-label="Message text"
            />
            <button
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
              type="submit"
              disabled={!isConnected || !inputText.trim()}
            >
              Send
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3.4 20.4 20.85 12.92a1 1 0 0 0 0-1.84L3.4 3.6a.98.98 0 0 0-1.39 1.05L3.5 11 16 12 3.5 13l-1.49 6.35a.98.98 0 0 0 1.39 1.05Z" fill="currentColor" />
              </svg>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
