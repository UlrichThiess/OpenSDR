// OpenSDR, GPL-3.0-or-later. Exakte FFT mit 7 x 256 oder 7 x 1024 Werten.
// Die letzte Stufe berechnet vier benachbarte Traeger gemeinsam.
#include <stdint.h>
#include <wasm_simd128.h>
#define API __attribute__((visibility("default")))
#define N 7168
static float in[2*N], out[2*N], re[N], im[N], factors[2*N];
static float wr[N], wi[N], sr[6][N], si[6][N];
static uint16_t rev[N];
static unsigned size;

API float *input(void) { return in; }
API float *output(void) { return out; }
API float *roots(void) { return factors; }

API void init(unsigned n) {
    if (n != 1792 && n != N) return;
    size=n;
    unsigned m=n/7;
    for (unsigned i=0; i<m; i++) {
        unsigned r=0;
        for (unsigned bit=1; bit<m; bit*=2) r=2*r+!!(i&bit);
        for (unsigned j=0; j<7; j++) rev[7*i+j]=m*j+r;
    }
    for (unsigned h=1; h<m; h*=2) {
        for (unsigned j=0; j<h; j++) {
            unsigned k=j*(n/(2*h));
            wr[h+j]=factors[k];
            wi[h+j]=factors[n+k];
        }
    }
    for (unsigned k=0; k<n; k++) {
        for (unsigned l=1; l<7; l++) {
            unsigned p=(k*l)%n;
            sr[l-1][k]=factors[p];
            si[l-1][k]=factors[n+p];
        }
    }
}
typedef float f4 __attribute__((vector_size(16)));
#define LOAD(A,I) ((f4)wasm_v128_load(&(A)[I]))
#define STORE(A,I,V) wasm_v128_store(&(A)[I],(v128_t)(V))
API void transform(double c, double s) {
    unsigned n=size, m=n/7;
    double a=1,b=0;
    for (unsigned i=0; i<n; i++) {
        unsigned j=rev[i];
        float x=in[i], y=in[n+i];
        re[j]=a*x-b*y; im[j]=b*x+a*y;
        double t=a*c-b*s; b=b*c+a*s; a=t;
    }
    for (unsigned h=1; h<m; h*=2) {
        for (unsigned k=0; k<n; k+=2*h) {
            if (h<4) {
                for (unsigned j=k; j<k+h; j++) {
                    unsigned p=h+j-k;
                    float x=re[j+h]*wr[p]-im[j+h]*wi[p], y=im[j+h]*wr[p]+re[j+h]*wi[p];
                    re[j+h]=re[j]-x; im[j+h]=im[j]-y;
                    re[j]+=x; im[j]+=y;
                }
            } else {
                for (unsigned j=k; j<k+h; j+=4) {
                    unsigned p=h+j-k;
                    f4 u=LOAD(re,j+h), v=LOAD(im,j+h), r=LOAD(wr,p), t=LOAD(wi,p);
                    f4 x=u*r-v*t, y=v*r+u*t, l=LOAD(re,j), q=LOAD(im,j);
                    STORE(re,j+h,l-x); STORE(im,j+h,q-y);
                    STORE(re,j,l+x); STORE(im,j,q+y);
                }
            }
        }
    }
    for (unsigned k=0; k<n; k+=4) {
        unsigned i=k&(m-1), pos=k<n/2 ? k+n/2 : k-n/2;
        f4 x=LOAD(re,i), y=LOAD(im,i);
        #pragma clang loop unroll(full)
        for (unsigned j=0; j<6; j++) {
            i+=m;
            f4 u=LOAD(re,i), v=LOAD(im,i), r=LOAD(sr[j],k), t=LOAD(si[j],k);
            x+=u*r-v*t; y+=u*t+v*r;
        }
        STORE(out,pos,x); STORE(out,n+pos,y);
    }
}

// DVB-T2 16K/32K: pro 7168er-Teilfolge nur einen Satz Drehfaktoren
// auswerten. Weitere Quadranten unterscheiden sich um Vielfache von 90 Grad.
static float wide[8*N], phase[3][2*N];
API float *wideOutput(void) { return wide; }
API float *twiddles(unsigned j) { return phase[j-1]; }

static inline void add(float *p, unsigned k, f4 x) {
    STORE(p,k,LOAD(p,k)+x);
}

API void combine(unsigned step, unsigned j, float c, float s) {
    float *x=wide, *y=wide+step*N;
    for (unsigned k=0; k<N; k+=4) {
        unsigned p=k<N/2 ? k+N/2 : k-N/2;
        f4 a=LOAD(out,p), b=LOAD(out,N+p);
        if (!j) {
            for (unsigned q=0; q<step; q++) {
                STORE(x,k+q*N,a); STORE(y,k+q*N,b);
            }
            continue;
        }
        f4 r=LOAD(phase[j-1],k), t=LOAD(phase[j-1],N+k);
        f4 u=a*c-b*s, v=b*c+a*s;
        f4 re=u*r-v*t, im=u*t+v*r;
        add(x,k,re); add(y,k,im);
        if (step==2 || j==2) {
            add(x,k+N,-re); add(y,k+N,-im);
            if (step==4) {
                add(x,k+2*N,re); add(y,k+2*N,im);
                add(x,k+3*N,-re); add(y,k+3*N,-im);
            }
        } else {
            add(x,k+2*N,-re); add(y,k+2*N,-im);
            if (j==3) { re=-re; im=-im; }
            add(x,k+N,im); add(y,k+N,-re);
            add(x,k+3*N,-im); add(y,k+3*N,re);
        }
    }
}
