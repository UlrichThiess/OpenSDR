"""Build the HFDL receiver and libacars as a single WASI reactor."""
from pathlib import Path
import subprocess, concurrent.futures, sys

l = Path("liquid")
a = Path("libacars/libacars")
(l / "include/config.h").write_text(
    "#define HAVE_COMPLEX_H 1\n#define SIZEOF_INT 4\n#define LIQUID_SUPPRESS_ERROR_OUTPUT 1\n"
)
(a / "config.h").write_text(
    "#define HAVE_SYS_TIME_H 1\n#define HAVE_UNISTD_H 1\n#define HAVE_STRSEP 1\n#define HAVE_MEMMEM 1\n#define LFIND_NMEMB_SIZE_SIZE_T 1\n"
)
files = [str(l / "src/libliquid.c"), "dumphfdl/src/libfec/viterbi27_port.c"]
for section, names in {
    "agc": "agc_crcf",
    "buffer": "buffercf bufferf",
    "sequence": "bsequence msequence",
    "equalization": "equalizer_cccf",
    "dotprod": "dotprod_cccf dotprod_crcf dotprod_rrrf sumsq",
    "utility": "memory msb_index byte_utilities bshift_array shift_array utility pack_bytes",
    "modem": "modemcf modem.shim modem_apsk_const modem_arb_const modem_utilities",
    "filter": "filter_crcf filter_rrrf firdes firdespm fnyquist rkaiser rrcos rcos group_delay gmsk",
    "vector": "vectorcf_norm.port vectorf_norm.port vectorf_mul.port",
    "math": "math math.bessel math.gamma math.complex math.trig windows modular_arithmetic",
}.items():
    files.extend(str(l / "src" / section / "src" / (name + ".c")) for name in names.split())
files += sorted(str(p) for p in a.rglob("*.c"))
files += ["bridge.c"]
cc = [
    "zig",
    "cc",
    "-target",
    "wasm32-wasi",
    "-O2",
    "-fno-strict-aliasing",
    "-fno-sanitize=all",
    "-DNDEBUG",
    "-D_GNU_SOURCE",
    "-ffunction-sections",
    "-fdata-sections",
    "-w",
]
Path("obj").mkdir(exist_ok=True)


def build(file):
    obj = "obj/" + file.replace("/", "_") + ".o"
    include = (
        ["-Iliquid/include"]
        if file.startswith("liquid")
        else [
            "-Ilibacars",
            "-Ilibacars/libacars/asn1",
            "-Ilibacars/libacars",
            "-Iliquid/include",
            "-Idumphfdl/src",
        ]
    )
    r = subprocess.run(
        cc + include + ["-c", file, "-o", obj], stdout=subprocess.PIPE, stderr=subprocess.STDOUT
    )
    if r.returncode:
        print(file, r.stdout.decode()[:1100], flush=True)
        return
    return obj


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    objects = list(pool.map(build, files))
if None in objects:
    sys.exit(1)
subprocess.run(
    cc
    + [
        "-mexec-model=reactor",
        "-Wl,--strip-all",
        "-Wl,-z,stack-size=1048576",
        "-Wl,--export=init",
        "-Wl,--export=feed",
        "-Wl,--export=decode_acars",
        "-Wl,--export=acars_text",
        "-o",
        "hfdl.wasm",
    ]
    + objects,
    check=True,
)
