const mongoose = require('mongoose');
const ProformaInvoice = require('../models/ProformaInvoice');
const ProformaCounter = require('../models/ProformaCounter');

const isConnected = () => mongoose.connection.readyState === 1;

function currentFY(d = new Date()) {
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

function formatProformaNo(seq, fy) {
  return `PI-${String(seq).padStart(3, '0')}/${fy}`;
}

function parseProformaNo(no, fy) {
  const re = new RegExp(`^\\s*PI-(\\d+)\\s*/\\s*(${fy})\\s*$`);
  const m = re.exec(String(no || ''));
  return m ? parseInt(m[1], 10) : 0;
}

/**
 * Sync and return the highest sequence number across proforma_invoices and proforma_counters for an FY.
 */
async function getMaxProformaSeq(fy) {
  const regex = new RegExp(`^PI-(\\d+)/${fy}$`);
  const [docs, counter] = await Promise.all([
    ProformaInvoice.find({ proformaNo: { $regex: regex } }).select('proformaNo').lean(),
    ProformaCounter.findOne({ fy }).lean()
  ]);

  let maxSeq = counter && counter.seq ? counter.seq : 0;
  for (const doc of docs) {
    const seq = parseProformaNo(doc.proformaNo, fy);
    if (seq > maxSeq) maxSeq = seq;
  }
  return maxSeq;
}

/**
 * Preview next sequential Proforma Invoice number (PI-001/2026-27) without consuming it.
 */
async function getNextProformaNumber() {
  const fy = currentFY();
  if (!isConnected()) {
    return formatProformaNo(1, fy);
  }
  const maxSeq = await getMaxProformaSeq(fy);
  return formatProformaNo(maxSeq + 1, fy);
}

/**
 * Atomically allocate a guaranteed-unique Proforma Invoice number for concurrent creations.
 */
async function allocateUniqueProformaNumber(fy = currentFY()) {
  const maxSeq = await getMaxProformaSeq(fy);

  // Ensure counter is at least maxSeq before incrementing
  await ProformaCounter.findOneAndUpdate(
    { fy },
    { $max: { seq: maxSeq } },
    { upsert: true }
  );

  for (let attempt = 0; attempt < 25; attempt++) {
    const updated = await ProformaCounter.findOneAndUpdate(
      { fy },
      { $inc: { seq: 1 } },
      { returnDocument: 'after', upsert: true }
    );
    const candidate = formatProformaNo(updated.seq, fy);
    const exists = await ProformaInvoice.exists({ proformaNo: candidate });
    if (!exists) {
      return candidate;
    }
  }
  throw new Error('Could not allocate a unique Proforma Invoice number.');
}

function r2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function buildProformaPayload(data, proformaNo) {
  const fromSrc = data.from || {};
  const billToSrc = data.billTo || {};
  const contactSrc = data.contactInfo || {};
  const bankSrc = data.bankDetails || {};

  const items = Array.isArray(data.items)
    ? data.items.map((it, idx) => {
        const amount = r2(Math.max(Number(it.amount) || 0, 0));
        const taxable = r2(it.taxable != null ? Number(it.taxable) : amount);
        const gst = Math.max(Number(it.gst != null ? it.gst : 18) || 0, 0);
        const cgstRate = r2(it.cgstRate != null ? Number(it.cgstRate) : gst / 2);
        const sgstRate = r2(it.sgstRate != null ? Number(it.sgstRate) : gst / 2);
        const cgstAmount = r2(it.cgstAmount != null ? Number(it.cgstAmount) : (taxable * cgstRate) / 100);
        const sgstAmount = r2(it.sgstAmount != null ? Number(it.sgstAmount) : (taxable * sgstRate) / 100);
        const totalAmount = r2(
          it.totalAmount != null ? Number(it.totalAmount) : taxable + cgstAmount + sgstAmount
        );
        return {
          sno: Number(it.sno) || idx + 1,
          desc: String(it.desc || ''),
          amount,
          taxable,
          gst,
          cgstRate,
          cgstAmount,
          sgstRate,
          sgstAmount,
          totalAmount
        };
      })
    : [];

  const totalsSrc = data.totals || {};

  return {
    proformaNo,
    date: String(data.date || ''),
    dateOfInvoice: String(data.dateOfInvoice || ''),
    payStatus: String(data.payStatus || ''),

    from: {
      name: String(fromSrc.name || data.fromName || 'Techwave Enterprises'),
      address: String(fromSrc.address || data.fromAddress || ''),
      gstin: String(fromSrc.gstin || data.fromGstin || ''),
      contact: String(fromSrc.contact || data.fromContact || ''),
      mobile: String(fromSrc.mobile || contactSrc.mobile || data.mobile || '+918356058098'),
      email: String(fromSrc.email || contactSrc.email || data.email || 'support@techwaveenterprises.com'),
      state: String(fromSrc.state || data.fromState || 'Maharashtra'),
      stateCode: String(fromSrc.stateCode || data.fromStateCode || '27')
    },

    billTo: {
      name: String(billToSrc.name || data.billName || ''),
      address: String(billToSrc.address || data.billAddress || ''),
      gstin: String(billToSrc.gstin || data.billGstin || ''),
      contact: String(billToSrc.contact || data.billContact || ''),
      state: String(billToSrc.state || data.billState || 'Maharashtra'),
      stateCode: String(billToSrc.stateCode || data.billStateCode || '27')
    },

    contactInfo: {
      mobile: String(contactSrc.mobile || fromSrc.mobile || data.mobile || '+918356058098'),
      email: String(contactSrc.email || fromSrc.email || data.email || 'support@techwaveenterprises.com')
    },

    bankDetails: {
      accountName: String(bankSrc.accountName || 'TECHWAVE ENTERPRISES'),
      accountNo: String(bankSrc.accountNo || '21290200007492'),
      ifscCode: String(bankSrc.ifscCode || 'FDRL0002129'),
      bankName: String(bankSrc.bankName || 'Federal Bank Ltd.')
    },

    items,
    freight: r2(Math.max(Number(data.freight) || 0, 0)),
    roundMode: data.roundMode === 'none' ? 'none' : 'auto',
    terms: String(data.terms || ''),
    orientation: data.orientation === 'landscape' ? 'landscape' : 'portrait',

    totals: {
      subTotal: r2(Number(totalsSrc.subTotal) || 0),
      totalTaxable: r2(Number(totalsSrc.totalTaxable) || 0),
      cgstTotal: r2(Number(totalsSrc.cgstTotal) || 0),
      sgstTotal: r2(Number(totalsSrc.sgstTotal) || 0),
      grossTotal: r2(Number(totalsSrc.grossTotal) || 0),
      roundOff: r2(Number(totalsSrc.roundOff) || 0),
      grandTotal: r2(Number(totalsSrc.grandTotal) || 0),
      grandTotalWords: String(totalsSrc.grandTotalWords || '')
    },

    rawFormState: data.rawFormState || data
  };
}

/**
 * Create a new Proforma Invoice or update an existing one exclusively in `proforma_invoices`.
 */
async function saveProformaInvoice(data) {
  if (!isConnected()) {
    throw new Error('Database is not connected. Please verify MongoDB credentials in .env.');
  }

  const requestedNo = String(data.proformaNo || '').trim();
  const isEdit = Boolean(data._id || data.isEdit);

  if (isEdit) {
    const filter = data._id ? { _id: data._id } : { proformaNo: requestedNo };
    if (!requestedNo && !data._id) {
      throw new Error('Proforma Invoice Number or ID is required for update.');
    }
    const existing = await ProformaInvoice.findOne(filter);
    const finalNo = requestedNo || (existing && existing.proformaNo) || (await allocateUniqueProformaNumber());
    const payload = buildProformaPayload(data, finalNo);
    const updated = await ProformaInvoice.findOneAndUpdate(
      filter,
      payload,
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );
    return updated;
  }

  // Creating a brand-new Proforma Invoice safely under concurrency
  const fy = currentFY();
  let proformaNo = requestedNo;

  for (let attempt = 0; attempt < 5; attempt++) {
    if (!proformaNo || (await ProformaInvoice.exists({ proformaNo }))) {
      proformaNo = await allocateUniqueProformaNumber(fy);
    }

    const seq = parseProformaNo(proformaNo, fy);
    if (seq > 0) {
      await ProformaCounter.findOneAndUpdate(
        { fy },
        { $max: { seq } },
        { upsert: true }
      );
    }

    const payload = buildProformaPayload(data, proformaNo);
    try {
      const created = await ProformaInvoice.create(payload);
      return created;
    } catch (err) {
      if (err && err.code === 11000) {
        proformaNo = '';
        continue;
      }
      throw err;
    }
  }

  throw new Error('Failed to create Proforma Invoice with a unique number after retries.');
}

async function updateProformaInvoiceById(id, data) {
  if (!isConnected()) throw new Error('Database is not connected.');
  const existing = await ProformaInvoice.findById(id);
  if (!existing) return null;
  const finalNo = String(data.proformaNo || existing.proformaNo).trim();
  const payload = buildProformaPayload(data, finalNo);
  return await ProformaInvoice.findByIdAndUpdate(id, payload, { returnDocument: 'after' });
}

async function updateProformaInvoiceByNo(proformaNo, data) {
  if (!isConnected()) throw new Error('Database is not connected.');
  const cleanNo = String(proformaNo || '').trim();
  const existing = await ProformaInvoice.findOne({ proformaNo: cleanNo });
  if (!existing) return null;
  const payload = buildProformaPayload(data, cleanNo);
  return await ProformaInvoice.findOneAndUpdate({ proformaNo: cleanNo }, payload, { returnDocument: 'after' });
}

async function getProformaInvoiceById(id) {
  if (!isConnected()) throw new Error('Database not connected.');
  return await ProformaInvoice.findById(id);
}

async function getProformaInvoiceByNo(proformaNo) {
  if (!isConnected()) throw new Error('Database not connected.');
  return await ProformaInvoice.findOne({ proformaNo: String(proformaNo).trim() });
}

async function getAllProformaInvoices(options = {}) {
  if (!isConnected()) return [];

  const filter = {};
  if (options.payStatus) {
    filter.payStatus = options.payStatus;
  }
  if (options.search) {
    const s = String(options.search).trim();
    filter.$or = [
      { proformaNo: { $regex: s, $options: 'i' } },
      { 'billTo.name': { $regex: s, $options: 'i' } },
      { 'billTo.gstin': { $regex: s, $options: 'i' } },
      { 'from.name': { $regex: s, $options: 'i' } }
    ];
  }

  const query = ProformaInvoice.find(filter).sort({ updatedAt: -1, createdAt: -1 });
  if (options.limit) query.limit(Number(options.limit));
  if (options.skip) query.skip(Number(options.skip));

  return await query.exec();
}

async function deleteProformaInvoiceById(id) {
  if (!isConnected()) throw new Error('Database not connected.');
  return await ProformaInvoice.findByIdAndDelete(id);
}

async function deleteProformaInvoiceByNo(proformaNo) {
  if (!isConnected()) throw new Error('Database not connected.');
  return await ProformaInvoice.findOneAndDelete({ proformaNo: String(proformaNo).trim() });
}

async function getProformaStats() {
  if (!isConnected()) return null;

  const totalProformaInvoices = await ProformaInvoice.countDocuments({});
  const agg = await ProformaInvoice.aggregate([
    {
      $group: {
        _id: null,
        totalTaxable: { $sum: '$totals.totalTaxable' },
        totalCgst: { $sum: '$totals.cgstTotal' },
        totalSgst: { $sum: '$totals.sgstTotal' },
        totalAmount: { $sum: '$totals.grandTotal' }
      }
    }
  ]);

  return {
    totalProformaInvoices,
    financials: agg[0] || { totalTaxable: 0, totalCgst: 0, totalSgst: 0, totalAmount: 0 }
  };
}

module.exports = {
  getNextProformaNumber,
  allocateUniqueProformaNumber,
  saveProformaInvoice,
  updateProformaInvoiceById,
  updateProformaInvoiceByNo,
  getProformaInvoiceById,
  getProformaInvoiceByNo,
  getAllProformaInvoices,
  deleteProformaInvoiceById,
  deleteProformaInvoiceByNo,
  getProformaStats
};
