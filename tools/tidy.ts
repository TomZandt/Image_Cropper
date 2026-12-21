// Tidy: bring this clone back to a clean `main` that matches GitHub, without losing work.
// Deletes a local or remote branch only when its work is provably on main (merged, or its pull
// request was merged at exactly this commit, or its files equal main). Anything else is kept and
// reported. Run: npm run tidy   (add --dry-run to only report)
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const dry = process.argv.includes("--dry-run");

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

const git = (...args: string[]) => out("git", args);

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

async function main() {
  const kept: string[] = [];
  const done: string[] = [];
  const say = (s: string) => console.log(s);

  say(dry ? "Dry run: nothing will be changed.\n" : "");
  await git("fetch", "--prune", "origin");

  // Which branches are checked out in some worktree (those cannot be deleted from here).
  const worktrees = new Map<string, string>(); // branch -> path
  let path = "";
  for (const line of (await git("worktree", "list", "--porcelain")).split("\n")) {
    if (line.startsWith("worktree ")) path = line.slice(9);
    if (line.startsWith("branch refs/heads/")) worktrees.set(line.slice(18), path);
  }
  const here = await git("rev-parse", "--show-toplevel");

  // Local branches.
  const locals = (await git("for-each-ref", "--format=%(refname:short)\t%(objectname)\t%(upstream:track)", "refs/heads")).split("\n").filter(Boolean);
  for (const row of locals) {
    const [name, tip, track] = row.split("\t");
    if (PROTECTED(name)) continue;
    const proof = await onMain(name, tip, track === "[gone]");
    if (!proof) {
      const ahead = await git("rev-list", "--count", `origin/main..${tip}`);
      kept.push(`${name}: KEPT, ${ahead} commit(s) not on main, or still in progress`);
      continue;
    }
    const wt = worktrees.get(name);
    if (wt) {
      const clean = (await out("git", ["-C", wt, "status", "--porcelain"])) === "";
      if (!clean) {
        kept.push(`${name}: KEPT, its worktree ${wt} has uncommitted changes`);
        continue;
      }
      if (wt === here) {
        kept.push(`${name}: KEPT, you are inside it; run tidy from the main checkout`);
        continue;
      }
      if (!dry) await git("worktree", "remove", wt);
      done.push(`removed worktree ${wt}`);
    }
    if (!dry) await git("branch", "-D", name);
    done.push(`deleted local ${name} (${proof})`);
  }

  // Remote branches.
  const remotes = (await git("for-each-ref", "--format=%(refname)\t%(objectname)", "refs/remotes/origin")).split("\n").filter(Boolean);
  for (const row of remotes) {
    const [ref, tip] = row.split("\t");
    const name = ref.replace(/^refs\/remotes\/origin\//, "");
    if (name === "HEAD" || PROTECTED(name)) continue;
    const proof = await onMain(name, tip, false);
    if (!proof) {
      kept.push(`origin/${name}: KEPT, no merged pull request at this commit`);
      continue;
    }
    if (!dry) await git("push", "origin", "--delete", name);
    done.push(`deleted remote ${name} (${proof})`);
  }

  // Bring main level with GitHub, only ever by fast-forward.
  const mainWt = worktrees.get("main");
  if (mainWt) {
    const clean = (await out("git", ["-C", mainWt, "status", "--porcelain"])) === "";
    if (!clean) kept.push("main: not updated, it has uncommitted changes");
    else if (!dry) await out("git", ["-C", mainWt, "merge", "--ff-only", "origin/main"]);
    if (clean) done.push("main fast-forwarded to origin/main");
  } else if (!dry) {
    await git("fetch", "origin", "main:main");
    done.push("main fast-forwarded to origin/main");
  }

  for (const d of done) say(`- ${d}`);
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
