const source = document.querySelector("#source");
const run = document.querySelector("#run");
const stop = document.querySelector("#stop");
const reset = document.querySelector("#reset");
const share = document.querySelector("#share");
const shareStatus = document.querySelector("#share-status");
const shareUrl = document.querySelector("#share-url");
const status = document.querySelector("#status");
const transcript = document.querySelector("#transcript");
let worker;
let entry;
let startupLogged = false;
function state(message, ready, busy = false) {
  status.textContent = message;
  run.disabled = !ready || busy;
  stop.disabled = !busy;
  reset.disabled = busy || (!ready && Boolean(worker));
}

function append(parent, text, className) {
  if (!text) return;
  const pre = document.createElement("pre");
  pre.textContent = text;
  pre.className = className;
  parent.append(pre);
  transcript.scrollTop = transcript.scrollHeight;
}

function start(message = "Loading April…") {
  worker?.terminate();
  const startupStart = performance.now();
  const instance = new Worker("worker.js");
  worker = instance;
  state(message, false);
  function failed(error) {
    instance.terminate();
    worker = null;
    if (entry) append(entry, error, "error");
    entry = null;
    state(error, false);
  }
  instance.onmessage = ({ data }) => {
    if (worker !== instance) return;
    if (data.type === "ready") {
      performance.measure("April worker startup", { start: startupStart, end: performance.now() });
      state("Ready", true);
      if (!startupLogged) {
        startupLogged = true;
        console.info(`April ready ${(performance.now() / 1000).toFixed(3)} s after page load`);
      }
    }
    if (data.type === "failed") failed(data.error);
    if (data.type === "result" && entry) {
      append(entry, data.output, "output");
      append(entry, data.error, "error");
      entry = null;
      state("Ready", true);
    }
  };
  instance.onerror = (event) => {
    if (worker === instance) failed(event.message || "April worker failed.");
  };
}

function evaluate() {
  if (run.disabled || !source.value.trim()) return;
  entry = document.createElement("div");
  entry.className = "entry";
  transcript.append(entry);
  append(entry, source.value, "input");
  state("Running…", true, true);
  worker.postMessage(source.value);
}

const sharedCode = new URL(location.href).searchParams.get("c");
if (sharedCode !== null) {
  try {
    const bytes = Uint8Array.from(atob(sharedCode), (byte) => byte.charCodeAt(0));
    source.value = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    shareStatus.textContent = "Could not load shared code.";
  }
}

share.addEventListener("click", async () => {
  const bytes = new TextEncoder().encode(source.value);
  const encoded = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
  const url = new URL(location.href);
  url.searchParams.set("c", encoded);
  shareUrl.value = url.href;
  shareUrl.hidden = false;
  shareStatus.textContent = "Share link ready.";
  try {
    history.replaceState(history.state, "", url);
  } catch {
    // The link remains available if this browser context restricts history updates.
  }
  try {
    await navigator.clipboard.writeText(url.href);
    shareStatus.textContent = "Share link copied.";
  } catch {
    shareUrl.focus();
    shareUrl.select();
    shareStatus.textContent = "Copy the selected share link.";
  }
});

run.addEventListener("click", evaluate);
source.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    evaluate();
  }
});
stop.addEventListener("click", () => {
  append(entry, "Stopped. Workspace cleared.", "error");
  entry = null;
  start("Restarting April…");
});
reset.addEventListener("click", () => {
  transcript.replaceChildren();
  start();
});
start();
