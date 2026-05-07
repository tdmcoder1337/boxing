const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['image', 'video', 'audio'],
      required: true
    },
    name: {
      type: String,
      default: ''
    },
    url: {
      type: String,
      required: true
    }
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true
    },
    senderType: {
      type: String,
      enum: ['user', 'fighter'],
      required: true
    },
    senderName: {
      type: String,
      required: true
    },
    text: {
      type: String,
      default: ''
    },
    attachments: {
      type: [attachmentSchema],
      default: []
    },
    readByUser: {
      type: Boolean,
      default: false
    },
    readByFighter: {
      type: Boolean,
      default: false
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const chatThreadSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true
    },
    userName: {
      type: String,
      required: true
    },
    userUsername: {
      type: String,
      default: ''
    },
    userAvatar: {
      type: String,
      default: ''
    },
    userBio: {
      type: String,
      default: ''
    },
    fighterId: {
      type: Number,
      required: true
    },
    fighterSlug: {
      type: String,
      required: true,
      index: true
    },
    fighterName: {
      type: String,
      required: true
    },
    fighterImage: {
      type: String,
      default: ''
    },
    messages: {
      type: [messageSchema],
      default: []
    },
    unreadForAdmin: {
      type: Boolean,
      default: false
    },
    unreadForUser: {
      type: Boolean,
      default: false
    },
    lastMessageText: {
      type: String,
      default: ''
    },
    lastMessageAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true,
    collection: 'chat_threads'
  }
);

chatThreadSchema.index({ userId: 1, fighterSlug: 1 }, { unique: true });

module.exports = mongoose.model('ChatThread', chatThreadSchema);
