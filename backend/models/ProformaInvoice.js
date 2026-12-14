const mongoose = require('mongoose');

// Proforma Invoice Item Sub-schema (Description, Amount, Taxable Value, CGST, SGST, Total Amount)
const proformaItemSchema = new mongoose.Schema({
  sno: { type: Number, required: true, default: 1 },
  desc: { type: String, default: '' },
  amount: { type: Number, default: 0, min: 0 },
  taxable: { type: Number, default: 0, min: 0 },
  gst: { type: Number, default: 18, min: 0 },
  cgstRate: { type: Number, default: 0, min: 0 },
  cgstAmount: { type: Number, default: 0, min: 0 },
  sgstRate: { type: Number, default: 0, min: 0 },
  sgstAmount: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, default: 0, min: 0 }
});

// Separate Proforma Invoice Schema stored exclusively in the `proforma_invoices` collection
const proformaInvoiceSchema = new mongoose.Schema(
  {
    proformaNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    date: { type: String, default: '', index: true },
    dateOfInvoice: { type: String, default: '' },
    payStatus: { type: String, default: '', index: true },

    // FROM Information
    from: {
      name: { type: String, default: 'Techwave Enterprises' },
      address: { type: String, default: '' },
      gstin: { type: String, default: '' },
      contact: { type: String, default: '' },
      mobile: { type: String, default: '+918356058098' },
      email: { type: String, default: 'support@techwaveenterprises.com' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' }
    },

    // BILL TO Information
    billTo: {
      name: { type: String, default: '' },
      address: { type: String, default: '' },
      gstin: { type: String, default: '' },
      contact: { type: String, default: '' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' }
    },

    // Company Contact Information (Proforma-specific)
    contactInfo: {
      mobile: { type: String, default: '+918356058098' },
      email: { type: String, default: 'support@techwaveenterprises.com' }
    },

    // Bank Information
    bankDetails: {
      accountName: { type: String, default: 'TECHWAVE ENTERPRISES' },
      accountNo: { type: String, default: '21290200007492' },
      ifscCode: { type: String, default: 'FDRL0002129' },
      bankName: { type: String, default: 'Federal Bank Ltd.' }
    },

    // Itemized list
    items: [proformaItemSchema],

    // Calculations & Layout
    freight: { type: Number, default: 0, min: 0 },
    roundMode: { type: String, enum: ['auto', 'none'], default: 'auto' },
    terms: { type: String, default: '' },
    orientation: { type: String, enum: ['portrait', 'landscape'], default: 'portrait' },

    // Financial Totals Summary
    totals: {
      subTotal: { type: Number, default: 0 },
      totalTaxable: { type: Number, default: 0 },
      cgstTotal: { type: Number, default: 0 },
      sgstTotal: { type: Number, default: 0 },
      grossTotal: { type: Number, default: 0 },
      roundOff: { type: Number, default: 0 },
      grandTotal: { type: Number, default: 0 },
      grandTotalWords: { type: String, default: '' }
    },

    // Raw form state for round-trip editing
    rawFormState: { type: mongoose.Schema.Types.Mixed }
  },
  {
    collection: 'proforma_invoices',
    timestamps: true
  }
);

proformaInvoiceSchema.index({ createdAt: -1 });
proformaInvoiceSchema.index({ updatedAt: -1 });
proformaInvoiceSchema.index({ 'billTo.name': 1 });
proformaInvoiceSchema.index({ 'billTo.gstin': 1 });

module.exports = mongoose.model('ProformaInvoice', proformaInvoiceSchema, 'proforma_invoices');
