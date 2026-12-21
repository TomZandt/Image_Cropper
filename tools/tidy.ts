// Tidy: bring this clone back to a clean `main` that matches GitHub, without losing work.
// Deletes a local or remote branch only when its work is provably on main (merged, or its pull
// request was merged at exactly this commit, or its files equal main). Anything else is kept and
// reported. Run: npm run tidy   (add --dry-run to only report)
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { statSync } from "node:fs";
import { dirname, resolve, relative, isAbsolute, join } from "node:path";

const run = promisify(execFile);
const dry = process.argv.includes("--dry-run");
// A workspace touched this recently may still have an agent working in it, so it is left for next time.
const idleArg = process.argv.find((a) => a.startsWith("--idle-minutes="));
const IDLE_MS = (idleArg ? Number(idleArg.split("=")[1]) : 5) * 60_000;

// Branches we never touch: the trunk and the release bot's pull request branch.
const PROTECTED = (name: string) => name === "main" || name.startsWith("release-please--");

async function out(cmd: string, args: string[]): Promise<string> {
  const { stdout } = await run(cmd, args, { maxBuffer: 16 * 1024 * 1024 });
  return stdout.trim();
}

async function ok(cmd: string, args: string[]): Promise<boolean> {
  try {
    await run(cmd, args);
    return true;
  } catch {
    return false;
  }
}

const firstLine = (e: unknown) => String(e instanceof Error ? e.message : e).split("\n").find((l) => l.trim()) ?? "";
const git = (...args: string[]) => out("git", args);

// Rebuildable folders that may be thrown away with a worktree. Any other git-ignored file might be
// an agent's notes or output, so a worktree holding one is kept.
const DISPOSABLE = ["node_modules/", "src-tauri/target/", "dist/"];

// Why a worktree cannot be removed yet, or null when it holds nothing worth keeping.
async function worktreeHolds(wt: string, isMainCheckout: boolean): Promise<string | null> {
  const lines = (await out("git", ["-C", wt, "status", "--porcelain", "--ignored"])).split("\n").filter(Boolean);
  if (lines.some((l) => !l.startsWith("!! "))) return "uncommitted changes";
  // Switching branches in the main checkout deletes nothing, so its ignored folders do not matter.
  if (isMainCheckout) return null;
  const keep = lines.map((l) => l.slice(3)).filter((f) => !DISPOSABLE.some((d) => f === d || f.startsWith(d)));
  return keep.length ? `ignored files (${keep.slice(0, 3).join(", ")})` : null;
}

// True when the workspace's git state changed within the idle window (an agent may be mid-task).
async function recentlyActive(wt: string): Promise<boolean> {
  if (IDLE_MS <= 0) return false;
  const gitdir = await out("git", ["-C", wt, "rev-parse", "--absolute-git-dir"]);
  return ["index", join("logs", "HEAD")].some((f) => {
    try {
      return Date.now() - statSync(join(gitdir, f)).mtimeMs < IDLE_MS;
    } catch {
      return false;
    }
  });
}

// Why it is safe to delete `branch`, or null when it is not. A merged pull request at exactly this
// commit is always enough. "Same files as main" or "merged into main" also count, but only for a
// branch whose remote copy is already gone (`wasPublished`), so a brand-new branch with no commits
// yet, which looks identical to main, is never mistaken for a finished one.
async function onMain(branch: string, tip: string, wasPublished: boolean): Promise<string | null> {
  if (wasPublished && (await ok("git", ["merge-base", "--is-ancestor", tip, "origin/main"]))) return "merged into main";
  // Squash-merging rewrites commits, so also accept: same files as main.
  if (wasPublished && (await ok("git", ["diff", "--quiet", "origin/main", tip]))) return "same files as main";
  try {
    const json = await out("gh", ["pr", "list", "--state", "merged", "--head", branch, "--json", "headRefOid", "--limit", "20"]);
    const prs = JSON.parse(json) as { headRefOid: string }[];
    if (prs.some((p) => p.headRefOid === tip)) return "its pull request was merged at this commit";
  } catch {
    // gh missing or offline: fall through and keep the branch.
  }
  return null;
}

// branch -> worktree path, for every worktree with a branch checked out.
async function listWorktrees(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let path = "";
  for (const line of (await git("worktree", "list", "--porcelain")).split("\n")) {
    if (line.startsWith("worktree ")) path = line.slice(9);
    if (line.startsWith("branch refs/heads/")) map.set(line.slice(18), path);
  }
  return map;
}

