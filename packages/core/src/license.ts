/**
 * Offline license check. A license is `ECL1.<payload>.<signature>`, both parts base64url;
 * the Ed25519 signature covers `ECL1.<payload>`. Issue with `yarn license:sign`.
 */

export const LICENSE_PREFIX = 'ECL1'

/** Raw Ed25519 public key (base64url) matching the private key `yarn license:sign` uses. */
export const EASYCHART_LICENSE_PUBLIC_KEY = '-ih1FL0PZ9Si9SDtwfPVO_B1DeT9BbwC4Xa-wIIYjGc'

export type LicensePayload = {
  customer: string
  plan: string
  /** Unix seconds; null never expires. */
  exp: number | null
  iat?: number
  /** Hostnames; each also covers its subdomains. */
  domains: string[]
  /** For hosts without a hostname (Electron `file://`); matched against the `appId` option. */
  appIds: string[]
}

export type LicenseStatus =
  | 'valid'
  | 'development'
  | 'unsupported'
  | 'missing'
  | 'malformed'
  | 'bad-signature'
  | 'expired'
  | 'wrong-domain'

export type LicenseResult = {
  /** True when the chart may run without the license overlay. */
  ok: boolean
  status: LicenseStatus
  license: LicensePayload | null
  message: string
}

export type LicenseCheckOptions = {
  /** `location.hostname`; empty for `file://`. */
  hostname: string
  appId?: string
  /** Milliseconds; defaults to `Date.now()`. */
  now?: number
  /** Override the built-in key (tests). */
  publicKey?: string
}

const MESSAGES: Record<LicenseStatus, string> = {
  valid: 'License valid.',
  development: 'Development host; no license needed.',
  unsupported: 'This browser cannot verify Ed25519 signatures; license not checked.',
  missing: 'No license key. Pass `licenseKey` to <EasyChart>.',
  malformed: 'The license key is not a valid EasyChart license.',
  'bad-signature': 'The license key signature does not match.',
  expired: 'The license has expired.',
  'wrong-domain': 'The license does not cover this domain or app.'
}

function result(status: LicenseStatus, license: LicensePayload | null = null): LicenseResult {
  const ok = status === 'valid' || status === 'development' || status === 'unsupported'
  return { ok, status, license, message: MESSAGES[status] }
}

/** localhost, loopback addresses and `*.localhost` are free for development. */
export function isDevelopmentHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
  )
}

/** `example.com` covers `example.com` and every subdomain of it. */
export function hostMatches(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase()
  const base = domain.toLowerCase().replace(/^\*\./, '').replace(/\.$/, '')
  if (!host || !base) return false
  return host === base || host.endsWith(`.${base}`)
}

function base64urlToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

function stringList(value: unknown): string[] | null {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return null
  return value
}

function parsePayload(bytes: Uint8Array): LicensePayload | null {
  let raw: unknown
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const domains = stringList(data.domains)
  const appIds = stringList(data.appIds)
  if (typeof data.customer !== 'string' || typeof data.plan !== 'string') return null
  if (data.exp !== null && typeof data.exp !== 'number') return null
  if (!domains || !appIds) return null
  return {
    customer: data.customer,
    plan: data.plan,
    exp: data.exp as number | null,
    iat: typeof data.iat === 'number' ? data.iat : undefined,
    domains,
    appIds
  }
}

export type DecodedLicense = {
  payload: LicensePayload
  signed: Uint8Array<ArrayBuffer>
  signature: Uint8Array<ArrayBuffer>
}

/** Split and parse a token without checking the signature. */
export function decodeLicense(token: string): DecodedLicense | null {
  const parts = token.trim().split('.')
  if (parts.length !== 3 || parts[0] !== LICENSE_PREFIX) return null
  const payloadBytes = base64urlToBytes(parts[1])
  const signature = base64urlToBytes(parts[2])
  if (!payloadBytes || !signature || signature.length !== 64) return null
  const payload = parsePayload(payloadBytes)
  if (!payload) return null
  return { payload, signed: new TextEncoder().encode(`${parts[0]}.${parts[1]}`), signature }
}

async function signatureValid(decoded: DecodedLicense, publicKey: string): Promise<boolean | 'unsupported'> {
  const keyBytes = base64urlToBytes(publicKey)
  const subtle = globalThis.crypto?.subtle
  if (!keyBytes || keyBytes.length !== 32) return false
  if (!subtle) return 'unsupported'
  let key: CryptoKey
  try {
    key = await subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, ['verify'])
  } catch {
    return 'unsupported'
  }
  try {
    return await subtle.verify({ name: 'Ed25519' }, key, decoded.signature, decoded.signed)
  } catch {
    return false
  }
}

export async function verifyLicense(
  token: string | null | undefined,
  options: LicenseCheckOptions
): Promise<LicenseResult> {
  if (isDevelopmentHost(options.hostname)) return result('development')
  if (!token || !token.trim()) return result('missing')
  const decoded = decodeLicense(token)
  if (!decoded) return result('malformed')
  const valid = await signatureValid(decoded, options.publicKey ?? EASYCHART_LICENSE_PUBLIC_KEY)
  if (valid === 'unsupported') return result('unsupported', decoded.payload)
  if (!valid) return result('bad-signature')
  const { payload } = decoded
  const now = options.now ?? Date.now()
  if (payload.exp != null && payload.exp * 1000 <= now) return result('expired', payload)
  const byDomain = payload.domains.some((domain) => hostMatches(options.hostname, domain))
  const byApp = options.appId != null && payload.appIds.includes(options.appId)
  if (!byDomain && !byApp) return result('wrong-domain', payload)
  return result('valid', payload)
}
