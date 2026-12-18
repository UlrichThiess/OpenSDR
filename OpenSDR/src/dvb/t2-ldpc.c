// OpenSDR, GPL-3.0-or-later. Normalisiertes Min-Sum mit Faktor 0,8.
// Je acht Pruefknoten pro Zeile. Die groesste Schicht hat Grad 22.
#include <stdint.h>
#include <wasm_simd128.h>
#define API __attribute__((visibility("default")))
static int16_t values[73728];
static uint32_t edges[94208];
static v128_t messages[36000];
static float soft[64800];
API float *softInput(void){return soft;}
API int16_t *input(void){return values;}
API uint32_t *matrix(void){return edges;}
API v128_t *memoryBase(void){return messages;}
static inline __attribute__((always_inline)) void update(const uint32_t *row, v128_t *msg, unsigned n, int wrap){
    v128_t v[22],sgn=wasm_i16x8_splat(0), m=wasm_i16x8_splat(32767),s=m;
    for(unsigned j=0;j<n;j++){
        int16_t *p=values+row[2*j];
        // Zyklische Verschiebung ueber das Ende der 360er-Gruppe.
        if(wrap && row[2*j+1]){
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
    for(unsigned j=0;j<n;j++){
        v128_t a=wasm_v128_bitselect(s,lo,wasm_i16x8_eq(wasm_i16x8_abs(v[j]),m));
        v128_t sign=wasm_i16x8_shr(wasm_v128_xor(sgn,v[j]),15);
        msg[j]=wasm_i16x8_sub(wasm_v128_xor(a,sign),sign);
        int16_t *p=values+row[2*j];
        wasm_v128_store(p,wasm_i16x8_add_sat(v[j],msg[j]));
        if(wrap && row[2*j+1]){
            int16_t *q=values+row[2*j+1];
            for(int i=0;i<p+8-q;i++)q[i-360]=q[i];
        }
    }
}
API void step(unsigned end){
    v128_t *msg=messages;
    for(unsigned i=0;i<end;){
        // Das oberste Bit markiert einen Umlauf in der 360er-Gruppe.
        // Die uebrigen Zeilen brauchen keine Abfrage pro Kante.
        unsigned tag=edges[i++], n=tag & 0x7fffffff;
        const uint32_t *row=edges+i;
        // Feste Knotengrade der normalen 2/3- und 3/5-Codes.
        if(tag==10)update(row,msg,10,0);
        else if(tag==11)update(row,msg,11,0);
        else update(row,msg,n,1);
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

// Dieselben Float32-Werte fuer den ersten BCH-Test und den LDPC-Start.
// Nur die Vorzeichen der Nutzbits auswerten, bevor die Werte gerundet werden.
API uint8_t *initial(unsigned count){
    for(unsigned i=0;i<count;i++){
        const float *p=soft+8*i;
        const v128_t zero=wasm_f32x4_splat(0);
        v128_t a=wasm_f32x4_lt(wasm_v128_load(p),zero);
        v128_t b=wasm_f32x4_lt(wasm_v128_load(p+4),zero);
        v128_t v=wasm_i16x8_narrow_i32x4(a,b);
        v=wasm_i16x8_shuffle(v,v,7,6,5,4,3,2,1,0);
        bytes[i]=wasm_i16x8_bitmask(v);
    }
    return bytes;
}
static inline v128_t scaled(const float *p){
    v128_t x=wasm_f32x4_mul(wasm_v128_load(p),wasm_f32x4_splat(64));
    return wasm_i32x4_trunc_sat_f32x4(x);
}
// Nutzbits in zusammenhaengenden 360er-Gruppen, danach die Paritaetsbits
// spaltenweise verteilen. Bei L1 bleibt die gesonderte Rundung in JS.
API void prepare(unsigned k,unsigned n){
    for(unsigned i=0,base=8;i<k;i+=360,base+=368){
        for(unsigned j=0;j<360;j+=8){
            const float *p=soft+i+j;
            v128_t v=wasm_i16x8_narrow_i32x4(scaled(p),scaled(p+4));
            v=wasm_i16x8_max(v,wasm_i16x8_splat(-12000));
            wasm_v128_store(values+base+j,wasm_i16x8_min(v,wasm_i16x8_splat(12000)));
        }
    }
    const unsigned q=(n-k)/360, base=8+k/360*368;
    for(unsigned j=0,i=k;j<360;j++){
        for(unsigned r=0;r<q;r++,i++){
            float v=soft[i]*64;
            values[base+368*r+j]=(int16_t)(v>12000 ? 12000 : v< -12000 ? -12000 : v==v ? v : 0);
        }
    }
}