async function main() {
  const kept: string[] = [];
  const done: string[] = [];
  const say = (s: string) => console.log(s);
  const record = (s: string) => {
    done.push(s);
    say(`- ${s}`);
  };

  say(dry ? "Dry run: nothing will be changed.\n" : "");
  await git("fetch", "--prune", "origin");

  // Which branches are checked out in some worktree (those cannot be deleted from here).
  const worktrees = await listWorktrees();
  const here = await git("rev-parse", "--show-toplevel");

  // Everything an agent makes must live inside the repo folder, so copying or moving that one
  // folder takes it all. Report any worktree that lives elsewhere. Drop records of folders that are gone.
  const root = dirname(resolve(await git("rev-parse", "--path-format=absolute", "--git-common-dir")));
  if (!dry) await git("worktree", "prune");
  for (const wt of new Set(worktrees.values())) {
    const rel = relative(root, resolve(wt));
    if (rel.startsWith("..") || isAbsolute(rel)) kept.push(`worktree ${wt} is outside the repo folder; finish it, then \`git worktree remove\` it`);
  }

  // Local branches.
  const locals = (await git("for-each-ref", "--format=%(refname:short)\t%(objectname)\t%(upstream:track)", "refs/heads")).split("\n").filter(Boolean);
  for (const row of locals) {
    const [name, tip, track] = row.split("\t");
    if (PROTECTED(name)) continue;
    try {
    const proof = await onMain(name, tip, track === "[gone]");
    if (!proof) {
      const ahead = await git("rev-list", "--count", `origin/main..${tip}`);
      kept.push(`${name}: KEPT, ${ahead} commit(s) not on main, or still in progress`);
      continue;
    }
    const wt = worktrees.get(name);
    if (wt) {
      const holds = await worktreeHolds(wt, resolve(wt) === root);
      if (holds) {
        kept.push(`${name}: KEPT, its worktree ${wt} has ${holds}`);
        continue;
      }
      if (resolve(wt) !== root && (await recentlyActive(wt))) {
        kept.push(`${name}: KEPT for now, its worktree was active in the last ${IDLE_MS / 60_000} minutes; run tidy again later`);
        continue;
      }
      if (resolve(wt) === root) {
        // The main checkout can never be removed. Put it back on main, then the branch can go.
        if (!dry) await out("git", ["-C", wt, "switch", "main"]);
        record(`switched the main checkout back to main`);
      } else if (resolve(wt) === resolve(here)) {
        kept.push(`${name}: KEPT, you are inside it; run tidy from the main checkout`);
        continue;
      } else {
        if (!dry) await git("worktree", "remove", wt);
        record(`removed worktree ${wt}`);
      }
    }
    if (!dry) await git("branch", "-D", name);
    record(`deleted local ${name} (${proof}). Restore: git branch ${name} ${tip}`);
    } catch (e) {
      kept.push(`${name}: KEPT, git refused: ${firstLine(e)}`);
    }
  }

  // Remote branches.
  const remotes = (await git("for-each-ref", "--format=%(refname)\t%(objectname)", "refs/remotes/origin")).split("\n").filter(Boolean);
  for (const row of remotes) {
    const [ref, tip] = row.split("\t");
    const name = ref.replace(/^refs\/remotes\/origin\//, "");
    if (name === "HEAD" || PROTECTED(name)) continue;
    try {
    const proof = await onMain(name, tip, false);
    if (!proof) {
      kept.push(`origin/${name}: KEPT, no merged pull request at this commit`);
      continue;
    }
    if (!dry) await git("push", "origin", "--delete", name);
    record(`deleted remote ${name} (${proof}). Restore: git push origin ${tip}:refs/heads/${name}`);
    } catch (e) {
      kept.push(`origin/${name}: KEPT, git refused: ${firstLine(e)}`);
    }
  }

  // Bring main level with GitHub, only ever by fast-forward.
  try {
    const mainWt = (await listWorktrees()).get("main");
    if (mainWt) {
      const clean = (await out("git", ["-C", mainWt, "status", "--porcelain"])) === "";
      if (!clean) kept.push("main: not updated, it has uncommitted changes");
      else {
        if (!dry) await out("git", ["-C", mainWt, "merge", "--ff-only", "origin/main"]);
        record("main fast-forwarded to origin/main");
      }
    } else {
      if (!dry) await git("fetch", "origin", "main:main");
      record("main fast-forwarded to origin/main");
    }
  } catch (e) {
    kept.push(`main: not updated, it cannot fast-forward (local main has its own commits?): ${firstLine(e)}`);
  }

  if (done.length === 0) say("- nothing to delete");
  if (kept.length) {
    say("\nLeft alone, check these:");
    for (const k of kept) say(`- ${k}`);
  }
  const current = await git("branch", "--show-current");
  if (current !== "main" && !dry) say(`\nNote: this checkout is on ${current || "a detached HEAD"}. \`git switch main\` to test on main.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
