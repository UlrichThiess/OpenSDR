#!/bin/sh
set -eu
# Aufruf im Projektverzeichnis mit WASI_SDK_PATH (wasi-sdk 35).
root=$PWD
M=$(mktemp -d)
export M
trap 'rm -rf "$M"' EXIT
ln -s "$WASI_SDK_PATH" "$M/sdk"
mkdir -p "$M/work/wasi"
tar xzf third_party/drm/libxaac-2fbadd5.tar.gz -C "$M"
export X="$M/xaac"
cp -R "$root/third_party/drm/xaac" "$X"
cd "$M/work"
tar xzf "$root/third_party/drm/sdrangel-7564b65.tar.gz" --strip-components=1
tar xzf "$root/third_party/drm/faad2-a335040.tar.gz" --strip-components=1
cp exports/export.h .
python3 - <<'PY'
from pathlib import Path
import re
for p in Path("modemdrm").glob("*.cpp"):
    s=p.read_text()
    s=re.sub(r'^.*(std::(mutex|lock_guard)|#include <mutex>).*$', '', s,flags=re.M)
    s=re.sub(r'throw std::\w+\(.*?\);','__builtin_trap();',s)
    s=s.replace('thread_local','static')
    p.write_text(s)
PY
cd "$M/work/wasi"
printf "%s\n" ../modemdrm/*.cpp ../modemdr/*.cpp ../libfaad/*.c | xargs -n1 -P4 sh -c '
case "$1" in
*.cpp) "$M/sdk/bin/clang++" -std=c++17 -O3 -DNDEBUG -DMODEMDRM_HAS_FAAD2=1 -fno-exceptions -I.. -I../include -c "$1" ;;
*.c) "$M/sdk/bin/clang" -O3 -DHAVE_INTTYPES_H=1 -DHAVE_MEMCPY=1 -DHAVE_STRING_H=1 -DHAVE_STRINGS_H=1 -DHAVE_SYS_STAT_H=1 -DHAVE_SYS_TYPES_H=1 -DHAVE_LRINTF=1 -DDRM_SUPPORT -DAPPLY_DRC -DPACKAGE_VERSION=\"2.11.4\" -DNDEBUG -I../include -I../libfaad -c "$1" ;;
esac' build
cd "$root"
"$M/sdk/bin/clang++" -std=c++17 -I"$M/work" -O3 -fno-exceptions -mexec-model=reactor -Wl,--strip-all,-z,stack-size=2097152,--max-memory=134217728,--export=reset,--export=selectProgram,--export=process,--export=input,--export=output,--export=needed,--export=description,--export=info,--export=picture third_party/drm/bridge.cpp "$M"/work/wasi/*.o -o "$M/rx.wasm"
mkdir -p "$M/xobj"
cd "$M/libxaac"

(cat "$X/decoder_sources.txt"; echo; printf "%s\n" decoder/drc_src/*.c common/*.c decoder/x86/ixheaacd_function_selector_x86.c decoder/generic/ixheaacd_qmf_dec_generic.c "$X/xaac_glue.c") | xargs -P4 -n1 sh -c '
"$M/sdk/bin/clang" -I"$X/wasi-include" -fwrapv -Oz -Idecoder -Idecoder/drc_src -Icommon -w -c "$1" -o "$M/xobj/${1##*/}.o"
' build
"$M/sdk/bin/clang" -mexec-model=reactor -Wl,--strip-all,-z,stack-size=1048576,--max-memory=67108864,--export=malloc,--export=free,--export=xaac_open,--export=xaac_close,--export=xaac_rate,--export=xaac_decode,--export=xaac_channels "$M"/xobj/*.o -o "$M/x.wasm"
cd "$root"
python3 - <<'PY'
import os,base64
from pathlib import Path
m=Path(os.environ['M'])
with open('src/drm/wasm.js','w') as f:
    f.write('// scripts/drm-wasm.sh, siehe third_party/drm und THIRD_PARTY_NOTICES.md\n')
    for name,file in [('radio','rx.wasm'),('xhe','x.wasm')]:
        f.write('export const '+name+' = "'+base64.b64encode((m/file).read_bytes()).decode()+'";\n')
PY
