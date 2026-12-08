#!/usr/bin/env python3
"""COSYlanguages design drift guard.

Fails when this repo's design tokens diverge from the COSYlanguages canonical
contract, or when dark mode is reintroduced.

Checks
  1. Light-only: no active `prefers-color-scheme: dark` at-rule and no
     `[data-theme="dark"]` selector anywhere in the repo's CSS.
  2. Canonical base values (first definition per file):
       --cosy-color-cream  = #FAF7F2
       --cosy-color-ink    = #1C1917
       --cosy-font-sans    contains Commissioner (or the tools' "COSY Sans")
       --cosy-font-serif   contains Fraunces
  3. A SHA-256 lock (design-drift.lock) of the light `:root` token block of the
     repo's primary token file. Run with --update after an intentional change.
"""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCK = os.path.join(ROOT, "design-drift.lock")

CANON_CREAM = "#FAF7F2"
CANON_INK = "#1C1917"
ALLOWED_SANS = ("commissioner", "cosy sans")
ALLOWED_SERIF = ("fraunces", "cosy serif")

MEDIA_DARK = re.compile(r"@media([^{]*prefers-color-scheme\s*:\s*dark[^{]*)\{", re.I)
DATA_DARK = re.compile(r"\[\s*data-theme\s*=\s*['\"]dark['\"]\s*\]", re.I)
CREAM = re.compile(r"--cosy-color-cream\s*:\s*([^;]+);")
INK = re.compile(r"--cosy-color-ink\s*:\s*([^;]+);")
SANS = re.compile(r"--cosy-font-sans\s*:\s*([^;]+);")
SERIF = re.compile(r"--cosy-font-serif\s*:\s*([^;]+);")
DEF_COUNT = re.compile(r"--cosy-[a-z0-9-]+\s*:")


def css_files():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in ("node_modules", ".git")]
        for name in filenames:
            if not name.endswith(".css"):
                continue
            path = os.path.join(dirpath, name)
            if "ecosystem-strip" in path:
                continue
            yield path


def rel(path):
    return os.path.relpath(path, ROOT)


def first_root_block(src):
    idx = src.find(":root")
    if idx == -1:
        return ""
    brace = src.find("{", idx)
    if brace == -1:
        return ""
    depth = 0
    for i in range(brace, len(src)):
        if src[i] == "{":
            depth += 1
        elif src[i] == "}":
            depth -= 1
            if depth == 0:
                return src[brace + 1:i]
    return ""


def token_decls(block):
    decls = []
    for line in block.splitlines():
        line = line.strip()
        if not line or line.startswith("/*"):
            continue
        m = re.match(r"(--cosy-[a-z0-9-]+)\s*:\s*(.+?);?\s*$", line)
        if m:
            value = re.sub(r"\s+", " ", m.group(2)).strip()
            decls.append(f"{m.group(1)}: {value}")
    return sorted(decls)


def main():
    update = "--update" in sys.argv
    violations = []

    for path in css_files():
        src = open(path, encoding="utf-8", errors="ignore").read()

        for m in MEDIA_DARK.finditer(src):
            if "not all" not in m.group(1).lower():
                violations.append(f"{rel(path)}: active prefers-color-scheme: dark at-rule")
        for _ in DATA_DARK.finditer(src):
            violations.append(f"{rel(path)}: [data-theme=\"dark\"] selector present")

        def alias(value):
            return "var(" in value.lower()

        m = CREAM.search(src)
        if m and not alias(m.group(1)) and m.group(1).strip().upper() != CANON_CREAM:
            violations.append(f"{rel(path)}: --cosy-color-cream = {m.group(1).strip()} (want {CANON_CREAM})")
        m = INK.search(src)
        if m and not alias(m.group(1)) and m.group(1).strip().upper() != CANON_INK:
            violations.append(f"{rel(path)}: --cosy-color-ink = {m.group(1).strip()} (want {CANON_INK})")
        for m in SANS.finditer(src):
            v = m.group(1).lower()
            if not alias(v) and not any(a in v for a in ALLOWED_SANS):
                violations.append(f"{rel(path)}: --cosy-font-sans = {m.group(1).strip()} (want Commissioner)")
        for m in SERIF.finditer(src):
            v = m.group(1).lower()
            if not alias(v) and not any(a in v for a in ALLOWED_SERIF):
                violations.append(f"{rel(path)}: --cosy-font-serif = {m.group(1).strip()} (want Fraunces)")

    # Primary token file = file with the most --cosy-* definitions.
    best = None
    best_count = -1
    for path in css_files():
        src = open(path, encoding="utf-8", errors="ignore").read()
        count = len(DEF_COUNT.findall(src))
        if count > best_count:
            best_count = count
            best = path

    if best and best_count > 0:
        src = open(best, encoding="utf-8", errors="ignore").read()
        decls = token_decls(first_root_block(src))
        digest = hashlib.sha256("\n".join(decls).encode("utf-8")).hexdigest()
        record = {"file": rel(best), "sha256": digest}
        if update:
            with open(LOCK, "w", encoding="utf-8") as fh:
                json.dump(record, fh, indent=2)
                fh.write("\n")
            print(f"design-drift: wrote lock for {rel(best)} ({digest[:12]}…)")
            return 0
        if not os.path.exists(LOCK):
            violations.append("design-drift.lock missing (run: python3 scripts/check-design-drift.py --update)")
        else:
            locked = json.load(open(LOCK, encoding="utf-8"))
            if locked.get("sha256") != digest or locked.get("file") != rel(best):
                violations.append(
                    f"canonical token block changed: {rel(best)} hash {digest[:12]}… != lock {str(locked.get('sha256'))[:12]}… "
                    "(run --update if intentional)")
    elif update:
        print("design-drift: no local --cosy-* token file; nothing to lock")

    if violations:
        print("Design drift detected:\n")
        for v in violations:
            print("  - " + v)
        print("\nThe COSYlanguages design contract drifted from the canonical COSYlanguages system.")
        return 1

    print("design-drift: OK — canonical tokens and light-only mode intact")
    return 0


if __name__ == "__main__":
    sys.exit(main())
