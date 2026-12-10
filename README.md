# April Web 

## April APL in the browser

A static REPL that targets [April](https://github.com/phantomics/april) on ECL WebAssembly. Each tab has its own in-memory workspace. Stop and Reset replace the worker and clear its workspace. Evaluation stays inside the worker.

## Running

[April Web](https://justin2004.github.io/april_web/)

## Building and Running Locally

On a Debian derivative:

- have `git` and `make` installed
- clone this repo
- `make deps`
- `make build-fast`
- `python3 -m http.server --bind 127.0.0.1 --directory dist 8080`
- browse to `http://127.0.0.1:8080`

## Acknowledgements

[Andrew Sengul](https://github.com/phantomics) did the hard work by making April.

Also, I've used [Adam Brudzewsky's](https://github.com/abrudz/) [language bar](https://github.com/abrudz/lb) for entering APL glyphs

---

## Prerequisites

There is no ready-made ECL WebAssembly package in this setup. Ubuntu's `ecl` package installs native ECL. This project needs the WebAssembly-targeted static library (`libecl.a`) and headers, built from ECL source.

On Debian or Ubuntu, install Make once, then run the dependency target from the project directory:

```sh
sudo apt-get install make
make deps
source .build-deps/emsdk/emsdk_env.sh
emcc --version
```

`make deps` installs the host packages using `sudo apt-get` and installs the [Emscripten SDK](https://emscripten.org/docs/getting_started/downloads.html) in `.build-deps/emsdk`. Set `EMSDK_VERSION` on the Make command line to select a specific SDK release. Use the same active SDK to cross-build ECL and link the REPL.

Build ECL with `make deps-ecl`. This fetches ECL from GitLab, builds native ECL, and then cross-compiles the static library into `.build-deps/ecl-wasm`. The build script uses that path by default. Set `JOBS` to change build parallelism or `ECL_WASM_PREFIX` to use a different prefix. See the [upstream cross-build instructions](https://gitlab.com/embeddable-common-lisp/ecl/-/blob/develop/INSTALL) for toolchain details.

## Build

The build runs `make deps-april` to clone April into `.build-deps/`, check out commit `0001af6d518d0e8fdf6a7d1688dd92a2fd9b29df`, and apply `runtime/april-web.patch`.

```sh
make build
```

`make build` runs `deps-ecl` and `deps-lisp`. To fetch the Lisp dependencies separately, run `make deps-lisp`. It uses native ECL to download April's dependencies through Quicklisp, stages their sources in `.build-deps/april-lisp`, and uses the ASDF source bundled with ECL. The browser build uses the serial adapter in `runtime/lparallel/`.

You can override `APRIL_DEPS` and `ASDF_LISP` on the Make command line to use existing sources.

The linker defaults to `-leclgc -leclgmp` alongside `libecl.a`. Set `ECL_WASM_LIBS` to the library flags for your ECL build if its dependencies are installed differently.

Run `make build-fast` to compile April and its dependencies to target-compatible bytecode and publish to `dist/`. The worker loads the bytecode in build-time dependency order. A generated Unicode category table supplies April’s alphanumeric character check.

## Preview and publish

Preview with `python3 -m http.server --bind 127.0.0.1 --directory dist 8080` and open `http://127.0.0.1:8080`. Publish the contents of `dist/` to a static HTTPS host with `application/wasm` for the Wasm asset. Include the generated Emscripten data file alongside the JavaScript and Wasm.

## Browser smoke test

- Run `+/⍳10` and expect `55`. Run `÷⍳5` for exact fractions and `2 3⍴⍳6` for aligned matrix output.
- Submit `a←5`, then `a+2` in a separate run and expect `7`. Define a function and call it in a subsequent run. Reset and confirm both definitions are gone.
- Submit malformed APL, check that the transcript shows an error, and then run valid APL in the same workspace.
- Check glyph insertion and Ctrl/Cmd+Enter. Stop an expensive expression and confirm a fresh workspace is available.
- Repeat in Chromium and Firefox. Check that evaluating code produces zero network requests after the runtime is ready.

The ECL WebAssembly library and C bridge have built successfully.
