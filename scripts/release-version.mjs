// Sets one version on every package and on every @easy-candle/easychart-* dependency,
// including the playground's (Yarn 1 only links a workspace whose version satisfies the range).
//   yarn release:version 1.2.0
// Then add a "## [1.2.0]" section to CHANGELOG.md, commit, and tag v1.2.0.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PACKAGES, packageJsonPath, ROOT, SEMVER } from './release-common.mjs'

const version = process.argv[2]
if (!version || !SEMVER.test(version)) {
  console.error('Usage: yarn release:version X.Y.Z[-pre]')
  process.exit(1)
}

const targets = [
  ...PACKAGES.map((name) => ({ path: packageJsonPath(name), bumpVersion: true })),
  { path: join(ROOT, 'apps/playground/package.json'), bumpVersion: false }
]

for (const { path, bumpVersion } of targets) {
  const pkg = JSON.parse(readFileSync(path, 'utf8'))
  if (bumpVersion) pkg.version = version
  for (const field of ['dependencies', 'peerDependencies', 'devDependencies']) {
    for (const dep of Object.keys(pkg[field] ?? {})) {
      if (dep.startsWith('@easy-candle/easychart-')) pkg[field][dep] = version
    }
  }
  writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`)
  console.log(`${pkg.name} → ${bumpVersion ? version : `deps ${version}`}`)
}
