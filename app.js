import {EditorView, keymap} from "https://esm.sh/@codemirror/view";
import {StreamLanguage, syntaxHighlighting} from "https://esm.sh/@codemirror/language";
import {apl} from "https://esm.sh/@codemirror/legacy-modes/mode/apl";
import {classHighlighter, highlightTree} from "https://esm.sh/@lezer/highlight";

const aplLanguage = StreamLanguage.define(apl);
const source = document.querySelector("#source");
const run = document.querySelector("#run");
const stop = document.querySelector("#stop");
const reset = document.querySelector("#reset");
const share = document.querySelector("#share");
const shareStatus = document.querySelector("#share-status");
const shareUrl = document.querySelector("#share-url");
const status = document.querySelector("#status");
const transcript = document.querySelector("#transcript");
let editor;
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
  if (className === "input") {
    let offset = 0;
    highlightTree(aplLanguage.parser.parse(text), classHighlighter, (from, to, classes) => {
      const token = document.createElement("span");
      token.className = classes;
      token.textContent = text.slice(from, to);
      pre.append(text.slice(offset, from), token);
      offset = to;
    });
    pre.append(text.slice(offset));
  } else {
    pre.textContent = text;
  }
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
  const code = editor.state.doc.toString();
  if (run.disabled || !code.trim()) return;
  entry = document.createElement("div");
  entry.className = "entry";
  transcript.append(entry);
  append(entry, code, "input");
  state("Running…", true, true);
  worker.postMessage(code);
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
  const bytes = new TextEncoder().encode(editor.state.doc.toString());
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

// The language bar reads and edits textarea values and selections directly.
function syncLanguageBar() {
  const { doc, selection } = editor.state;
  source.value = doc.toString();
  source.setSelectionRange(selection.main.from, selection.main.to);
  source.dispatchEvent(new FocusEvent("focus"));
}

function applyLanguageBarEdit() {
  const before = editor.state.doc.toString();
  const after = source.value;
  if (before === after) return;

  let from = 0;
  while (from < before.length && from < after.length && before[from] === after[from]) from++;
  let to = before.length;
  let end = after.length;
  while (to > from && end > from && before[to - 1] === after[end - 1]) {
    to--;
    end--;
  }

  editor.dispatch({
    changes: { from, to, insert: after.slice(from, end) },
    selection: { anchor: source.selectionStart, head: source.selectionEnd },
    userEvent: "input.type",
  });
}

function forwardLanguageBarKey(event) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  syncLanguageBar();
  const key = new KeyboardEvent("keydown", {
    key: event.key,
    shiftKey: event.shiftKey,
    cancelable: true,
  });
  // The language bar uses the legacy key code to exit backquote mode.
  Object.defineProperty(key, "which", { value: event.which });
  if (source.dispatchEvent(key)) return false;
  applyLanguageBarEdit();
  return true;
}

run.addEventListener("click", evaluate);
editor = new EditorView({
  doc: source.value,
  parent: source.parentNode,
  extensions: [
    aplLanguage,
    syntaxHighlighting(classHighlighter),
    EditorView.contentAttributes.of({ "aria-label": "APL editor", spellcheck: "false", autocapitalize: "off" }),
    EditorView.domEventHandlers({ keydown: forwardLanguageBarKey }),
    keymap.of([
      { key: "Ctrl-Enter", run: () => { evaluate(); return true; } },
      { key: "Meta-Enter", run: () => { evaluate(); return true; } },
    ]),
  ],
});
source.before(editor.dom);
source.hidden = true;
editor.focus();

const languageBarScript = document.createElement("script");
languageBarScript.src = "https://abrudz.github.io/lb/lb.js";
languageBarScript.addEventListener("load", () => {
  const bar = document.querySelector(".ngn_lb");
  if (!bar) return;
  bar.addEventListener("mousedown", (event) => {
    if (event.target.nodeName !== "B") return;
    syncLanguageBar();
  }, true);
  bar.addEventListener("mousedown", (event) => {
    if (event.target.nodeName !== "B") return;
    applyLanguageBarEdit();
    editor.focus();
  });
});
document.body.append(languageBarScript);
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
