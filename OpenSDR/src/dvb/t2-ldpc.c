// OpenSDR, GPL-3.0-or-later. Normalisiertes Min-Sum mit Faktor 0,8.
// Je acht Pruefknoten pro Zeile. Die groesste Schicht hat Grad 22.
#include <stdint.h>
#include <wasm_simd128.h>
#define API __attribute__((visibility("default")))
static int16_t values[73728];
static uint32_t edges[94208];
static v128_t messages[36000];
API int16_t *input(void){return values;}
API uint32_t *matrix(void){return edges;}
API v128_t *memoryBase(void){return messages;}
static inline __attribute__((always_inline)) void update(const uint32_t *row, v128_t *msg, unsigned n){
    v128_t v[22],sgn=wasm_i16x8_splat(0), m=wasm_i16x8_splat(32767),s=m;
    #pragma clang loop unroll_count(10)
    for(unsigned j=0;j<n;j++){
        int16_t *p=values+row[2*j];
        // Zyklische Verschiebung ueber das Ende der 360er-Gruppe.
        if(row[2*j+1]){
            int16_t *q=values+row[2*j+1];
            wasm_v128_store(q,wasm_v128_load(q-360));
        }
        v[j]=wasm_i16x8_sub_sat(wasm_v128_load(p),msg[j]);
        sgn=wasm_v128_xor(sgn,v[j]);
        v128_t a=wasm_i16x8_abs(v[j]);
        s=wasm_u16x8_min(s,wasm_u16x8_max(a,m));
        m=wasm_u16x8_min(a,m);
    }
    s=wasm_i16x8_q15mulr_sat(s,wasm_i16x8_splat(26214));
    v128_t lo=wasm_i16x8_q15mulr_sat(m,wasm_i16x8_splat(26214));
    #pragma clang loop unroll_count(10)
    for(unsigned j=0;j<n;j++){
        v128_t a=wasm_v128_bitselect(s,lo,wasm_i16x8_eq(wasm_i16x8_abs(v[j]),m));
        v128_t sign=wasm_i16x8_shr(wasm_v128_xor(sgn,v[j]),15);
        msg[j]=wasm_i16x8_sub(wasm_v128_xor(a,sign),sign);
        int16_t *p=values+row[2*j];
        wasm_v128_store(p,wasm_i16x8_add_sat(v[j],msg[j]));
        if(row[2*j+1]){
            int16_t *q=values+row[2*j+1];
            for(int i=0;i<p+8-q;i++)q[i-360]=q[i];
        }
    }
}
API void step(unsigned end){
    v128_t *msg=messages;
    for(unsigned i=0;i<end;){
        unsigned n=edges[i++];
        const uint32_t *row=edges+i;
        // Feste Knotengrade der normalen 2/3- und 3/5-Codes.
        if(n==10)update(row,msg,10);
        else if(n==11)update(row,msg,11);
        else update(row,msg,n);
        i+=2*n;msg+=n;
    }
}

// Vorzeichen direkt aus acht SIMD-Spuren in ein Byte packen.
static uint8_t bytes[64800/8];
API uint8_t *hard(unsigned count){
    for(unsigned i=0,p=8;i<count;){
        for(unsigned j=0;j<45;j++,p+=8){
            v128_t v=wasm_v128_load(values+p);
            v=wasm_i16x8_shuffle(v,v,7,6,5,4,3,2,1,0);
            bytes[i++]=wasm_i16x8_bitmask(v);
        }
        p+=8;
    }
    return bytes;
}
