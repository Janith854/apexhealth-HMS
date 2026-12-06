const { start } = require('./server');

start().catch((error) => {
  console.error('Unable to start ApexHealth API:', error.message);
  process.exitCode = 1;
});
