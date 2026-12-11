// An entry's public declarations as one text: every declaration of the build its exports reach,
// then the names it exports, printed without comments. The build shares declarations between its
// entries, so each entry is followed through to them.
import { dirname } from "node:path";
import ts from "typescript";

interface Following {
  readonly checker: ts.TypeChecker;
  readonly build: string;
  readonly kept: Set<ts.Statement>;
  readonly queue: ts.Symbol[];
}

const targetOf = (checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol =>
  symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

// The statement of its file a declaration belongs to.
function statementOf(node: ts.Node): ts.Statement {
  let at = node;
  while (!ts.isSourceFile(at.parent)) at = at.parent;
  return at as ts.Statement;
}

const isLink = (statement: ts.Statement): boolean =>
  ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement);

// Queues what each name inside a statement stands for.
function visit(following: Following, node: ts.Node): void {
  const symbol = ts.isIdentifier(node) ? following.checker.getSymbolAtLocation(node) : undefined;
  if (symbol) following.queue.push(targetOf(following.checker, symbol));
  ts.forEachChild(node, (child) => visit(following, child));
}

function keep(following: Following, declaration: ts.Declaration): void {
  const statement = statementOf(declaration);
  const inBuild = statement.getSourceFile().fileName.startsWith(following.build);
  if (!inBuild || isLink(statement) || following.kept.has(statement)) return;
  following.kept.add(statement);
  visit(following, statement);
}

const nameOf = (statement: ts.Statement): string => {
  const named = ts.isVariableStatement(statement)
    ? statement.declarationList.declarations[0]
    : (statement as { name?: ts.Node });
  return named?.name && ts.isIdentifier(named.name) ? named.name.text : "";
};

function printed(statement: ts.Statement, printer: ts.Printer): string {
  const text = printer.printNode(ts.EmitHint.Unspecified, statement, statement.getSourceFile());
  return text.replace(/^export /, "");
}

const exportLine = (checker: ts.TypeChecker, symbol: ts.Symbol): string => {
  const local = targetOf(checker, symbol).name;
  return local === symbol.name ? symbol.name : `${local} as ${symbol.name}`;
};

/** The declarations of the entry at `file`, flattened. */
export function flatDeclarations(file: string): string {
  const program = ts.createProgram([file], { noEmit: true, skipLibCheck: true, strict: true });
  const checker = program.getTypeChecker();
  const entry = checker.getSymbolAtLocation(program.getSourceFile(file) as ts.Node) as ts.Symbol;
  const exported = checker.getExportsOfModule(entry);
  const following: Following = { checker, build: dirname(file), kept: new Set(), queue: [] };
  following.queue.push(...exported.map((symbol) => targetOf(checker, symbol)));
  for (let symbol = following.queue.pop(); symbol; symbol = following.queue.pop())
    for (const declaration of symbol.declarations ?? []) keep(following, declaration);
  const printer = ts.createPrinter({ removeComments: true });
  const statements = [...following.kept]
    .map((statement) => ({ name: nameOf(statement), text: printed(statement, printer) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.text.localeCompare(b.text))
    .map((statement) => statement.text);
  const names = exported.map((symbol) => `  ${exportLine(checker, symbol)},`).sort();
  return `${statements.join("\n")}\nexport {\n${names.join("\n")}\n};\n`;
}
