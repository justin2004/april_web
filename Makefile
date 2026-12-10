SHELL := /bin/bash
.DEFAULT_GOAL := deps

EMSDK_VERSION ?= latest
EMSDK_DIR := $(CURDIR)/.build-deps/emsdk
APT_PACKAGES := build-essential git curl ca-certificates python3 util-linux libgmp-dev libgc-dev

.PHONY: deps deps-system deps-emsdk
deps: deps-emsdk

deps-system:
	sudo apt-get update
	sudo apt-get install -y $(APT_PACKAGES)

deps-emsdk: deps-system
	mkdir -p "$(dir $(EMSDK_DIR))"
	test -d "$(EMSDK_DIR)/.git" || git clone https://github.com/emscripten-core/emsdk.git "$(EMSDK_DIR)"
	cd "$(EMSDK_DIR)" && ./emsdk install "$(EMSDK_VERSION)" && ./emsdk activate "$(EMSDK_VERSION)"

DEPS_DIR := $(CURDIR)/.build-deps
APRIL_COMMIT := 0001af6d518d0e8fdf6a7d1688dd92a2fd9b29df
APRIL_PATCH := $(CURDIR)/runtime/april-web.patch
APRIL_PATCH_HASH := $(shell git hash-object "$(APRIL_PATCH)")
APRIL_SOURCE := $(DEPS_DIR)/april-$(APRIL_COMMIT)-$(APRIL_PATCH_HASH)

.PHONY: deps-april
deps: deps-april
deps-april: $(APRIL_SOURCE)/april.asd

$(APRIL_SOURCE)/april.asd: $(APRIL_PATCH)
	mkdir -p "$(DEPS_DIR)"
	@set -eu; \
		exec 9>"$(DEPS_DIR)/april.lock"; flock 9; \
		if [[ -f "$@" ]]; then touch "$@"; exit 0; fi; \
		stage=$$(mktemp -d "$(DEPS_DIR)/april-stage.XXXXXX"); \
		trap 'rm -rf -- "$$stage"' EXIT; \
		git clone --no-checkout https://github.com/phantomics/april.git "$$stage/source"; \
		git -C "$$stage/source" checkout --detach "$(APRIL_COMMIT)"; \
		git -C "$$stage/source" apply "$(APRIL_PATCH)"; \
		mv -T "$$stage/source" "$(APRIL_SOURCE)"

ECL_COMMIT := 8e454fbc28b9387150ee69fd7bb883f57b614dce
ECL_SOURCE := $(DEPS_DIR)/ecl-src-$(ECL_COMMIT)
ECL_HOST := $(DEPS_DIR)/ecl-host
ECL_WASM_PREFIX ?= $(DEPS_DIR)/ecl-wasm
JOBS ?= 2

.PHONY: deps-ecl build
deps-ecl:
	mkdir -p "$(DEPS_DIR)"
	flock "$(DEPS_DIR)/ecl-build.lock" $(MAKE) "$(ECL_WASM_PREFIX)/share/ecl/help.doc" $(if $(ASDF_LISP),,"$(ASDF_BUNDLE)")

$(ECL_WASM_PREFIX)/share/ecl/help.doc: $(ECL_WASM_PREFIX)/lib/libecl.a
	install -Dm644 "$(DEPS_DIR)/ecl-wasm-build/help.doc" "$@"

$(ECL_SOURCE)/configure:
	@set -eu; \
		stage=$$(mktemp -d "$(DEPS_DIR)/ecl-stage.XXXXXX"); \
		trap 'rm -rf -- "$$stage"' EXIT; \
		git clone --no-checkout https://gitlab.com/embeddable-common-lisp/ecl.git "$$stage/source"; \
		git -C "$$stage/source" checkout --detach "$(ECL_COMMIT)"; \
		mv -T "$$stage/source" "$(ECL_SOURCE)"

$(ECL_HOST)/bin/ecl: $(ECL_SOURCE)/configure
	mkdir -p "$(DEPS_DIR)/ecl-host-build"
	cd "$(ECL_SOURCE)" && buildir="$(DEPS_DIR)/ecl-host-build" ./configure --prefix="$(ECL_HOST)"
	$(MAKE) -C "$(DEPS_DIR)/ecl-host-build" -j$(JOBS)
	$(MAKE) -C "$(DEPS_DIR)/ecl-host-build" install

