(asdf:initialize-source-registry
 '(:source-registry (:directory "/runtime/lparallel/")
   (:directory "/runtime/bordeaux-threads/")
   (:tree "/april/") (:tree "/deps/") :ignore-inherited-configuration))
(asdf:initialize-output-translations
 '(:output-translations (t "/compiled/") :ignore-inherited-configuration))

(defmethod asdf:perform :around ((operation asdf:load-source-op)
                                  (component asdf:cl-source-file))
  (let ((compiled (first (asdf:output-files 'asdf:compile-op component))))
    (if (and compiled (probe-file compiled))
        (load compiled)
        (call-next-method))))

(defvar *compiled-load-order* nil)

(defmethod asdf:perform :after ((operation asdf:load-op)
                                 (component asdf:cl-source-file))
  (let ((file (first (asdf:input-files operation component))))
    (when (and file (uiop:subpathp file #p"/compiled/"))
      (push (namestring file) *compiled-load-order*))))

(cond ((probe-file "/compile-fast-april")
       (asdf:load-system "april")
       (with-open-file (stream "/compiled/load-order.lisp" :direction :output
                              :if-exists :supersede)
         (dolist (file (reverse *compiled-load-order*))
           (write `(load ,file) :stream stream :readably t)
           (terpri stream))))
      ((probe-file "/compile-april")
       (dolist (dependency (asdf:system-depends-on (asdf:find-system "april")))
         (asdf:load-system dependency)))
      (t
       (asdf:operate 'asdf:load-source-op "april")))
