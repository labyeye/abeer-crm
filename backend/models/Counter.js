const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: { type: String }, 
  seq: { type: Number, default: 0 },
  deletedNumbers: [{ type: Number }], 
});

module.exports = mongoose.model('Counter', counterSchema);
