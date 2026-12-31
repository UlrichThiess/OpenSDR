#!/bin/sh
# Optionaler Offline-Neubau der beiden synthetischen DRM30-Testsignale.
# FAAC_PATH zeigt auf den Quellbaum von FAAC 1.28. Kein Encoder im Browser.
set -eu
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
tar xzf "$root/third_party/drm/sdrangel-7564b65.tar.gz" --strip-components=1
cp exports/export.h .
mkdir radio audio
cd radio
printf "%s\n" ../modemdrm/*.cpp ../modemdr/*.cpp | xargs -P4 -n1 c++ -std=c++17 -O2 -I.. -c
c++ -std=c++17 -O2 -I.. "$root/scripts/drm-signal.cpp" ./*.o -o ../signal
cd ../audio
cp -R "$FAAC_PATH/include" "$FAAC_PATH/libfaac" .
cc -O2 -DDRM -DHAVE_INTTYPES_H=1 -DHAVE_STDINT_H=1 -Iinclude -Ilibfaac -c libfaac/*.c libfaac/kiss_fft/*.c
cc -O2 -DDRM -DHAVE_INTTYPES_H=1 -DHAVE_STDINT_H=1 -Iinclude "$root/scripts/drm-audio.c" ./*.o -lm -o ../vowels
cd ..
./vowels > audio.bin
./signal < audio.bin > demo.bin
./signal --xhe < "$root/test/fixtures/drm-b-xhe.au8" > xhe.iq8
cp xhe.iq8 "$root/test/fixtures/drm-b-xhe.iq8"
python3 - <<'PY' > "$root/src/drm/signal.js"
import base64
print('// Synthetisches Testsignal, scripts/drm-signal.cpp')
print('export default "'+base64.b64encode(open('demo.bin','rb').read()).decode()+'";')
PY
