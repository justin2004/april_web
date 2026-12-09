"""Stage only downloaded Lisp sources for the browser's ASDF registry."""
from pathlib import Path
import shutil
import sys

quicklisp, destination = map(Path, sys.argv[1:])
destination.mkdir(parents=True, exist_ok=True)
for source in sorted(quicklisp.glob("dists/*/software/*")):
    if source.is_dir() and not (source / "lparallel.asd").is_file():
        shutil.copytree(source, destination / source.name, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns(".git", "*.fas", "*.fasl", "*.fasc"))

# The bundled ECL requires a lexical environment argument for EXPAND-DEFTYPE.
for source in destination.glob("introspect-environment-*/default.lisp"):
    contents = source.read_text()
    updated = contents.replace("(or abcl ecl lispworks) (ignore env)",
                               "(or abcl lispworks) (ignore env)")
    updated = updated.replace("(si::expand-deftype type)",
                              "(si::expand-deftype type env)")
    if updated != contents:
        source.write_text(updated)