$(ECL_WASM_PREFIX)/lib/libecl.a: $(ECL_HOST)/bin/ecl runtime/fix-ecl-portable-gmp.py runtime/fix-ecl-wasm-gc.py
	python3 runtime/fix-ecl-portable-gmp.py "$(ECL_SOURCE)"
	python3 runtime/fix-ecl-wasm-gc.py "$(ECL_SOURCE)"
	if [[ -d "$(DEPS_DIR)/ecl-wasm-build" ]]; then \
		backup=$$(mktemp -d "$(DEPS_DIR)/ecl-wasm-failed.XXXXXX") && \
		mv "$(DEPS_DIR)/ecl-wasm-build" "$$backup/build"; \
	fi
	mkdir -p "$(DEPS_DIR)/ecl-wasm-build"
	cd "$(ECL_SOURCE)" && source "$(EMSDK_DIR)/emsdk_env.sh" && \
		export PATH="$(ECL_HOST)/bin:$$PATH" && \
		export ECL_TO_RUN="$(ECL_HOST)/bin/ecl" && \
		buildir="$(DEPS_DIR)/ecl-wasm-build" emconfigure ./configure --host=wasm32-unknown-emscripten \
		--build="$$(sh src/config.guess)" \
		--with-cross-config="$(ECL_SOURCE)/src/util/wasm32-unknown-emscripten.cross_config" \
		--prefix="$(ECL_WASM_PREFIX)" --disable-shared --disable-threads \
		--with-tcp=no --with-cmp=no && \
		test -x "$(DEPS_DIR)/ecl-wasm-build/CROSS-DPP" && \
		emmake $(MAKE) -C "$(DEPS_DIR)/ecl-wasm-build" -j$(JOBS)
	runtime/stage-ecl.sh "$(DEPS_DIR)/ecl-wasm-build" "$(ECL_WASM_PREFIX)"

ASDF_BUNDLE := $(ECL_WASM_PREFIX)/share/ecl/asdf.fasc

$(ASDF_BUNDLE): $(ECL_WASM_PREFIX)/lib/libecl.a
	install -Dm644 "$(DEPS_DIR)/ecl-wasm-build/asdf.fasc" "$@"
APRIL_DEPS ?= $(DEPS_DIR)/april-lisp
QUICKLISP_BOOTSTRAP := $(DEPS_DIR)/quicklisp.lisp

.PHONY: deps-lisp
deps-lisp: $(if $(filter $(DEPS_DIR)/april-lisp,$(APRIL_DEPS)),$(APRIL_DEPS)/.ready)
	test -d "$(APRIL_DEPS)"
	test -f "$(or $(ASDF_LISP),$(ASDF_BUNDLE))"

$(QUICKLISP_BOOTSTRAP):
	mkdir -p "$(DEPS_DIR)"
	curl --fail --location --silent --show-error https://beta.quicklisp.org/quicklisp.lisp -o "$@.tmp"
	mv "$@.tmp" "$@"

$(DEPS_DIR)/april-lisp/.ready: $(QUICKLISP_BOOTSTRAP) $(ECL_HOST)/bin/ecl runtime/fetch-lisp-deps.lisp runtime/stage-lisp-deps.py $(APRIL_SOURCE)/april.asd
	APRIL_SOURCE="$(APRIL_SOURCE)/" "$(ECL_HOST)/bin/ecl" -norc -shell runtime/fetch-lisp-deps.lisp
	python3 runtime/stage-lisp-deps.py "$(DEPS_DIR)/quicklisp" "$(DEPS_DIR)/april-lisp"
	touch "$@"

build: deps-ecl deps-april
	$(MAKE) deps-lisp
	source "$(EMSDK_DIR)/emsdk_env.sh" && ECL_WASM_PREFIX="$(ECL_WASM_PREFIX)" \
		APRIL_SOURCE="$(APRIL_SOURCE)" APRIL_DEPS="$(APRIL_DEPS)" ASDF_LISP="$(or $(ASDF_LISP),$(ASDF_BUNDLE))" ./build.sh

.PHONY: build-fast
build-fast: export APRIL_FAST_BUILD=1
build-fast: build
