#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
ECL_WASM_PREFIX=${ECL_WASM_PREFIX:-"$PWD/.build-deps/ecl-wasm"}
if [[ ! -f "$ECL_WASM_PREFIX/lib/libecl.a" ]]; then
  echo "ECL WebAssembly library missing at $ECL_WASM_PREFIX/lib/libecl.a. Run make deps-ecl." >&2
  exit 1
fi
: "${APRIL_DEPS:?Set APRIL_DEPS to an unpacked ASDF source registry for April dependencies}"
: "${ASDF_LISP:?Set ASDF_LISP to the ASDF source or ECL bytecode file}"
test -f "$ASDF_LISP"
command -v emcc >/dev/null
APRIL_SOURCE=${APRIL_SOURCE:-"$PWD/april"}
test -f "$APRIL_SOURCE/april.asd"
test -d "$APRIL_DEPS"
asdf_path=/runtime/asdf.lisp
if [[ "$ASDF_LISP" == *.fasc ]]; then
  asdf_path=/runtime/asdf.fasc
fi
mkdir -p dist
build_dir=$(mktemp -d)
trap 'rm -rf -- "$build_dir"' EXIT
link_runtime() {
  local output=$1
  shift
  emcc "$@" runtime/bridge.c -I"$ECL_WASM_PREFIX/include" \
  -L"$ECL_WASM_PREFIX/lib" -lecl ${ECL_WASM_LIBS:--leclgc -leclgmp} \
  --preload-file "$ASDF_LISP@$asdf_path" \
  --preload-file "$ECL_WASM_PREFIX/share/ecl/help.doc@/runtime/help.doc" \
  --preload-file "runtime/lparallel@/runtime/lparallel" \
  --preload-file "runtime/bordeaux-threads@/runtime/bordeaux-threads" \
  --preload-file "runtime/boot.lisp@/runtime/boot.lisp" \
  --preload-file "runtime/evaluate.lisp@/runtime/evaluate.lisp" \
  -sMODULARIZE=1 -sEXPORT_NAME=createApril -sENVIRONMENT=worker \
  -sSTACK_SIZE=16777216 -sINITIAL_MEMORY=33554432 --profiling-funcs -sBINARYEN_EXTRA_PASSES=flatten,spill-pointers,simplify-locals-notee-nostructure,vacuum,coalesce-locals,reorder-locals,strip-debug \
  -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=536870912 \
  -sEXPORTED_RUNTIME_METHODS=FS -sINVOKE_RUN=0 -O0 -o "$output/runtime.js"
}
source_files=(
  --preload-file "runtime/load-systems.lisp@/runtime/load-systems.lisp"
  --preload-file "$APRIL_SOURCE@/april" --exclude-file '*/.git*'
  --preload-file "$APRIL_DEPS@/deps"
)
link_runtime "$build_dir" "${source_files[@]}"
"${EMSDK_NODE:-node}" runtime/compile-april.cjs "$build_dir" "$build_dir/compiled"
if [[ -s "$build_dir/compiled/load-order.lisp" ]]; then
  link_runtime dist --preload-file "$build_dir/compiled@/compiled"
else
  link_runtime dist "${source_files[@]}" --preload-file "$build_dir/compiled@/compiled"
fi
cp web/* dist/
