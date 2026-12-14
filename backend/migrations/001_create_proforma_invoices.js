require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const ProformaInvoice = require('../models/ProformaInvoice');
const ProformaCounter = require('../models/ProformaCounter');

async function migrate() {
  console.log('Starting migration: Create proforma_invoices collection & indexes...');
  const ok = await connectDB();
  if (!ok) {
    console.error('Migration failed: Could not connect to MongoDB.');
    process.exit(1);
  }

  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const names = collections.map((c) => c.name);

  if (!names.includes('proforma_invoices')) {
    await db.createCollection('proforma_invoices');
    console.log('Created collection: proforma_invoices');
  } else {
    console.log('Collection already exists: proforma_invoices');
  }

  if (!names.includes('proforma_counters')) {
    await db.createCollection('proforma_counters');
    console.log('Created collection: proforma_counters');
  } else {
    console.log('Collection already exists: proforma_counters');
  }

  await ProformaInvoice.syncIndexes();
  await ProformaCounter.syncIndexes();
  console.log('Synced indexes on proforma_invoices and proforma_counters.');

  // Verify existing tables are untouched
  const invoicesCount = names.includes('invoices') ? await db.collection('invoices').countDocuments() : 0;
  const proformaCount = await db.collection('proforma_invoices').countDocuments();
  console.log(`Verification -> invoices count: ${invoicesCount}, proforma_invoices count: ${proformaCount}`);

  await mongoose.disconnect();
  console.log('Migration complete.');
  process.exit(0);
}

migrate().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
