const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const bcrypt = require('bcrypt');

async function hiddenPrompt(label) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal so passwords can be hidden.');
  }
  return new Promise((resolve, reject) => {
    let value = '';
    process.stdout.write(label);
    const onData = (chunk) => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\u0003') { cleanup(); reject(new Error('Cancelled.')); return; }
        if (char === '\r' || char === '\n') { cleanup(); process.stdout.write('\n'); resolve(value); return; }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else if (char >= ' ') value += char;
      }
    };
    const cleanup = () => { process.stdin.off('data', onData); process.stdin.setRawMode(false); process.stdin.pause(); };
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', onData);
  });
}

(async () => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const accounts = {};
    for (let i = 1; i <= 2; i++) {
      const id = (await rl.question(`Account ${i} username: `)).trim();
      if (!/^[a-zA-Z0-9_-]{3,32}$/.test(id) || Object.hasOwn(accounts, id)) {
        throw new Error('Usernames must be unique and 3–32 characters (letters, numbers, _ or -).');
      }
      rl.pause();
      const password = await hiddenPrompt(`Account ${i} password (min 12 characters): `);
      if (password.length < 12) throw new Error('Use a password with at least 12 characters.');
      accounts[id] = await bcrypt.hash(password, 12);
    }
    const target = path.join(__dirname, '..', 'users.json');
    fs.writeFileSync(target, JSON.stringify(accounts, null, 2) + '\n', { mode: 0o600 });
    console.log('Created users.json with exactly two password hashes.');
    console.log('Keep users.json private; it is excluded from Git.');
  } finally { rl.close(); }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
