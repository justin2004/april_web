const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const [bundle, destination] = process.argv.slice(2);
const worker = vm.createContext({
  console, performance, TextDecoder, TextEncoder, setTimeout, clearTimeout,
  location: new URL("http://localhost/worker.js"),
  async fetch(url) {
    const name = path.basename(new URL(url, "http://localhost/").pathname);
    return new Response(fs.readFileSync(path.join(bundle, name)), {
      headers: { "Content-Type": name.endsWith(".wasm")
        ? "application/wasm" : "application/octet-stream" },
    });
  },
});
vm.runInContext("self = globalThis; WorkerGlobalScope = Object; importScripts = () => {};", worker);
vm.runInContext(fs.readFileSync(path.join(bundle, "runtime.js"), "utf8"), worker);

function exportFiles(filesystem, source, target) {
  fs.mkdirSync(target, { recursive: true });
  for (const name of filesystem.readdir(source)) {
    if (name === "." || name === "..") continue;
    const from = source + "/" + name;
    const to = path.join(target, name);
    if (filesystem.isDir(filesystem.stat(from).mode)) {
      exportFiles(filesystem, from, to);
    } else {
      fs.writeFileSync(to, filesystem.readFile(from));
    }
  }
}

worker.createApril().then((runtime) => {
  runtime.FS.writeFile("/compile-april", "");
  if (process.env.APRIL_FAST_BUILD === "1") {
    require("./unicode-categories.cjs")(runtime.FS);
    runtime.FS.writeFile("/compile-fast-april", "");
  }
  if (!runtime._april_boot()) {
    throw new Error(runtime.FS.readFile("/error.txt", { encoding: "utf8" }));
  }
  exportFiles(runtime.FS, "/compiled", destination);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
