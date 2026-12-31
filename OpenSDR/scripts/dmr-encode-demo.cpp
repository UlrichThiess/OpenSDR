// Liest 8 kHz, Mono, 16 Bit signed little-endian. Nur zum Erstellen des Testsignals.
#include "ambe2.h"
#include <cstdio>

int main() {
    auto encoder = ambe2_encoder_new();
    if (!encoder) return 1;
    int16_t samples[160];
    uint8_t bits[49], frame[9];
    while (fread(samples, sizeof(samples[0]), 160, stdin) == 160) {
        ambe2_encode(encoder, samples, bits);
        ambe2_pack(bits, frame);
        if (fwrite(frame, 1, 9, stdout) != 9) break;
    }
    ambe2_encoder_free(encoder);
    return ferror(stdin) || ferror(stdout);
}
