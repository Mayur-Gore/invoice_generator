const mongoose = require('mongoose');

// Atomic counter collection for concurrency-safe Proforma Invoice numbering per financial year
const proformaCounterSchema = new mongoose.Schema(
  {
    fy: { type: String, required: true, unique: true },
    seq: { type: Number, default: 0 }
  },
  {
    collection: 'proforma_counters',
    timestamps: true
  }
);

module.exports = mongoose.model('ProformaCounter', proformaCounterSchema, 'proforma_counters');
