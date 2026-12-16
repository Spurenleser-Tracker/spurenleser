#!/usr/bin/env python3
"""Build and publish the static Spurenleser website."""

import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
WEBSITE = ROOT / "website"
PUBLIC = WEBSITE / "public"
ORIGIN = "git@github.com:Spurenleser-Tracker/spurenleser.git"
PAGES_REF = "refs/heads/gh-pages"


def git(*args, capture=False, check=True, env=None, cwd=ROOT):
    return subprocess.run(
        ["git", *args], cwd=cwd, env=env, check=check,
        capture_output=capture, text=True,
    )


def publish():
    fetch_urls = git("remote", "get-url", "--all", "origin", capture=True)
    push_urls = git("remote", "get-url", "--all", "--push", "origin", capture=True)
    if any(result.stdout.splitlines() != [ORIGIN] for result in (fetch_urls, push_urls)):
        raise SystemExit(f"Publishing requires origin fetch and push URLs to be {ORIGIN}")

    git_dir = git("rev-parse", "--absolute-git-dir", capture=True).stdout.strip()
    remote = git("ls-remote", "--exit-code", "origin", PAGES_REF, capture=True, check=False)
    parent = None
    if remote.returncode == 0:
        parent = remote.stdout.split()[0]
        git("fetch", "--no-tags", "--no-write-fetch-head", "origin", parent)
    elif remote.returncode != 2:
        raise SystemExit(remote.stderr.strip() or "Cannot read the Pages branch from origin.")

    with tempfile.TemporaryDirectory(prefix="spurenleser-pages-") as directory:
        env = os.environ | {
            "GIT_DIR": git_dir,
            "GIT_WORK_TREE": str(PUBLIC),
            "GIT_INDEX_FILE": str(Path(directory) / "index"),
        }
        git("read-tree", "--empty", env=env, cwd=PUBLIC)
        git("add", "--all", "--force", "--", ".", env=env, cwd=PUBLIC)
        tree = git("write-tree", capture=True, env=env, cwd=PUBLIC).stdout.strip()

    parent_args = []
    if parent:
        if tree == git("rev-parse", f"{parent}^{{tree}}", capture=True).stdout.strip():
            print("The published files already match this build.")
            return
        parent_args = ["-p", parent]

    commit = git(
        "commit-tree", tree, *parent_args, "-m", "Publish Spurenleser website",
        capture=True,
    ).stdout.strip()
    git("push", "--no-follow-tags", "origin", f"{commit}:{PAGES_REF}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish", action="store_true", help="Push generated files to origin/gh-pages.")
    args = parser.parse_args()
    for script in ("build.py", "check.py"):
        subprocess.run([sys.executable, str(WEBSITE / script)], cwd=ROOT, check=True)
    if args.publish:
        publish()


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        if error.stderr:
            sys.stderr.write(error.stderr)
        sys.exit(error.returncode)
