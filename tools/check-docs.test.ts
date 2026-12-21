import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { checkDocs } from "./check-docs.ts";

// Build a temp folder of small Markdown files, run the check, clean up.
function withDocs(files: Record<string, string>, run: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "check-docs-"));
  try {
    for (const [rel, body] of Object.entries(files)) {
      const full = join(root, ...rel.split("/"));
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, body);
    }
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const goodSet = {
  "README.md": "See [guide](docs/guide.md#top) and [site](https://example.com), [mail](mailto:a@b.c), [here](#top).\n",
  "docs/guide.md": "Back to [readme](../README.md).\n",
  "docs/adr/README.md": "Index: 0001 first, 0002 second.\n",
  "docs/adr/0001-first.md": "# First\n",
  "docs/adr/0002-second.md": "# Second\n",
};

test("good links and a complete ADR index pass", () => {
  withDocs(goodSet, (root) => assert.deepEqual(checkDocs(root), []));
});

test("a broken relative link fails, naming the file and the link", () => {
  withDocs({ ...goodSet, "docs/guide.md": "See [gone](missing.md).\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /docs[\\/]guide\.md/);
    assert.match(problems[0], /missing\.md/);
  });
});

test("an ADR missing from the index fails, naming it", () => {
  withDocs({ ...goodSet, "docs/adr/0003-third.md": "# Third\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /0003-third\.md/);
  });
});

// Node version: README minimum = package.json engines; .nvmrc major = every workflow's node-version.
const nodeSet = {
  ...goodSet,
  "README.md": "Requirements: Node.js (version in [.nvmrc](.nvmrc); 22.18 is the minimum).\n",
  ".nvmrc": "26\n",
  "package.json": JSON.stringify({ engines: { node: ">=22.18" }, scripts: { test: "x" } }),
  ".github/workflows/ci.yml": "steps:\n  - uses: actions/setup-node@v4\n    with:\n      node-version: 26\n",
};

test("matching Node versions pass", () => {
  withDocs(nodeSet, (root) => assert.deepEqual(checkDocs(root), []));
});

test("a README Node minimum that differs from package.json engines fails", () => {
  withDocs({ ...nodeSet, "README.md": "Node.js (22.12 is the minimum).\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /22\.12/);
    assert.match(problems[0], /22\.18/);
  });
});

test("a workflow Node version that differs from .nvmrc fails, naming the workflow", () => {
  withDocs({ ...nodeSet, ".github/workflows/ci.yml": "with:\n  node-version: 24\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /ci\.yml/);
  });
});

// Commands: every `npm run <script>` named in a document exists in package.json.
test("an npm script named in the docs that package.json lacks fails", () => {
  withDocs({ ...nodeSet, "docs/guide.md": "Run `npm run nope` then `npm run test`.\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /nope/);
  });
});

// ADR index: only real index entries count, not a number or filename mentioned elsewhere.
test("an ADR only mentioned in prose or by filename is still missing from the index", () => {
  withDocs(
    {
      ...goodSet,
      "docs/adr/README.md": "See 0003-third.md and decision 0003 for more.\n\nIndex: 0001 first, 0002 second.\n",
      "docs/adr/0003-third.md": "# Third\n",
    },
    (root) => {
      const problems = checkDocs(root);
      assert.equal(problems.length, 1);
      assert.match(problems[0], /0003-third\.md/);
    },
  );
});

test("an ADR listed as a bullet entry counts as indexed", () => {
  withDocs(
    {
      ...goodSet,
      "docs/adr/README.md": "- 0001 first\n- [0002 second](0002-second.md)\n",
    },
    (root) => assert.deepEqual(checkDocs(root), []),
  );
});

// npm run: only inline code and fenced code count; an ignore marker skips a line.
test("an npm script named only in prose is not checked", () => {
  withDocs({ ...nodeSet, "docs/guide.md": "You can npm run nope in prose.\n" }, (root) => {
    assert.deepEqual(checkDocs(root), []);
  });
});

test("an npm script in a fenced code block that package.json lacks fails", () => {
  withDocs({ ...nodeSet, "docs/guide.md": "```sh\nnpm run nope\n```\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /nope/);
  });
});

test("the docs-check-ignore marker skips an npm script on its line or the line before", () => {
  withDocs(
    {
      ...nodeSet,
      "docs/guide.md":
        "`npm run old` <!-- docs-check-ignore -->\n\n<!-- docs-check-ignore -->\n```sh\nnpm run older\n```\n",
    },
    (root) => assert.deepEqual(checkDocs(root), []),
  );
});

// Node version: a comparison that cannot be made is a problem, not a silent pass.
test("a README with no Node minimum phrase fails when engines.node exists", () => {
  withDocs({ ...nodeSet, "README.md": "Requirements: Node.js.\n" }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /minimum/);
  });
});

test("an engines.node that cannot be parsed fails", () => {
  withDocs({ ...nodeSet, "package.json": JSON.stringify({ engines: { node: "lts/*" }, scripts: { test: "x" } }) }, (root) => {
    const problems = checkDocs(root);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /engines/);
  });
});
