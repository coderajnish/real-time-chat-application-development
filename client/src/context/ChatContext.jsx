import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { socket } from '../socket/socket.js';

const ChatContext = createContext(null);

const USERNAME_STORAGE_KEY = 'chat-app:username';

/**
 * Global chat session state:
 * - username (persisted in localStorage so a refresh keeps you logged in)
 * - Socket.io connection status + connection errors
 * - Online users presence list (kept in sync via socket events)
 */
export function ChatProvider({ children }) {
  const [username, setUsername] = useState(() => localStorage.getItem(USERNAME_STORAGE_KEY) || null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);

  const usernameRef = useRef(username);
  usernameRef.current = username;

  /**
   * Joins the chat room with a guaranteed handshake:
   * emits `user:join` and waits for the server's ack before considering
   * the join complete. Retries a few times, then surfaces a clear error
   * so failures are never silent.
   */
  const joinChat = useCallback((name, attempt = 1) => {
    let settled = false;

    const retryOrFail = (message) => {
      if (settled) return;
      settled = true;
      if (attempt < 3) {
        setTimeout(() => {
          // Only retry while still connected — an emit on a disconnected
          // socket would be buffered and flushed on the NEXT login with
          // a stale username. The next 'connect' event rejoins anyway.
          if (socket.connected) {
            joinChat(name, attempt + 1);
          }
        }, 600);
      } else {
        setConnectionError(message);
      }
    };

    // Safety net: if the ack packet is lost (dropped connection), retry
    // instead of silently never joining.
    const ackTimeout = setTimeout(() => {
      retryOrFail('The chat server did not respond to the join request. Try again.');
    }, 2500);

    socket.emit('user:join', { username: name }, (response) => {
      clearTimeout(ackTimeout);
      if (settled) return;
      settled = true;
      if (response && response.ok) return;
      if (attempt < 3) {
        setTimeout(() => joinChat(name, attempt + 1), 600);
      } else {
        setConnectionError(
          response?.error || 'Could not join the chat room. Please log out and try again.'
        );
      }
    });
  }, []);

  useEffect(() => {
    const handleConnect = () => {
      setIsConnected(true);
      setConnectionError(null);
      if (usernameRef.current) {
        joinChat(usernameRef.current);
      }
    };

    const handleDisconnect = () => {
      setIsConnected(false);
      // Presence is meaningless without a connection — clear stale users
      // instead of showing a list of people who may no longer be online.
      setOnlineUsers([]);
    };

    const handleConnectError = (error) => {
      setIsConnected(false);
      setConnectionError(error?.message || 'Connection to the chat server failed.');
    };

    const handleUserList = ({ users }) => setOnlineUsers(users);
    const handleUserOnline = ({ username: name }) =>
      setOnlineUsers((previous) => (previous.includes(name) ? previous : [...previous, name]));
    const handleUserOffline = ({ username: name }) =>
      setOnlineUsers((previous) => previous.filter((user) => user !== name));

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('user:list', handleUserList);
    socket.on('user:online', handleUserOnline);
    socket.on('user:offline', handleUserOffline);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('user:list', handleUserList);
      socket.off('user:online', handleUserOnline);
      socket.off('user:offline', handleUserOffline);
    };
  }, []);

  // Connect the socket whenever a username is active — including page
  // refreshes where the username is restored from localStorage (login()
  // alone would never run again, leaving the socket disconnected).
  useEffect(() => {
    if (username) {
      socket.connect();
    }
  }, [username]);

  const login = useCallback((name) => {
    const trimmed = name.trim();
    localStorage.setItem(USERNAME_STORAGE_KEY, trimmed);
    setUsername(trimmed);
    socket.connect();
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(USERNAME_STORAGE_KEY);
    setUsername(null);
    setOnlineUsers([]);
    socket.disconnect();
  }, []);

  const connectSocket = useCallback(() => {
    socket.connect();
  }, []);

  const value = {
    username,
    isConnected,
    connectionError,
    onlineUsers,
    login,
    logout,
    connectSocket,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChatContext() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChatContext must be used inside a <ChatProvider>.');
  }
  return context;
}
