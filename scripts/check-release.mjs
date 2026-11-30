// Release gate. Fails unless:
//  - the tag (vX.Y.Z) matches every package version and @easy-candle/easychart-* dependency,
//  - CHANGELOG.md has a "## [X.Y.Z]" section,
//  - with --built: no source maps in any dist folder and the standalone bundle exists.
//   node scripts/check-release.mjs v1.2.0 [--built]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PACKAGES, readPackage, ROOT, SEMVER } from './release-common.mjs'

const [tag, flag] = process.argv.slice(2)
const errors = []
const version = tag?.replace(/^v/, '')
if (!tag?.startsWith('v') || !SEMVER.test(version)) {
  console.error(`Expected a tag like v1.2.0, got "${tag ?? ''}"`)
  process.exit(1)
}

for (const name of PACKAGES) {
  const pkg = readPackage(name)
  if (pkg.version !== version) errors.push(`${pkg.name} is ${pkg.version}, tag is ${version}`)
  for (const field of ['dependencies', 'peerDependencies']) {
    for (const [dep, range] of Object.entries(pkg[field] ?? {})) {
      if (dep.startsWith('@easy-candle/easychart-') && range !== version) {
        errors.push(`${pkg.name} ${field}.${dep} is ${range}, expected ${version}`)
      }
    }
  }
}

const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')
if (!changelog.includes(`## [${version}]`)) errors.push(`CHANGELOG.md has no "## [${version}]" section`)

function findMaps(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return findMaps(full)
    const isMap = name.endsWith('.map')
    const hasRef = /\.(js|css)$/.test(name) && readFileSync(full, 'utf8').includes('sourceMappingURL=')
    return isMap || hasRef ? [full] : []
  })
}

if (flag === '--built') {
  for (const name of PACKAGES) {
    for (const file of findMaps(join(ROOT, 'packages', name, 'dist'))) errors.push(`source map in build: ${file}`)
  }
  if (!existsSync(join(ROOT, 'packages/standalone/dist/easychart.min.js'))) {
    errors.push('packages/standalone/dist/easychart.min.js is missing')
  }
}

if (errors.length) {
  for (const error of errors) console.error(`✗ ${error}`)
  process.exit(1)
}
console.log(`✓ release ${version} checks passed`)
