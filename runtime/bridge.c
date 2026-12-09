#include <ecl/ecl.h>
#include <emscripten.h>
#include <emscripten/stack.h>

static int run(const char *form) {
    return cl_safe_eval(ecl_read_from_cstring(form), ECL_NIL, ECL_NIL) != ECL_NIL;
}

EMSCRIPTEN_KEEPALIVE int april_boot(void) {
    static char program[] = "april-web";
    static char *argv[] = {program, NULL};
    ecl_set_option(ECL_OPT_C_STACK_SIZE,
                   emscripten_stack_get_base() - emscripten_stack_get_end());
    cl_boot(1, argv);
    return run("(handler-case (progn (load \"/runtime/boot.lisp\") t) "
               "(error (condition) (with-open-file (out \"/error.txt\" :direction :output "
               ":if-exists :supersede :external-format :utf-8) (princ condition out)) nil))");
}

EMSCRIPTEN_KEEPALIVE int april_eval(void) {
    return run("(cl-user::evaluate-apl-file)");
}
