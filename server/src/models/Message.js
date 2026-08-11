import mongoose from 'mongoose';

/**
 * Message document.
 * readBy contains the usernames of users who have seen the message
 * (used for read receipts in the UI).
 */
const messageSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    trim: true,
    maxlength: 24,
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000,
  },
  timestamp: {
    type: Date,
    required: true,
    default: Date.now,
  },
  readBy: {
    type: [String],
    default: [],
  },
});

export const Message = mongoose.model('Message', messageSchema);
