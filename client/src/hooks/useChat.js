import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../socket/socket.js';
import { messageService } from '../services/messageService.js';

const TYPING_TIMEOUT_MS = 3500;

/**
 * Core chat logic hook.
 * - Loads previous messages via REST (GET /api/messages).
 * - Subscribes to real-time socket events (message:new, typing, read receipts).
 * - Exposes sendMessage / typing emitters to the UI.
 */
export function useChat({ username }) {
  const [messages, setMessages] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);
  const [typingUsers, setTypingUsers] = useState({});
  const [sendError, setSendError] = useState(null);

  const typingTimeouts = useRef({});
  // Latest messages, readable from socket event handlers (a ref avoids
  // stale closures without re-subscribing on every message).
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const loadHistory = useCallback(async () => {
    setIsHistoryLoading(true);
    setHistoryError(null);
    try {
      const history = await messageService.getHistory(100);
      // Merge instead of replace: a real-time message that arrived while
      // the fetch was in flight must never be wiped out by the snapshot.
      setMessages((previous) => {
        if (previous.length === 0) return history;
        const idsInHistory = new Set(history.map((message) => message._id));
        const merged = [...history];
        previous.forEach((message) => {
          if (!idsInHistory.has(message._id)) merged.push(message);
        });
        return merged.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      });
      // Read receipts for history: senders should see ✓✓ once we have
      // actually loaded (and therefore seen) their messages.
      const unseenIds = history
        .filter((message) => message.username !== username && !(message.readBy || []).includes(username))
        .map((message) => message._id);
      if (unseenIds.length > 0 && socket.connected) {
        socket.emit('message:read:batch', { messageIds: unseenIds });
      }
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setIsHistoryLoading(false);
    }
  }, [username]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const upsertMessage = useCallback((incoming) => {
    setMessages((previous) => {
      const exists = previous.some((message) => message._id === incoming._id);
      if (!exists) return [...previous, incoming];
      return previous.map((message) => (message._id === incoming._id ? incoming : message));
    });
  }, []);

  const removeTypingUser = useCallback((name) => {
    setTypingUsers((previous) => {
      if (!(name in previous)) return previous;
      const next = { ...previous };
      delete next[name];
      return next;
    });
  }, []);

  useEffect(() => {
    const handleNewMessage = ({ message }) => {
      upsertMessage(message);
      // Read receipt: as soon as I see a message from someone else, tell the server.
      if (message.username !== username) {
        socket.emit('message:read', { messageId: message._id });
      }
    };

    const handleReadUpdate = ({ message }) => upsertMessage(message);

    const handleTypingStart = ({ username: name }) => {
      setTypingUsers((previous) => ({ ...previous, [name]: true }));
      clearTimeout(typingTimeouts.current[name]);
      typingTimeouts.current[name] = setTimeout(() => {
        removeTypingUser(name);
      }, TYPING_TIMEOUT_MS);
    };

    const handleTypingStop = ({ username: name }) => {
      clearTimeout(typingTimeouts.current[name]);
      removeTypingUser(name);
    };

    // If the socket connects AFTER history already loaded (e.g. slow
    // reconnect), mark the already-seen messages as read now — otherwise
    // their senders would never see ✓✓.
    const handleConnect = () => {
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

    // Real-time deletions: another client unsent a message or cleared
    // the whole chat — remove it locally, no refresh needed.
    const handleMessageDeleted = ({ messageId }) => {
      setMessages((previous) => previous.filter((message) => message._id !== messageId));
    };
    const handleMessagesCleared = () => setMessages([]);

    socket.on('connect', handleConnect);
    socket.on('message:new', handleNewMessage);
    socket.on('message:read:update', handleReadUpdate);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('message:deleted', handleMessageDeleted);
    socket.on('messages:cleared', handleMessagesCleared);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('message:new', handleNewMessage);
      socket.off('message:read:update', handleReadUpdate);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('message:deleted', handleMessageDeleted);
      socket.off('messages:cleared', handleMessagesCleared);
      Object.values(typingTimeouts.current).forEach(clearTimeout);
    };
  }, [username, upsertMessage, removeTypingUser]);

  const sendMessage = useCallback(
    (text) => {
      setSendError(null);
      if (!socket.connected) {
        setSendError('You are not connected to the chat server.');
        return false;
      }

      let settled = false;
      const fail = (message) => {
        if (settled) return;
        settled = true;
        setSendError(message);
      };
      // If the connection drops mid-request, the server's ack never
      // arrives — fail loudly instead of silently losing the message.
      const ackTimeout = setTimeout(() => {
        fail('The server did not confirm your message. Check your connection and try again.');
      }, 6000);

      socket.emit('message:send', { text }, (response) => {
        clearTimeout(ackTimeout);
        if (settled || (response && response.ok === true)) {
          settled = true;
          return;
        }

        const isJoinError =
          response?.error && response.error.toLowerCase().includes('join the chat');

        if (isJoinError) {
          // Self-heal: the server does not know us yet (e.g. it restarted
          // mid-session). Re-join and resend the message once. If the
          // connection dropped meanwhile, fail instead of buffering the
          // emit for the next connection.
          if (!socket.connected) {
            fail('Connection lost while sending. Please try again.');
            return;
          }
          socket.emit('user:join', { username }, (joinResponse) => {
            if (joinResponse && joinResponse.ok) {
              // The resent message needs its own safety net too.
              const retryTimeout = setTimeout(() => {
                fail('The server did not confirm your message. Check your connection and try again.');
              }, 6000);
              socket.emit('message:send', { text }, (retryResponse) => {
                clearTimeout(retryTimeout);
                if (retryResponse && retryResponse.ok === false) {
                  fail(retryResponse.error || 'The message could not be sent.');
                }
              });
            } else {
              fail((joinResponse && joinResponse.error) || 'Could not rejoin the chat room.');
            }
          });
          return;
        }

        fail(response?.error || 'The message could not be sent.');
      });
      return true;
    },
    [username]
  );

  const emitTyping = useCallback((isTyping) => {
    if (!socket.connected) return;
    socket.emit(isTyping ? 'typing:start' : 'typing:stop');
  }, []);

  const clearSendError = useCallback(() => setSendError(null), []);

  /**
   * Unsend one of your own messages (REST + live socket sync).
   */
  const deleteMessage = useCallback(
    async (messageId) => {
      setSendError(null);
      try {
        await messageService.deleteMessage(messageId, username);
        setMessages((previous) => previous.filter((message) => message._id !== messageId));
      } catch (error) {
        setSendError(error.message);
      }
    },
    [username]
  );

  /**
   * Clear the entire chat history (REST + live socket sync).
   */
  const clearMessages = useCallback(async () => {
    setSendError(null);
    try {
      await messageService.clearAllMessages();
      setMessages([]);
    } catch (error) {
      setSendError(error.message);
    }
  }, []);

  return {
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
  };
}
