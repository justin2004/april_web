const categories = new Set(["LU", "LL", "LT", "LM", "LO", "ND", "NL", "NO"]);

module.exports = function prepareUnicodeCategories(fs) {
  for (const directory of fs.readdir("/deps")) {
    if (!directory.startsWith("cl-unicode-")) continue;
    const pathname = "/deps/" + directory + "/methods.lisp";
    if (!fs.analyzePath(pathname).exists) continue;
    const source = fs.readFile(pathname, { encoding: "utf8" });
    const method = source.split("\n").find(line =>
      /^\(DEFMETHOD GENERAL-CATEGORY \(\(CODE-POINT INTEGER\)\)/i.test(line));
    if (!method) continue;

    // The generated search tree stores each code point range exactly once.
    const ranges = Array.from(
      method.matchAll(/\(\((\d+) \. (\d+)\) \. CL-UNICODE-NAMES::([A-Z]+)\)/g),
      ([, first, last, category]) => [Number(first), Number(last), category],
    ).sort((left, right) => left[0] - right[0]);
    if (ranges.length < 1000 || ranges.some(([first, last], index) =>
      first > last || (index > 0 && first <= ranges[index - 1][1]))) {
      throw new Error("Invalid CL-Unicode general-category ranges in " + pathname);
    }

    const used = ranges.filter(([, , category]) => categories.has(category));
    const bounds = used.flatMap(([first, last]) => [first, last]).join(" ");
    fs.mkdir("/compiled");
    fs.writeFile("/compiled/unicode-categories.lisp", `
(in-package #:cl-user)
(defparameter *april-web-alphanumeric-ranges* #(${bounds}))
(defun april-web-alphanumeric-p (character)
  (let* ((code (char-code character))
         (bounds *april-web-alphanumeric-ranges*)
         (low 0)
         (high (1- (ash (length bounds) -1))))
    (loop while (<= low high)
          for middle = (ash (+ low high) -1)
          for index = (* 2 middle)
          do (cond ((< code (aref bounds index)) (setf high (1- middle)))
                   ((> code (aref bounds (1+ index))) (setf low (1+ middle)))
                   (t (return t))))))
`);
    return;
  }
  throw new Error("Unable to locate CL-Unicode's generated general-category method");
};
