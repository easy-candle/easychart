// Creates the Ed25519 key pair that signs EasyChart licenses.
// The private key never goes in a repo. Paste the printed public key into
// packages/core/src/license.ts (EASYCHART_LICENSE_PUBLIC_KEY).
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { licenseKeyPath } from './license-common.mjs'

const path = licenseKeyPath()
if (existsSync(path)) {
  console.error(`Refusing to overwrite ${path}. Every issued license depends on it.`)
  process.exit(1)
}

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
mkdirSync(dirname(path), { recursive: true })
writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })

const raw = publicKey.export({ format: 'jwk' }).x
console.log(`Private key: ${path}  (back it up; losing it means reissuing every license)`)
console.log(`Public key (EASYCHART_LICENSE_PUBLIC_KEY): ${raw}`)
