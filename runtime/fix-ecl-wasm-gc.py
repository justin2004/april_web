"""Clear the Wasm linear-memory stack without recursive native calls."""
from pathlib import Path
import sys

path = Path(sys.argv[1]) / "src/bdwgc/misc.c"
source = path.read_text()
marker = "# include <emscripten/stack.h>"
if marker not in source:
    signature = "      volatile word dummy[CLEAR_SIZE];"
    tail = "      return(arg);\n    }\n# endif /* !ASM_CLEAR_CODE */"
    if source.count(signature) != 1 or source.count(tail) != 1:
        raise SystemExit("Unable to locate Boehm GC stack clearing code")
    source = """#ifdef __EMSCRIPTEN__
# include <emscripten/stack.h>
#endif

""" + source.replace(signature, """#     if defined(__EMSCRIPTEN__)
      /* Wasm calls also use the engine's call stack. Reserve the range
       * in linear memory in one frame so clearing cannot exhaust it. */
      word sp = emscripten_stack_get_current();
      word end = emscripten_stack_get_end();
      word bottom = (word)limit;
      if (bottom < end)
        bottom = end;
      /* Round up so alloca's alignment cannot cross the stack end. */
      bottom = (bottom + 15) & ~(word)15;
      if (sp > bottom) {
        size_t size = sp - bottom;
        void *area = __builtin_alloca(size);
        BZERO(area, size);
        GC_noop1(COVERT_DATAFLOW(area));
      }
#     else
""" + signature).replace(tail, "#     endif\n" + tail)
    path.write_text(source)
