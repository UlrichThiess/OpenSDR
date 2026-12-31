// OpenSDR, MIT. Je Zeitschlitz ein unabhaengiger Sprachzustand.
#include "mbelib.h"
#include <string.h>

static mbe_parms states[2][3];
static unsigned char bits[72];
static float audio[160];

unsigned char *input(void) { return bits; }
float *output(void) { return audio; }
void reset(unsigned slot) {
    mbe_parms *s = states[slot & 1];
    memset(s, 0, sizeof(states[0]));
    mbe_initMbeParms(s, s + 1, s + 2);
}

int decode(unsigned slot) {
    char frame[4][24] = {{0}}, data[49], status[64];
    int e = 0, errors = 0;
    mbe_parms *s = states[slot & 1];
    // 72 Bits, vier Spalten zu je 18 Bits. Codewortlaengen 24, 23, 11 und 14.
    for (int i = 0; i < 72; ++i) {
        int n = (i & 3) * 18 + i / 4;
        int word = (n >= 24) + (n >= 47) + (n >= 58);
        const int end[] = {23, 46, 57, 71};
        frame[word][end[word] - n] = bits[i] & 1;
    }
    mbe_processAmbe3600x2450Framef(audio, &e, &errors, status, frame, data, s, s+1, s+2, 3);
    return errors;
}
