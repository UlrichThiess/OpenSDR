// OpenSDR, GPL-3.0-or-later. EN 300 744, 4.3.3, K=7.
// Acht Bit pro Pfadmetrik. Eingangsgewichte -3..3, positive Werte fuer Null.
#include <wasm_simd128.h>
#include <stdint.h>
#define API __attribute__((visibility("default")))
static int8_t soft[2*32768];
static uint8_t decoded[32768];
static v128_t cost[4], signs[2];
static uint64_t path[128];
static unsigned indexBit;
API int input(void) { return (int)soft; }
API int output(void) { return (int)decoded; }
API void reset(void) {
    indexBit = 0;
    for (int i=0;i<4;i++) cost[i]=wasm_i8x16_splat(0);
    for (int j=0;j<32;j++) {
        unsigned bits = j<<1;
        ((uint8_t*)signs)[j] = __builtin_parity(bits & 79)*2 + __builtin_parity(bits & 109);
    }
}
API int decode(unsigned count) {
    if (count>32768) return 0;
    unsigned written=0;
    for (unsigned i=0;i<count;i++) {
        int x=soft[2*i], y=soft[2*i+1];
        v128_t weights=wasm_i8x16_make(x+y,x-y,y-x,-x-y,0,0,0,0,0,0,0,0,0,0,0,0);
        v128_t next[4];
        uint64_t decisions=0;
        #pragma clang loop unroll(full)
        for (int g=0;g<2;g++) {
            v128_t w=wasm_i8x16_swizzle(weights,signs[g]);
            v128_t a=cost[g], b=cost[g+2];
            v128_t a0=wasm_i8x16_add(a,w), a1=wasm_i8x16_sub(a,w);
            v128_t b0=wasm_i8x16_sub(b,w), b1=wasm_i8x16_add(b,w);
            v128_t d0=wasm_i8x16_lt(a0,b0), d1=wasm_i8x16_lt(a1,b1);
            // Zwei Vorgaengergruppen, Entscheidungen nach Zielzustand sortiert.
            #define EVENODD(L,H) wasm_i8x16_shuffle(L,H,0,16,1,17,2,18,3,19,4,20,5,21,6,22,7,23)
            #define UPPER(L,H) wasm_i8x16_shuffle(L,H,8,24,9,25,10,26,11,27,12,28,13,29,14,30,15,31)
            decisions |= (uint64_t)wasm_i8x16_bitmask(EVENODD(d0,d1)) << (32*g);
            decisions |= (uint64_t)wasm_i8x16_bitmask(UPPER(d0,d1)) << (32*g+16);
            v128_t low=wasm_i8x16_max(a0,b0), high=wasm_i8x16_max(a1,b1);
            next[g*2]=EVENODD(low,high); next[g*2+1]=UPPER(low,high);
        }
        path[indexBit++ & 127] = decisions;
        v128_t base=wasm_i8x16_splat((indexBit & 7) ? 0 : wasm_i8x16_extract_lane(next[0],0));
        for (int j=0;j<4;j++) cost[j]=wasm_i8x16_sub(next[j],base);
        if (!(indexBit & 63) && indexBit>=128) {
            unsigned state=0;
            for (int j=127;j>=0;j--) {
                if (j<64) decoded[written+j]=state & 1;
                state=(state>>1)|(((path[(indexBit+j)&127]>>state)&1)<<5);
            }
            written+=64;
            indexBit=128+(indexBit & 127);
        }
    }
    return written;
}
