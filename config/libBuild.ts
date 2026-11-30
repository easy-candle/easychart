import { readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import type { UserConfig } from 'vite'

const SOURCE_FILE = /\.(ts|tsx)$/
const SKIPPED_FILE = /\.(test|spec)\.(ts|tsx)$|\.d\.ts$/

/** Every non-test module under `srcDir`, keyed by its path without extension, so deep imports keep working. */
function collectEntries(srcDir: string): Record<string, string> {
  const entries: Record<string, string> = {}
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        walk(full)
      } else if (SOURCE_FILE.test(name) && !SKIPPED_FILE.test(name)) {
        const key = relative(srcDir, full).replace(/\\/g, '/').replace(SOURCE_FILE, '')
        entries[key] = full
      }
    }
  }
  walk(srcDir)
  return entries
}

/**
 * Vite library mode, ESM only, one output file per source module.
 * Anything listed in `dependencies` / `peerDependencies` stays external.
 */
export function libBuild(packageDir: string, external: readonly string[]): UserConfig {
  const isExternal = (id: string): boolean =>
    external.some((name) => id === name || id.startsWith(`${name}/`))
  return {
    build: {
      outDir: resolve(packageDir, 'dist'),
      emptyOutDir: true,
      sourcemap: false,
      minify: false,
      lib: {
        entry: collectEntries(resolve(packageDir, 'src')),
        formats: ['es']
      },
      rollupOptions: {
        external: isExternal,
        output: {
          preserveModules: true,
          preserveModulesRoot: resolve(packageDir, 'src'),
          entryFileNames: '[name].js'
        }
      }
    }
  }
}
