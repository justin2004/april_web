(defun evaluate-apl-file ()
  (let ((source (uiop:read-file-string "/source.apl" :external-format :utf-8)))
    (with-open-file (output "/output.txt" :direction :output
                           :if-exists :supersede :external-format :utf-8)
      (handler-case
          (let ((*standard-output* output)
                (*standard-input* (make-string-input-stream ""))
                (*package* (find-package "APRIL")))
            (april:april-f source)
            t)
        (error (condition)
          (with-open-file (errors "/error.txt" :direction :output
                                  :if-exists :supersede :external-format :utf-8)
            (princ condition errors))
          nil)))))
