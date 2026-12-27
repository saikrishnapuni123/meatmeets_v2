import { createInterface } from 'readline/promises';
import { Writable } from 'stream';
import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/database';
import { AdminUser } from './models/AdminUser.model';

/** Asks without showing what is typed. */
async function askPassword() {
  process.stdout.write('Password (12 characters or more, not shown): ');
  const output = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const password = await rl.question('');
  rl.close();
  console.log();
  return password;
}

/** Creates an admin login, or changes its password. See README. */
async function main(email?: string) {
  if (!email?.includes('@')) throw new Error('Use: npm run admin -- you@example.com');
  const password = await askPassword();
  if (password.length < 12) throw new Error('Too short. Nothing was changed.');
  await connectDatabase();
  await AdminUser.findOneAndUpdate(
    { email: email.toLowerCase() },
    { passwordHash: await bcrypt.hash(password, 10), isActive: true },
    { upsert: true },
  );
  console.log(`${email.toLowerCase()} can now sign in to the admin app`);
}
main(process.argv[2]).then(
  () => process.exit(0),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
