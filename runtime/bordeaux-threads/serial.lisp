(defpackage #:bordeaux-threads
  (:nicknames #:bt)
  (:use #:cl)
  (:export #:lock #:make-lock #:with-lock-held
           #:make-recursive-lock #:with-recursive-lock-held))
(in-package #:bordeaux-threads)

;; Lock objects preserve identity and type in the single-threaded worker.
(defstruct (lock (:constructor make-lock (&optional name)))
  name)

(defun make-recursive-lock (&optional name)
  (make-lock name))

(defmacro with-lock-held ((lock) &body body)
  `(progn ,lock (locally ,@body)))

(defmacro with-recursive-lock-held ((lock) &body body)
  `(with-lock-held (,lock) ,@body))
