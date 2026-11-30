import { beforeAll, describe, expect, it } from 'vitest'
import {
  decodeLicense,
  hostMatches,
  isDevelopmentHost,
  LICENSE_PREFIX,
  verifyLicense,
  type LicensePayload
} from './license'

/** Signed by `yarn license:sign` with the real key: example.com + com.example.app, no expiry. */
const FIXTURE =
  'ECL1.eyJjdXN0b21lciI6IkZpeHR1cmUiLCJwbGFuIjoidGVzdCIsImlhdCI6MTc5NjAyNzcyNCwiZXhwIjpudWxsLCJkb21haW5zIjpbImV4YW1wbGUuY29tIl0sImFwcElkcyI6WyJjb20uZXhhbXBsZS5hcHAiXX0.O0Vy4dYLLMTy8aHGKQSWfjJEYhKL7mMNAmM8eHZugPTtPZYY1Pe6Z3EEgb0H2Bysh8W9z3F8mkLaJjNaMiYpAw'

const NOW = Date.UTC(2026, 10, 30)

function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

let keys: CryptoKeyPair
let publicKey: string

async function sign(payload: Partial<LicensePayload>): Promise<string> {
  const full = { customer: 'Acme', plan: 'pro', exp: null, domains: [], appIds: [], ...payload }
  const signed = `${LICENSE_PREFIX}.${base64url(new TextEncoder().encode(JSON.stringify(full)))}`
  const signature = await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(signed))
  return `${signed}.${base64url(new Uint8Array(signature))}`
}

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair
  publicKey = base64url(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)))
})

describe('hosts', () => {
  it('treats loopback and *.localhost as development', () => {
    for (const host of ['localhost', 'app.localhost', '127.0.0.1', '127.1.2.3', '::1', '[::1]']) {
      expect(isDevelopmentHost(host)).toBe(true)
    }
    for (const host of ['', 'example.com', '192.168.1.10', 'localhost.evil.com']) {
      expect(isDevelopmentHost(host)).toBe(false)
    }
  })

  it('matches a domain and its subdomains only', () => {
    expect(hostMatches('example.com', 'example.com')).toBe(true)
    expect(hostMatches('app.example.com', 'example.com')).toBe(true)
    expect(hostMatches('app.example.com', '*.example.com')).toBe(true)
    expect(hostMatches('notexample.com', 'example.com')).toBe(false)
    expect(hostMatches('example.com.evil.io', 'example.com')).toBe(false)
    expect(hostMatches('', 'example.com')).toBe(false)
  })
})

describe('verifyLicense', () => {
  it('accepts a token from the signing script with the built-in key', async () => {
    const byDomain = await verifyLicense(FIXTURE, { hostname: 'charts.example.com', now: NOW })
    expect(byDomain).toMatchObject({ ok: true, status: 'valid', license: { customer: 'Fixture', exp: null } })
    const byApp = await verifyLicense(FIXTURE, { hostname: '', appId: 'com.example.app', now: NOW })
    expect(byApp.status).toBe('valid')
    expect((await verifyLicense(FIXTURE, { hostname: '', appId: 'com.other', now: NOW })).status).toBe(
      'wrong-domain'
    )
  })

  it('skips checks on development hosts', async () => {
    expect(await verifyLicense(undefined, { hostname: 'localhost' })).toMatchObject({
      ok: true,
      status: 'development'
    })
  })

  it('reports missing and malformed keys', async () => {
    expect((await verifyLicense('', { hostname: 'example.com' })).status).toBe('missing')
    expect((await verifyLicense('nope', { hostname: 'example.com' })).status).toBe('malformed')
    expect((await verifyLicense('ECL1.e30.AAAA', { hostname: 'example.com' })).status).toBe('malformed')
    expect(decodeLicense('ECL2.e30.' + 'A'.repeat(86))).toBeNull()
  })

  it('rejects tokens signed by another key or tampered with', async () => {
    const token = await sign({ domains: ['example.com'] })
    expect((await verifyLicense(token, { hostname: 'example.com' })).status).toBe('bad-signature')
    expect((await verifyLicense(token, { hostname: 'example.com', publicKey })).status).toBe('valid')

    const [prefix, , signature] = token.split('.')
    const forged = base64url(
      new TextEncoder().encode(JSON.stringify({ customer: 'Acme', plan: 'pro', exp: null, domains: ['evil.com'] }))
    )
    const result = await verifyLicense(`${prefix}.${forged}.${signature}`, { hostname: 'evil.com', publicKey })
    expect(result).toMatchObject({ ok: false, status: 'bad-signature' })
  })

  it('expires at exp', async () => {
    const exp = NOW / 1000 + 60
    const token = await sign({ exp, domains: ['example.com'] })
    expect((await verifyLicense(token, { hostname: 'example.com', publicKey, now: NOW })).ok).toBe(true)
    expect(await verifyLicense(token, { hostname: 'example.com', publicKey, now: NOW + 60_000 })).toMatchObject({
      ok: false,
      status: 'expired'
    })
  })
})
