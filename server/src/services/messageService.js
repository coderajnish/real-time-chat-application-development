import { Message } from '../models/Message.js';
import { dbState } from '../config/db.js';
import { ApiError } from '../middleware/errorHandler.js';

/**
 * ── In-memory fallback store ──────────────────────────────────────────
 * Used automatically when MongoDB is not configured or unreachable.
 * The public interface mirrors the MongoDB repository, so the service
 * layer can swap storage backends without any changes.
 */

const MAX_MEMORY_MESSAGES = 300;
const memoryMessages = [];
let memoryIdCounter = 0;

const memoryStore = {
  async list(limit) {
    return memoryMessages.slice(-limit).map((message) => ({ ...message }));
  },

  async create({ username, text }) {
    const message = {
      // Timestamp + counter keeps ids unique across server restarts
      // (a plain counter would collide with ids from a previous session,
      // silently replacing old messages in connected clients).
      _id: `mem_${Date.now().toString(36)}${(++memoryIdCounter).toString(36)}`,
      username,
      text,
      timestamp: new Date().toISOString(),
      readBy: [],
    };
    memoryMessages.push(message);
    if (memoryMessages.length > MAX_MEMORY_MESSAGES) {
      memoryMessages.shift();
    }
    return { ...message };
  },

  async markRead(messageId, username) {
    const message = memoryMessages.find((entry) => entry._id === messageId);
    if (!message) return null;
    if (!message.readBy.includes(username)) {
      message.readBy.push(username);
    }
    return { ...message };
  },

  async delete(messageId, username) {
    const index = memoryMessages.findIndex((entry) => entry._id === messageId);
    if (index === -1) return null;
    if (memoryMessages[index].username !== username) {
      throw new ApiError(403, 'You can only unsend your own messages.');
    }
    const [removed] = memoryMessages.splice(index, 1);
    return { ...removed };
  },

  clear() {
    memoryMessages.length = 0;
  },
};

/**
 * ── Input validation (shared by REST controllers and socket handlers) ──
 */

export function validateUsername(rawUsername) {
  const username = String(rawUsername ?? '').trim();
  if (username.length < 3) {
    throw new ApiError(400, 'Username must be at least 3 characters long.');
  }
  if (username.length > 24) {
    throw new ApiError(400, 'Username cannot exceed 24 characters.');
  }
  if (!/^[A-Za-z0-9_\- ]+$/.test(username)) {
    throw new ApiError(400, 'Username may only contain letters, numbers, spaces, dashes and underscores.');
  }
  return username;
}

export function validateText(rawText) {
  const text = String(rawText ?? '').trim();
  if (!text) {
    throw new ApiError(400, 'Message text cannot be empty.');
  }
  if (text.length > 1000) {
    throw new ApiError(400, 'Messages cannot exceed 1000 characters.');
  }
  return text;
}

/**
 * ── Message service ───────────────────────────────────────────────────
 * Single source of truth for message business logic.
 * Controllers and socket handlers stay thin and delegate here.
 */

function serialize(document) {
  return document && typeof document.toObject === 'function'
    ? document.toObject()
    : document;
}

export const messageService = {
  async getHistory(limit = 100) {
    if (dbState.mongoConnected) {
      try {
        const documents = await Message.find()
          .sort({ timestamp: -1 })
          .limit(limit);
        return documents.reverse().map(serialize);
      } catch {
        // Transient DB failure (e.g. connection dropped mid-query):
        // serve from memory instead of failing the whole request.
        return memoryStore.list(limit);
      }
    }
    return memoryStore.list(limit);
  },

  async createMessage({ username, text }) {
    if (dbState.mongoConnected) {
      try {
        const message = await Message.create({
          username,
          text,
          timestamp: new Date(),
        });
        return serialize(message);
      } catch {
        return memoryStore.create({ username, text });
      }
    }
    return memoryStore.create({ username, text });
  },

  async markMessageRead(messageId, username) {
    if (dbState.mongoConnected) {
      try {
        const message = await Message.findByIdAndUpdate(
          messageId,
          { $addToSet: { readBy: username } },
          { new: true }
        );
        return serialize(message);
      } catch {
        return memoryStore.markRead(messageId, username);
      }
    }
    return memoryStore.markRead(messageId, username);
  },

  async deleteMessage(messageId, username) {
    if (dbState.mongoConnected) {
      try {
        const message = await Message.findById(messageId);
        if (!message) return null;
        if (message.username !== username) {
          throw new ApiError(403, 'You can only unsend your own messages.');
        }
        await Message.findByIdAndDelete(messageId);
        return serialize(message);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        return memoryStore.delete(messageId, username);
      }
    }
    return memoryStore.delete(messageId, username);
  },

  async clearAllMessages() {
    if (dbState.mongoConnected) {
      try {
        await Message.deleteMany({});
      } catch {
        memoryStore.clear();
      }
      return;
    }
    memoryStore.clear();
  },
};
