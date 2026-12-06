const path = require('path');
const mongoose = require('mongoose');

mongoose.set('autoIndex', false);
require('dotenv').config({ path: path.join(__dirname, '.env') });

const Invoice = require('./models/Invoice');

const migrate = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI must be set before running the invoice migration.');
  }
  await mongoose.connect(process.env.MONGO_URI);

  const collection = Invoice.collection;
  const indexes = await collection.indexes();
  const legacyAppointmentIndex = indexes.find((index) => (
    index.unique &&
    Object.keys(index.key).length === 1 &&
    index.key.appointment === 1
  ));
  if (legacyAppointmentIndex) {
    await collection.dropIndex(legacyAppointmentIndex.name);
  }

  const backfill = await collection.updateMany(
    { $or: [{ invoiceType: { $exists: false } }, { invoiceType: null }] },
    { $set: { invoiceType: 'CONSOLIDATED' } }
  );
  await collection.createIndex(
    { appointment: 1, invoiceType: 1 },
    { unique: true, name: 'appointment_1_invoiceType_1' }
  );
  await collection.createIndex(
    { transactionRef: 1 },
    { unique: true, sparse: true, name: 'transactionRef_1' }
  );

  console.log(`Invoice migration complete. Backfilled ${backfill.modifiedCount} existing invoice(s).`);
};

migrate()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error('Invoice migration failed:', error.message);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
