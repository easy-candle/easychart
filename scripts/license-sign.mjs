// Issues a license token.
//   yarn license:sign --customer "Acme" --plan pro --days 365 --domain acme.com --domain acme.dev
//   yarn license:sign --customer "Easy Candle" --plan internal --app-id com.easycandle.app
// Omit --days for a license that never expires.
import { createPrivateKey, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { base64url, LICENSE_PREFIX, licenseKeyPath } from './license-common.mjs'

const { values } = parseArgs({
  options: {
    customer: { type: 'string' },
    plan: { type: 'string', default: 'standard' },
    days: { type: 'string' },
    domain: { type: 'string', multiple: true, default: [] },
    'app-id': { type: 'string', multiple: true, default: [] }
  }
})

if (!values.customer) {
  console.error('--customer is required')
  process.exit(1)
}
if (!values.domain.length && !values['app-id'].length) {
  console.error('Give at least one --domain or --app-id')
  process.exit(1)
}

const now = Math.floor(Date.now() / 1000)
const days = values.days == null ? null : Number(values.days)
if (days != null && !(days > 0)) {
  console.error('--days must be a positive number')
  process.exit(1)
}

const payload = {
  customer: values.customer,
  plan: values.plan,
  iat: now,
  exp: days == null ? null : now + Math.round(days * 86400),
  domains: values.domain.map((d) => d.toLowerCase()),
  appIds: values['app-id']
}

const key = createPrivateKey(readFileSync(licenseKeyPath()))
const signed = `${LICENSE_PREFIX}.${base64url(JSON.stringify(payload))}`
const signature = sign(null, Buffer.from(signed), key)
console.log(`${signed}.${base64url(signature)}`)
