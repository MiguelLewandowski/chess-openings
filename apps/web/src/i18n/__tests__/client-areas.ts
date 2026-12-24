import ts from 'typescript'
import path from 'node:path'

// Which areas of the messages the Client Components of a route read, found in the source by the
// TypeScript compiler. A text that a Client Component reads and no <ClientMessages> around it sends
// would only fail in the browser, on the screen that shows it.

export interface ScreenAreas {
  // The page, or the file Next puts around it (error, loading...).
  screen: string
  // area -> the client file that reads it.
  needed: Map<string, string>
  provided: Set<string>
}

const SRC = path.resolve(__dirname, '../..').replaceAll('\\', '/')
const APP = `${SRC}/app`
// global-error replaces the whole document and brings its own texts.
const SCREEN = /\/(page|layout|template|error|loading|not-found)\.tsx$/

const relative = (file: string) => file.slice(SRC.length + 1)

function hasDirective(file: ts.SourceFile, directive: string): boolean {
  const first = file.statements[0]
  return Boolean(first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) && first.expression.text === directive)
}

export function screenAreas(): { screens: ScreenAreas[]; courseFrame: Set<string> } {
  const config = ts.readConfigFile(path.join(SRC, '../tsconfig.json'), ts.sys.readFile)
  const { fileNames, options } = ts.parseJsonConfigFileContent(config.config, ts.sys, path.join(SRC, '..'))
  const program = ts.createProgram(fileNames.filter((file) => !file.includes('__tests__')), { ...options, noEmit: true, incremental: false })
  const checker = program.getTypeChecker()

  // The property of each area in the type Messages: a read of it, under any name, is found by it.
  const index = program.getSourceFile(`${SRC}/i18n/messages/index.ts`)!
  const areasObject = checker
    .getSymbolsInScope(index, ts.SymbolFlags.Variable)
    .find((symbol) => symbol.name === 'AREAS')!
  const areaNames = new Map<ts.Node, string>()
  for (const area of checker.getTypeOfSymbol(areasObject).getProperties()) areaNames.set(area.declarations![0], area.name)
  const names = new Set(areaNames.values())

  function areaOf(node: ts.Identifier): string | undefined {
    if (!names.has(node.text)) return undefined
    const parent = node.parent
    const symbol = ts.isBindingElement(parent)
      ? checker.getTypeAtLocation(parent.parent).getProperty(node.text)
      : checker.getSymbolAtLocation(node)
    return symbol?.declarations?.map((declaration) => areaNames.get(declaration)).find(Boolean)
  }

  function ownFile(declaration: ts.Node | undefined): ts.SourceFile | undefined {
    const file = declaration?.getSourceFile()
    return file && file.fileName.startsWith(`${SRC}/`) ? file : undefined
  }

  // The files whose values this one uses: through a barrel, only the file each name comes from.
  const importsOf = new Map<ts.SourceFile, Set<ts.SourceFile>>()
  function imports(file: ts.SourceFile): Set<ts.SourceFile> {
    const known = importsOf.get(file)
    if (known) return known
    const found = new Set<ts.SourceFile>()
    importsOf.set(file, found)
    const add = (node: ts.Node | undefined) => {
      const target = ownFile(node)
      if (target) found.add(target)
    }
    const named = (name: ts.Identifier | ts.ModuleExportName) => {
      let symbol = checker.getSymbolAtLocation(name)
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
      if (symbol && symbol.flags & ts.SymbolFlags.Value) add(symbol.declarations?.[0])
    }
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) {
        const clause = node.importClause
        if (!clause) add(checker.getSymbolAtLocation(node.moduleSpecifier)?.declarations?.[0])
        if (clause?.name) named(clause.name)
        const bindings = clause?.namedBindings
        if (bindings && ts.isNamespaceImport(bindings)) add(checker.getSymbolAtLocation(node.moduleSpecifier)?.declarations?.[0])
        else if (bindings) for (const element of bindings.elements) if (!element.isTypeOnly) named(element.name)
      } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        add(checker.getSymbolAtLocation(node.arguments[0])?.declarations?.[0])
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
    return found
  }

  const readsOf = new Map<ts.SourceFile, Set<string>>()
  function reads(file: ts.SourceFile): Set<string> {
    const known = readsOf.get(file)
    if (known) return known
    const found = new Set<string>()
    readsOf.set(file, found)
    const visit = (node: ts.Node) => {
      if (ts.isIdentifier(node)) {
        const area = areaOf(node)
        if (area) found.add(area)
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
    return found
  }

  // <ClientMessages areas={['common', 'auth']}>, read as written.
  function provides(file: ts.SourceFile): string[] {
    const found: string[] = []
    const visit = (node: ts.Node) => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === 'ClientMessages') {
        const collect = (child: ts.Node): void => {
          if (ts.isStringLiteral(child)) found.push(child.text)
          ts.forEachChild(child, collect)
        }
        collect(node.attributes)
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
    return found
  }

  function neededBy(entry: ts.SourceFile): Map<string, string> {
    const needed = new Map<string, string>()
    const seen = new Set<string>()
    const walk = (file: ts.SourceFile, inClient: boolean) => {
      if (hasDirective(file, 'use server')) return
      const client = inClient || hasDirective(file, 'use client')
      const key = `${file.fileName} ${client}`
      if (seen.has(key)) return
      seen.add(key)
      if (client) for (const area of reads(file)) if (!needed.has(area)) needed.set(area, relative(file.fileName))
      for (const next of imports(file)) walk(next, client)
    }
    walk(entry, false)
    return needed
  }

  const screens = program
    .getSourceFiles()
    .filter((file) => file.fileName.startsWith(`${APP}/`) && SCREEN.test(file.fileName))
    .map((file) => {
      const provided = new Set(provides(file))
      for (let folder = path.posix.dirname(file.fileName); folder.startsWith(APP); folder = path.posix.dirname(folder)) {
        const layout = program.getSourceFile(`${folder}/layout.tsx`)
        if (layout) for (const area of provides(layout)) provided.add(area)
      }
      return { screen: relative(file.fileName), needed: neededBy(file), provided }
    })
  return { screens, courseFrame: new Set(provides(program.getSourceFile(`${SRC}/components/chess/CourseScreenFrame.tsx`)!)) }
}
