const express = require('express');
const router = express.Router();
const proformaOps = require('../db/proformaOperations');

function resolveProformaNo(param) {
  if (Array.isArray(param)) return decodeURIComponent(param.join('/'));
  return decodeURIComponent(String(param || ''));
}

/**
 * GET /api/proforma-invoices
 * List all proforma invoices from `proforma_invoices` collection only
 */
router.get('/', async (req, res) => {
  try {
    const { search, payStatus, limit, skip } = req.query;
    const records = await proformaOps.getAllProformaInvoices({ search, payStatus, limit, skip });
    res.json({
      success: true,
      count: records.length,
      data: records
    });
  } catch (error) {
    console.error('Error fetching proforma invoices:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/proforma-invoices/next-no
 * Get next sequential Proforma Invoice number (PI-001/2026-27)
 */
router.get('/next-no', async (req, res) => {
  try {
    const nextNo = await proformaOps.getNextProformaNumber();
    res.json({ success: true, nextNo });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/proforma-invoices/stats
 * Aggregate statistics from `proforma_invoices` collection only
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = await proformaOps.getProformaStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/proforma-invoices/id/:id
 */
router.get('/id/:id', async (req, res) => {
  try {
    const doc = await proformaOps.getProformaInvoiceById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Proforma Invoice not found.' });
    }
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /api/proforma-invoices/:proformaNo (supports unencoded slashes like PI-001/2026-27)
 */
router.get('/*proformaNo', async (req, res) => {
  try {
    const proformaNo = resolveProformaNo(req.params.proformaNo);
    const doc = await proformaOps.getProformaInvoiceByNo(proformaNo);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Proforma Invoice not found.' });
    }
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /api/proforma-invoices
 * Create or update a Proforma Invoice exclusively in `proforma_invoices`
 */
router.post('/', async (req, res) => {
  try {
    const saved = await proformaOps.saveProformaInvoice(req.body);
    res.status(200).json({
      success: true,
      message: `Proforma Invoice ${saved.proformaNo} successfully saved to proforma_invoices.`,
      data: saved
    });
  } catch (error) {
    console.error('Error saving proforma invoice:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/proforma-invoices/id/:id
 */
router.put('/id/:id', async (req, res) => {
  try {
    const updated = await proformaOps.updateProformaInvoiceById(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Proforma Invoice not found.' });
    }
    res.json({
      success: true,
      message: `Proforma Invoice ${updated.proformaNo} updated successfully.`,
      data: updated
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/proforma-invoices/*proformaNo
 */
router.put('/*proformaNo', async (req, res) => {
  try {
    const proformaNo = resolveProformaNo(req.params.proformaNo);
    const updated = await proformaOps.updateProformaInvoiceByNo(proformaNo, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Proforma Invoice not found.' });
    }
    res.json({
      success: true,
      message: `Proforma Invoice ${updated.proformaNo} updated successfully.`,
      data: updated
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/proforma-invoices/id/:id
 */
router.delete('/id/:id', async (req, res) => {
  try {
    const deleted = await proformaOps.deleteProformaInvoiceById(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Proforma Invoice not found.' });
    }
    res.json({
      success: true,
      message: `Proforma Invoice ${deleted.proformaNo} deleted successfully.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/proforma-invoices/*proformaNo
 */
router.delete('/*proformaNo', async (req, res) => {
  try {
    const proformaNo = resolveProformaNo(req.params.proformaNo);
    const deleted = await proformaOps.deleteProformaInvoiceByNo(proformaNo);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Proforma Invoice not found.' });
    }
    res.json({
      success: true,
      message: `Proforma Invoice ${proformaNo} deleted successfully.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
