"""Supply the range predicates missing from ECL's portable bignum branch."""
from pathlib import Path
import sys

header = Path(sys.argv[1]) / "src/h/number.h"
source = header.read_text()
marker = "#else  /* ECL_!GMPLIB */"
if marker not in source:
    raise SystemExit("Unable to locate ECL portable bignum definitions")

native, portable = source.split(marker, 1)
if "#define _ecl_big_fits_ui(" not in portable:
    portable = """
#define _ecl_big_fits_ui(x) (ecl_bignum(x) >= 0 && (uintmax_t)ecl_bignum(x) <= ULONG_MAX)
#define _ecl_big_fits_si(x) (ecl_bignum(x) >= LONG_MIN && ecl_bignum(x) <= LONG_MAX)
""" + portable
    header.write_text(native + marker + portable)
