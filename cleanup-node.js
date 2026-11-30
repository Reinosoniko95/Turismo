const { execSync } = require('child_process');

try {
  execSync('taskkill /F /IM node.exe', { stdio: 'inherit' });
  console.log('Killed stale node.exe process.');
} catch (error) {
  console.log('No stale node.exe process was running.');
}
