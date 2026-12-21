// Tidy deletes branches and worktrees, so these tests run it against throwaway git repos
// (a bare "origin" plus a clone) and check it never loses work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TIDY = fileURLToPath(new URL("./tidy.ts", import.meta.url));
const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
};
// These repos have no GitHub remote, so tidy's `gh` pull request proof finds nothing and only the git
// proofs are exercised.

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, env: ENV, encoding: "utf8" }).trim();
}

function commit(cwd: string, file: string, text: string): void {
  writeFileSync(join(cwd, file), text);
  git(cwd, "add", file);
  git(cwd, "commit", "-q", "-m", `edit ${file}`);
}

function tidy(cwd: string, ...flags: string[]): string {
  return execFileSync(process.execPath, [TIDY, "--idle-minutes=0", ...flags], { cwd, env: ENV, encoding: "utf8" });
}

// A bare origin and a clone of it with one commit on main.
function setup() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "tidy-")));
  const origin = join(base, "origin.git");
  const repo = join(base, "repo");
  mkdirSync(origin);
  git(origin, "init", "-q", "--bare", "-b", "main");
  git(base, "clone", "-q", origin, repo);
  git(repo, "checkout", "-q", "-b", "main");
  commit(repo, "a.txt", "one");
  git(repo, "push", "-q", "-u", "origin", "main");
  return { base, repo, origin, done: () => rmSync(base, { recursive: true, force: true }) };
}

const branches = (repo: string) => git(repo, "branch", "--format=%(refname:short)").split("\n");

test("keeps a branch with commits that are not on main", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/work");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "switch", "-q", "main");
    tidy(t.repo);
    assert.ok(branches(t.repo).includes("feat/work"));
  } finally {
    t.done();
  }
});

test("keeps a brand-new branch with no commits yet", () => {
  const t = setup();
  try {
    git(t.repo, "branch", "fresh");
    tidy(t.repo);
    assert.ok(branches(t.repo).includes("fresh"));
  } finally {
    t.done();
  }
});

test("keeps a pushed branch that is not merged, locally and on origin", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/pushed");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/pushed");
    git(t.repo, "switch", "-q", "main");
    tidy(t.repo);
    assert.ok(branches(t.repo).includes("feat/pushed"));
    assert.match(git(t.repo, "ls-remote", "--heads", "origin", "feat/pushed"), /feat\/pushed/);
  } finally {
    t.done();
  }
});

test("deletes a branch that was squash-merged and whose remote copy is gone", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    // Squash-merge on main: same files, different commit. Then GitHub deletes the remote branch.
    git(t.repo, "switch", "-q", "main");
    git(t.repo, "merge", "-q", "--squash", "feat/done");
    git(t.repo, "commit", "-q", "-m", "squash");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "push", "-q", "origin", "--delete", "feat/done");
    tidy(t.repo);
    assert.ok(!branches(t.repo).includes("feat/done"));
  } finally {
    t.done();
  }
});

test("keeps a finished branch whose worktree has uncommitted changes", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    git(t.repo, "switch", "-q", "main");
    git(t.repo, "merge", "-q", "--squash", "feat/done");
    git(t.repo, "commit", "-q", "-m", "squash");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "push", "-q", "origin", "--delete", "feat/done");
    const wt = join(t.repo, ".claude", "worktrees", "done");
    git(t.repo, "worktree", "add", "-q", wt, "feat/done");
    writeFileSync(join(wt, "scratch.txt"), "not committed");
    tidy(t.repo);
    assert.ok(branches(t.repo).includes("feat/done"));
    assert.ok(existsSync(join(wt, "scratch.txt")));
  } finally {
    t.done();
  }
});

