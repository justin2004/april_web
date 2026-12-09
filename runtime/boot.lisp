(setf (logical-pathname-translations "SYS")
      (list (list "**;*.*.*" "/runtime/**/*.*")))
(load (if (probe-file "/runtime/asdf.fasc")
          "/runtime/asdf.fasc"
          "/runtime/asdf.lisp"))
(when (probe-file "/compiled/unicode-categories.lisp")
  (load "/compiled/unicode-categories.lisp")
  (pushnew :april-web-unicode-table *features*))
(when (probe-file "/compiled/load-order.lisp")
  (load "/runtime/lparallel/serial.lisp")
  (load "/runtime/bordeaux-threads/serial.lisp")
  (load "/compiled/load-order.lisp"))

(unless (probe-file "/compiled/load-order.lisp")
  (load "/runtime/load-systems.lisp"))

(unless (probe-file "/compile-april")
  (setf (symbol-value (find-symbol "*WORKERS-COUNT*" "VARRAY")) 1))


(unless (probe-file "/compile-april")
  (load "/runtime/evaluate.lisp"))
