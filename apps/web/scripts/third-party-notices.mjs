// Writes public/licencas/avisos.txt: the copyright notices of every library the site is built with.
// Their licences (MIT, BSD, ISC, OFL) ask for the notice to go along with the copy the browser
// gets, and the bundler drops it. Read from node_modules on each build, so a new dependency or
// version enters by itself; one that ships no licence file fails the build until it is looked at.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const LICENSE_FILE = /^(licen[sc]e|copying|notice)/i
const OWN = '@chess-openings/'
// Ship no licence file and nothing of them reaches the browser: an empty module that marks a file as
// client code, and a helper of the graphics backend of ONNX Runtime, which is not served.
const NO_CODE = ['client-only', 'guid-typescript']
// Ship no licence file, but their repository has one: kept in licenses/, from the version in use.
const KEPT = { 'onnxruntime-web': 'onnxruntime', 'onnxruntime-common': 'onnxruntime' }

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

// The folder of a dependency as `from` sees it: up the tree, as Node looks for it. Not
// require.resolve, which a package may refuse for its own package.json.
function folderOf(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const folder = join(dir, 'node_modules', name)
    if (existsSync(join(folder, 'package.json'))) return realpathSync(folder)
    if (dirname(dir) === dir) throw new Error(`Dependency not installed: ${name}`)
  }
}

const licenseTexts = (folder) =>
  readdirSync(folder)
    .filter((file) => LICENSE_FILE.test(file))
    .map((file) => readFileSync(join(folder, file), 'utf8').replace(/\r\n/g, '\n').trim())

// The dependencies in use, and theirs. Optional ones (binaries for one platform) stay on the server.
export function installed(root = web) {
  const found = new Map()
  const visit = (folder) => {
    for (const name of Object.keys(readJson(join(folder, 'package.json')).dependencies ?? {})) {
      const dependency = folderOf(name, folder)
      const { version, license } = readJson(join(dependency, 'package.json'))
      const key = `${name} ${version}`
      if (found.has(key)) continue
      if (!name.startsWith(OWN) && !NO_CODE.includes(name)) found.set(key, { license, texts: licenseTexts(KEPT[name] ? join(web, 'licenses', KEPT[name]) : dependency) })
      visit(dependency)
    }
  }
  visit(root)
  return found
}

// Next carries copies of other libraries inside it, some of which reach the browser.
function insideNext() {
  const compiled = join(folderOf('next', web), 'dist', 'compiled')
  return readdirSync(compiled, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && LICENSE_FILE.test(entry.name))
    .map((entry) => entry.parentPath)
    .map((folder) => [folder.slice(compiled.length + 1).replaceAll('\\', '/'), licenseTexts(folder)])
}

const fonts = () => {
  const root = join(web, 'src', 'fonts')
  return readdirSync(root).map((name) => [name, [readFileSync(join(root, name, 'OFL.txt'), 'utf8').replace(/\r\n/g, '\n').trim()]])
}

export function notices() {
  const packages = [...installed()].sort(([a], [b]) => a.localeCompare(b))
  const missing = packages.filter(([, { texts }]) => texts.length === 0).map(([name]) => name)
  if (missing.length > 0) throw new Error(`No licence file in: ${missing.join(', ')}`)

  // One text shared by many (the same licence and the same holder) is written once.
  const byText = new Map()
  const add = (name, texts) => {
    for (const text of new Set(texts)) byText.set(text, [...(byText.get(text) ?? []), name])
  }
  for (const [name, { license, texts }] of packages) add(license ? `${name} (${license})` : name, texts)
  for (const [name, texts] of insideNext()) add(`${name} (inside Next.js)`, texts)
  for (const [name, texts] of fonts()) add(`${name} (font)`, texts)
  add('Chess pieces (BSD-3-Clause)', licenseTexts(join(web, 'licenses', 'chess-pieces')))

  const line = '='.repeat(80)
  return [
    'Third-party software and fonts used by this site, with their copyright notices.',
    ...[...byText].map(([text, names]) => `${line}\n${[...new Set(names)].join('\n')}\n${line}\n\n${text}`),
  ].join('\n\n') + '\n'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = join(web, 'public', 'licencas')
  mkdirSync(target, { recursive: true })
  writeFileSync(join(target, 'avisos.txt'), notices())
}
