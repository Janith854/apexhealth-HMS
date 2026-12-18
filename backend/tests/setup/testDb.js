const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replSet;

const connectTestDb = async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-for-apexhealth-hms';

  replSet = await MongoMemoryReplSet.create({
    binary: { version: process.env.MONGOMS_VERSION || '6.0.14' },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
};

const clearTestDb = async () => {
  const collections = mongoose.connection.collections;
  for (const collection of Object.values(collections)) {
    await collection.deleteMany({});
  }
};

const disconnectTestDb = async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
};

module.exports = {
  connectTestDb,
  clearTestDb,
  disconnectTestDb,
};
