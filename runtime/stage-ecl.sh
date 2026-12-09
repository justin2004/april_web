#!/usr/bin/env bash
set -euo pipefail
build_dir=$1
prefix=$2
mkdir -p "$prefix/include/ecl" "$prefix/lib"
cp -RL "$build_dir/ecl/." "$prefix/include/ecl/"
install -m 644 "$build_dir/libeclgc.a" "$build_dir/libeclgmp.a" "$prefix/lib/"
install -m 644 "$build_dir/libecl.a" "$prefix/lib/"
