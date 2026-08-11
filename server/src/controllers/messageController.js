import { messageService, validateText, validateUsername } from '../services/messageService.js';
import { getIO } from '../sockets/chatSocket.js';

/**
 * GET /api/messages?limit=100
 * Returns chat history (oldest → newest), capped at 200 messages.
 */
export async function getMessages(req, res, next) {
  try {
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Math.min(Math.max(Number.isNaN(requestedLimit) ? 100 : requestedLimit, 1), 200);
    const messages = await messageService.getHistory(limit);
    res.json({ success: true, data: messages });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/messages
 * Persists a message and broadcasts it to every connected client
 * over Socket.io (so REST clients get real-time delivery too).
 */
export async function postMessage(req, res, next) {
  try {
    const username = validateUsername(req.body?.username);
    const text = validateText(req.body?.text);
    const message = await messageService.createMessage({ username, text });
    getIO()?.emit('message:new', { message });
    res.status(201).json({ success: true, data: message });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/messages/:id
 * Unsend a message. Only the sender may delete it (ownership check in
 * the service). Broadcasts `message:deleted` so every client removes
 * it from view in real time.
 */
export async function deleteMessage(req, res, next) {
  try {
    const username = validateUsername(req.body?.username);
    const message = await messageService.deleteMessage(req.params.id, username);
    if (!message) {
      return res.status(404).json({ success: false, error: 'Message not found or already deleted.' });
    }
    getIO()?.emit('message:deleted', { messageId: message._id });
    res.json({ success: true, data: { messageId: message._id } });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/messages
 * Clears the entire chat history. Broadcasts `messages:cleared` so
 * every client empties its message list in real time.
 */
export async function clearMessages(req, res, next) {
  try {
    await messageService.clearAllMessages();
    getIO()?.emit('messages:cleared');
    res.json({ success: true, data: { cleared: true } });
  } catch (error) {
    next(error);
  }
}
