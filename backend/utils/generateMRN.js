const Counter = require('../models/Counter');
const Patient = require('../models/Patient');

const generateMRN = async (session) => {
  const year = new Date().getFullYear();
  const counterId = `mrn-${year}`;

  const existingCounter = await Counter.findById(counterId).session(session || null);
  if (!existingCounter) {
    const existingCount = await Patient.countDocuments({
      mrn: new RegExp(`^MRN-${year}-`),
    }).session(session || null);

    await Counter.updateOne(
      { _id: counterId },
      { $setOnInsert: { seq: existingCount } },
      { upsert: true, session: session || undefined }
    );
  }

  const counter = await Counter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session: session || undefined }
  );

  return `MRN-${year}-${String(counter.seq).padStart(4, '0')}`;
};

module.exports = generateMRN;
