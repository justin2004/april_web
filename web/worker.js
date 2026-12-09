async function initialize() {
  performance.mark("April runtime load start");
  importScripts("runtime.js");
  const runtime = await createApril();
  performance.measure("April runtime load", "April runtime load start");
  const { FS } = runtime;
  const read = (path) => FS.analyzePath(path).exists ? FS.readFile(path, { encoding: "utf8" }) : "";
  performance.mark("April Lisp boot start");
  if (!runtime._april_boot()) throw new Error(read("/error.txt") || "April failed to load.");
  performance.measure("April Lisp boot", "April Lisp boot start");
  self.onmessage = ({ data: source }) => {
    try {
      for (const path of ["/output.txt", "/error.txt"]) {
        if (FS.analyzePath(path).exists) FS.unlink(path);
      }
      FS.writeFile("/source.apl", source);
      const success = runtime._april_eval();
      const output = read("/output.txt");
      const limit = 256 * 1024;
      self.postMessage({
        type: "result",
        output: output.length > limit ? output.slice(0, limit) + "\n… output truncated" : output,
        error: success ? "" : read("/error.txt") || "April evaluation failed.",
      });
    } catch (error) {
      self.postMessage({ type: "failed", error: String(error) + " Workspace cleared." });
    }
  };
  self.postMessage({ type: "ready" });
}
initialize().catch((error) => {
  console.error("April startup failed", error);
  self.postMessage({ type: "failed", error: String(error) });
});
