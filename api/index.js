const { app, connectMongo } = require('../backend/server');

module.exports = async (req, res) => {
  try {
    await connectMongo();
    return app(req, res);
  } catch (error) {
    console.error('MongoDB ulanishida xatolik:', error.message);
    return res.status(500).json({ message: "Server database bilan ulanib bo'lmadi." });
  }
};
