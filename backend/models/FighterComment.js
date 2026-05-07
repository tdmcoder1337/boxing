const mongoose = require('mongoose');

const fighterCommentSchema = new mongoose.Schema(
  {
    fighterSlug: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    userId: {
      type: String,
      required: true,
      index: true
    },
    userName: {
      type: String,
      required: true
    },
    username: {
      type: String,
      required: true
    },
    userAvatar: {
      type: String,
      default: ''
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true,
    collection: 'fighter_comments'
  }
);

module.exports = mongoose.model('FighterComment', fighterCommentSchema);