test("keeps a finished branch whose worktree holds git-ignored notes, and drops rebuildable caches", () => {
  const t = setup();
  try {
    writeFileSync(join(t.repo, ".gitignore"), ".scratch/\nnode_modules/\n");
    git(t.repo, "add", ".gitignore");
    git(t.repo, "commit", "-q", "-m", "ignore");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    git(t.repo, "switch", "-q", "main");
    git(t.repo, "merge", "-q", "--squash", "feat/done");
    git(t.repo, "commit", "-q", "-m", "squash");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "push", "-q", "origin", "--delete", "feat/done");
    const wt = join(t.repo, ".claude", "worktrees", "done");
    git(t.repo, "worktree", "add", "-q", wt, "feat/done");
    mkdirSync(join(wt, "node_modules"));
    writeFileSync(join(wt, "node_modules", "x.js"), "cache");
    mkdirSync(join(wt, ".scratch"));
    writeFileSync(join(wt, ".scratch", "notes.md"), "my notes");
    const log = tidy(t.repo);
    assert.match(log, /ignored files/);
    assert.ok(existsSync(join(wt, ".scratch", "notes.md")));
    assert.ok(branches(t.repo).includes("feat/done"));
    // Once the notes are gone, only the cache is left and the worktree can go.
    rmSync(join(wt, ".scratch"), { recursive: true });
    tidy(t.repo);
    assert.ok(!existsSync(wt));
  } finally {
    t.done();
  }
});

test("prints the commit to restore for every branch it deletes", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    const tip = git(t.repo, "rev-parse", "HEAD");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    git(t.repo, "switch", "-q", "main");
    git(t.repo, "merge", "-q", "--squash", "feat/done");
    git(t.repo, "commit", "-q", "-m", "squash");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "push", "-q", "origin", "--delete", "feat/done");
    const log = tidy(t.repo);
    assert.ok(log.includes(`git branch feat/done ${tip}`));
    git(t.repo, "branch", "feat/done", tip); // and the restore command really works
    assert.ok(branches(t.repo).includes("feat/done"));
  } finally {
    t.done();
  }
});

test("removes the worktree of a finished branch", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    git(t.repo, "switch", "-q", "main");
    git(t.repo, "merge", "-q", "--squash", "feat/done");
    git(t.repo, "commit", "-q", "-m", "squash");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "push", "-q", "origin", "--delete", "feat/done");
    const wt = join(t.repo, ".claude", "worktrees", "done");
    git(t.repo, "worktree", "add", "-q", wt, "feat/done");
    tidy(t.repo);
    assert.ok(!existsSync(wt));
    assert.ok(!branches(t.repo).includes("feat/done"));
  } finally {
    t.done();
  }
});

test("puts the main checkout back on main instead of removing it", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    // Merge to origin's main from a second clone, so this checkout stays on the branch.
    const other = join(t.base, "other");
    git(t.base, "clone", "-q", t.origin, other);
    git(other, "merge", "-q", "--squash", "origin/feat/done");
    git(other, "commit", "-q", "-m", "squash");
    git(other, "push", "-q", "origin", "main");
    git(other, "push", "-q", "origin", "--delete", "feat/done");
    // The main checkout always has ignored folders (.claude, .scratch); they must not block this.
    writeFileSync(join(t.repo, ".git", "info", "exclude"), ".scratch/\n");
    mkdirSync(join(t.repo, ".scratch"));
    writeFileSync(join(t.repo, ".scratch", "n.md"), "notes");
    tidy(t.repo);
    assert.ok(existsSync(join(t.repo, ".scratch", "n.md")));
    assert.equal(git(t.repo, "branch", "--show-current"), "main");
    assert.ok(!branches(t.repo).includes("feat/done"));
    assert.equal(git(t.repo, "rev-parse", "main"), git(t.repo, "rev-parse", "origin/main"));
    assert.ok(existsSync(t.repo));
  } finally {
    t.done();
  }
});

test("never touches the release bot's branch", () => {
  const t = setup();
  try {
    git(t.repo, "push", "-q", "origin", "main:release-please--branches--main");
    tidy(t.repo);
    assert.match(git(t.repo, "ls-remote", "--heads", "origin"), /release-please--branches--main/);
  } finally {
    t.done();
  }
});

test("--dry-run changes nothing", () => {
  const t = setup();
  try {
    git(t.repo, "switch", "-q", "-c", "feat/done");
    commit(t.repo, "b.txt", "work");
    git(t.repo, "push", "-q", "-u", "origin", "feat/done");
    git(t.repo, "switch", "-q", "main");
    git(t.repo, "merge", "-q", "--squash", "feat/done");
    git(t.repo, "commit", "-q", "-m", "squash");
    git(t.repo, "push", "-q", "origin", "main");
    git(t.repo, "push", "-q", "origin", "--delete", "feat/done");
    tidy(t.repo, "--dry-run");
    assert.ok(branches(t.repo).includes("feat/done"));
  } finally {
    t.done();
  }
});
