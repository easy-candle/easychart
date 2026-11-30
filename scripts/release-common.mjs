import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const PACKAGES = ['core', 'react', 'standalone']
export const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/

export function packageJsonPath(name) {
  return join(ROOT, 'packages', name, 'package.json')
}

export function readPackage(name) {
  return JSON.parse(readFileSync(packageJsonPath(name), 'utf8'))
}
