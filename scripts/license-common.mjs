import { homedir } from 'node:os'
import { join } from 'node:path'

/** Must match LICENSE_PREFIX in packages/core/src/license.ts. */
export const LICENSE_PREFIX = 'ECL1'

export function licenseKeyPath() {
  return process.env.EASYCHART_LICENSE_KEY || join(homedir(), '.easychart', 'license-ed25519.pem')
}

export function base64url(bytes) {
  return Buffer.from(bytes).toString('base64url')
}
