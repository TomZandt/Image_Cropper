// Docs check: every relative Markdown link resolves, every ADR is listed in
// docs/adr/README.md, the Node version and `npm run` names in the docs are real. Reads files only. Run: npm run check:docs
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set(["node_modules", ".git", ".claude", "target", "dist", "build"]);

function markdownFiles(dir: string): string[] {
  const out: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) out.push(...markdownFiles(join(dir, e.name)));
    } else if (e.isFile() && e.name.toLowerCase().endsWith(".md")) {
      out.push(join(dir, e.name));
    }
  }
  return out;
}

function linksIn(text: string): string[] {
  const links: string[] = [];
  let fence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const bare = line.replace(/`[^`]*`/g, "");
    for (const m of bare.matchAll(/\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+"[^"]*")?\s*\)/g)) {
      links.push(m[1].replace(/^<|>$/g, ""));
    }
  }
  return links;
}

function isExternalOrAnchor(link: string): boolean {
  return link === "" || link.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(link) || link.startsWith("//");
}

// Index entries are items that start with an ADR number: bullets ("- 0001 title",
// "- [0001 title](...)") or the comma-separated "Index ...: 0001 title, 0002 title" line.
// A number or filename mentioned anywhere else is not an entry.
function indexedAdrNumbers(text: string): Set<string> {
  const found = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const list = /^\s*Index\b.*?:\s+(\d{4}\b.*)$/i.exec(line);
    const items = bullet ? [bullet[1]] : list ? list[1].split(/[,;]/) : [];
    for (const item of items) {
      const m = /^\[?(\d{4})(?!\d)/.exec(item.trim());
      if (m) found.add(m[1]);
    }
  }
  return found;
}

export function checkDocs(root: string): string[] {
  const problems: string[] = [];
  const rootAbs = resolve(root);

  for (const file of markdownFiles(rootAbs)) {
    const shown = relative(rootAbs, file);
    for (const link of linksIn(readFileSync(file, "utf8"))) {
      if (isExternalOrAnchor(link)) continue;
      let target = link.split("#")[0].split("?")[0];
      if (target === "") continue;
      try {
        target = decodeURIComponent(target);
      } catch {
        // keep the raw text
      }
      const full = target.startsWith("/") ? join(rootAbs, target) : resolve(dirname(file), target);
      if (!existsSync(full)) problems.push(`${shown}: broken link "${link}"`);
    }
  }

  const adrDir = join(rootAbs, "docs", "adr");
  const indexPath = join(adrDir, "README.md");
  if (existsSync(indexPath)) {
    const indexed = indexedAdrNumbers(readFileSync(indexPath, "utf8"));
    const adrs = readdirSync(adrDir).filter((n) => /^\d{4}-.+\.md$/.test(n)).sort();
    for (const name of adrs) {
      if (!indexed.has(name.slice(0, 4))) {
        problems.push(`${["docs", "adr", "README.md"].join(sep)}: ADR "${name}" is missing from the index`);
      }
    }
  }
  problems.push(...checkNodeVersion(rootAbs), ...checkNpmScripts(rootAbs));
  return problems;
}

function readIfExists(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

// The README's "N.NN is the minimum" must equal package.json engines.node, and every
// workflow's node-version must equal the major version in .nvmrc.
function checkNodeVersion(root: string): string[] {
  const problems: string[] = [];
  const pkgText = readIfExists(join(root, "package.json"));
  const readme = readIfExists(join(root, "README.md"));
  const enginesNode: unknown = pkgText ? JSON.parse(pkgText).engines?.node : undefined;
  if (readme && typeof enginesNode === "string") {
    const min = /^\s*>=\s*(\d+(?:\.\d+)*)/.exec(enginesNode)?.[1];
    const said = /(\d+(?:\.\d+)*) is the minimum/.exec(readme)?.[1];
    if (!min) {
      problems.push(`package.json: engines.node "${enginesNode}" is not in the form ">=N.NN", so the README minimum cannot be checked`);
    } else if (!said) {
      problems.push(`README.md: no "N.NN is the minimum" Node version found to compare with package.json engines (${min})`);
    } else if (min !== said) {
      problems.push(`README.md: says Node ${said} is the minimum, but package.json engines requires ${min}`);
    }
  }
  const nvmrc = readIfExists(join(root, ".nvmrc"));
  const wfDir = join(root, ".github", "workflows");
  if (nvmrc && existsSync(wfDir)) {
    const major = nvmrc.trim().replace(/^v/, "").split(".")[0];
    for (const name of readdirSync(wfDir).filter((n) => /\.ya?ml$/.test(n)).sort()) {
      const text = readFileSync(join(wfDir, name), "utf8");
      for (const m of text.matchAll(/node-version:\s*["']?v?(\d+)/g)) {
        if (m[1] !== major) {
          problems.push(`.github/workflows/${name}: node-version ${m[1]} differs from .nvmrc (${major})`);
        }
      }
    }
  }
  return problems;
}

// Every `npm run <script>` written as inline code or in a fenced block must exist in
// package.json. Prose is not checked. Put `docs-check-ignore` (e.g. in an HTML comment)
// on the same line or the line before to skip an example.
function checkNpmScripts(root: string): string[] {
  const pkgText = readIfExists(join(root, "package.json"));
  if (!pkgText) return [];
  const scripts = new Set(Object.keys(JSON.parse(pkgText).scripts ?? {}));
  const problems: string[] = [];
  for (const file of markdownFiles(root)) {
    const shown = relative(root, file);
    const seen = new Set<string>();
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    let fence = false;
    let skipFence = false;
    lines.forEach((line, i) => {
      const marked = line.includes("docs-check-ignore") || (i > 0 && lines[i - 1].includes("docs-check-ignore"));
      if (/^\s*(```|~~~)/.test(line)) {
        fence = !fence;
        skipFence = fence && marked; // a marker before a fence skips the whole block
        return;
      }
      if (marked || (fence && skipFence)) return;
      const code = fence ? [line] : [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      for (const chunk of code) {
        for (const m of chunk.matchAll(/npm run ([\w:.-]+)/g)) {
          if (!scripts.has(m[1]) && !seen.has(m[1])) {
            seen.add(m[1]);
            problems.push(`${shown}: "npm run ${m[1]}" is not a script in package.json`);
          }
        }
      }
    });
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = checkDocs(root);
  if (problems.length > 0) {
    console.error(`Docs check failed (${problems.length}):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("Docs check passed.");
}
