import { useEffect, useState } from 'react'
import { verifyLicense, type LicenseResult } from '@easy-candle/easychart-core/license'

const cache = new Map<string, Promise<LicenseResult>>()

function currentHostname(): string {
  return typeof location === 'undefined' ? '' : location.hostname
}

/** One verification per key, host and app id, shared by every chart on the page. */
export function checkLicense(licenseKey: string | undefined, appId: string | undefined): Promise<LicenseResult> {
  const hostname = currentHostname()
  const cacheKey = JSON.stringify([licenseKey ?? '', hostname, appId ?? ''])
  let pending = cache.get(cacheKey)
  if (!pending) {
    pending = verifyLicense(licenseKey, { hostname, appId }).then((result) => {
      if (result.status === 'unsupported') console.warn(`[easychart] ${result.message}`)
      else if (!result.ok) console.error(`[easychart] ${result.message}`)
      return result
    })
    cache.set(cacheKey, pending)
  }
  return pending
}

/** Null while the check is running. */
export function useLicense(licenseKey: string | undefined, appId: string | undefined): LicenseResult | null {
  const [state, setState] = useState<{ key: string; result: LicenseResult } | null>(null)
  const key = JSON.stringify([licenseKey ?? '', appId ?? ''])
  useEffect(() => {
    let live = true
    void checkLicense(licenseKey, appId).then((result) => {
      if (live) setState({ key, result })
    })
    return () => {
      live = false
    }
  }, [key, licenseKey, appId])
  return state?.key === key ? state.result : null
}
