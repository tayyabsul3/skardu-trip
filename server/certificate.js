// A certificate for playing on your own Wi-Fi: browsers allow the microphone only on https. It is made once, on
// this computer, and never leaves it. Browsers do not know it, so each player accepts a warning once
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const FOLDER = fileURLToPath(new URL('../.certificate', import.meta.url)); // not in git
const DAYS = 365;

/** addresses: the Wi-Fi addresses of this computer. Returns { key, cert }, or null without openssl. */
export async function certificate(addresses) {
  const [key, cert, list] = ['key.pem', 'cert.pem', 'addresses.txt'].map((name) => join(FOLDER, name));
  const names = ['DNS:localhost', 'IP:127.0.0.1', ...addresses.map((address) => `IP:${address}`)].join(',');
  const run = promisify(execFile);
  try {
    const isCurrent =
      existsSync(key) &&
      (await readFile(list, 'utf8').catch(() => '')) === names &&
      (await run('openssl', ['x509', '-in', cert, '-noout', '-checkend', '86400']).then(
        () => true,
        () => false,
      ));
    if (!isCurrent) {
      await mkdir(FOLDER, { recursive: true, mode: 0o700 });
      const kind = [
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        String(DAYS),
        '-subj',
        '/CN=Skardu Trip',
      ];
      const extra = ['-addext', `subjectAltName=${names}`, '-addext', 'extendedKeyUsage=serverAuth'];
      await run('openssl', ['req', ...kind, ...extra, '-keyout', key, '-out', cert]);
      await chmod(key, 0o600);
      await writeFile(list, names);
    }
    return { key: await readFile(key), cert: await readFile(cert) };
  } catch (error) {
    console.log(`No https, so no voice chat over Wi-Fi: ${error.message.split('\n')[0]}`);
    return null;
  }
}
