const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: { type: String }, // key e.g., 'booking_2024-2025'
  seq: { type: Number, default: 0 },
  deletedNumbers: [{ type: Number }], // Track deleted booking numbers for reuse
});

module.exports = mongoose.model('Counter', counterSchema);
