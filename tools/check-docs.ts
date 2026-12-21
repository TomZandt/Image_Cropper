// Docs check: every relative Markdown link resolves, and every ADR is listed
// in docs/adr/README.md. Reads files only. Run: npm run check:docs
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
    const index = readFileSync(indexPath, "utf8");
    const adrs = readdirSync(adrDir).filter((n) => /^\d{4}-.+\.md$/.test(n)).sort();
    for (const name of adrs) {
      const num = name.slice(0, 4);
      if (!index.includes(name) && !new RegExp(`(?<!\\d)${num}(?!\\d)`).test(index)) {
        problems.push(`${["docs", "adr", "README.md"].join(sep)}: ADR "${name}" is missing from the index`);
      }
    }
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
