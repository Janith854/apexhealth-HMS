const Patient = require('../models/Patient');

const generateMRN = async (session) => {
  const countQuery = Patient.countDocuments();
  if (session) {
    countQuery.session(session);
  }
  const sequence = await countQuery.exec() + 1;
  const year = new Date().getFullYear();
  return `MRN-${year}-${String(sequence).padStart(4, '0')}`;
};

module.exports = generateMRN;
