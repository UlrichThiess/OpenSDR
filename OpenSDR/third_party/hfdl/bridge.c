// SPDX-License-Identifier: GPL-3.0-or-later
// OpenSDR, port of dumphfdl (Tomasz Lemiech). One independent instance per channel.
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#include <inttypes.h>
#include <complex.h>
#include <math.h>
#include <string.h>
#include <sys/time.h>
#include "liquid.h"
#include "libfec/fec.h"
#include <libacars/libacars.h>
#include <libacars/reassembly.h>
#include <libacars/acars.h>
#include <libacars/arinc.h>
#define SPS 3
#define HFDL_SYMBOL_RATE 1800
#define XCALLOC calloc
#define XFREE(p) do {free(p);p=NULL;} while(0)
#define NEW(t,x) t *x=calloc(1,sizeof(t))
#define ASSERT(x) ((void)0)
#define UNLIKELY(x) (x)
#define chan_debug(...)
#define debug_print(...)
#define debug_print_buf_hex(...)
#define statsd_increment_per_channel(...)
#define nop() do {} while(0)
#define REVERSE_BYTE(x) __builtin_bitreverse8(x)
__attribute__((import_module("env"),import_name("frame")))
extern void frame(const uint8_t *, int, int, float, int, int);
#include "demod.c"

static la_reasm_ctx *messages;
static la_vstring *json, *plain;
const char *acars_text(void) {
    return plain?plain->str:NULL;
}
static float samples[8192];
static int rate, taps, index_in, fraction;
static double phase;
#define PHASES 32
static float complex *history;
static float *bank;

// Mix the real USB signal down by 1440 Hz. The polyphase low pass removes the
// mirror sideband before resampling to three samples per symbol.
float *init(int sample_rate) {
    if (rate || sample_rate<6000 || sample_rate>192000) return NULL;
    rate=sample_rate;
    taps=2*(rate/190)+1;
    bank=calloc(PHASES*taps,sizeof(float));
    history=calloc(2*taps,sizeof(float complex));
    if(!history || !bank) return NULL;
    for(int p=0; p<PHASES; ++p) {
        double sum=0;
        for(int i=0; i<taps; ++i) {
            double x=i-taps/2+(double)p/PHASES;
            double z=2*M_PI*1360*x/rate;
            double h=(z==0?1:sin(z)/z)*(.54-.46*cos(2*M_PI*i/(taps-1)));
            bank[p*taps+i]=h;
            sum+=h;
        }
        for(int i=0; i<taps; ++i) bank[p*taps+i]*=2/sum;
    }
    start_channel();
    messages=la_reasm_ctx_new();
    return samples;
}
void feed(unsigned count) {
    if (!rate || count>8192) return;
    const int out=HFDL_SYMBOL_RATE*SPS;
    for(unsigned i=0;i<count;i++) {
        const double step=2*M_PI*HFDL_SSB_CARRIER_OFFSET_HZ/rate;
        float complex value=samples[i]*(cos(phase)-I*sin(phase));
        phase+=step;
        if(phase>=2*M_PI) phase-=2*M_PI;
        history[index_in]=history[index_in+taps]=value;
        if(++index_in==taps) index_in=0;
        fraction+=out;
        if(fraction<rate) continue;
        fraction-=rate;
        const float *h=bank+(fraction*PHASES/out)*taps;
        float complex y=0;
        for(int j=0;j<taps;j++) y+=history[index_in+j]*h[j];
        process(&y,1);
    }
}
const char *decode_acars(int len,int down,int seconds) {
    if(!rate || len<2 || len>256) return NULL;
    const uint8_t *buf=(uint8_t*)samples;
    if(buf[0]!=1) return NULL;
    la_proto_node *tree=la_acars_parse_and_reassemble(buf+1,len-1,
        down?LA_MSG_DIR_AIR2GND:LA_MSG_DIR_GND2AIR,messages,(struct timeval){.tv_sec=seconds});
    if(!tree) return NULL;
    if(json) la_vstring_destroy(json,true);
    json=la_proto_tree_format_json(NULL,tree);
    // Nur den Inhalt der Anwendung ausgeben, ohne ACARS- und ARINC-Kopf.
    if(plain) la_vstring_destroy(plain,true);
    const la_proto_node *payload=tree->next;
    if(payload && payload->td==&la_DEF_arinc_message) payload=payload->next;
    plain=payload?la_proto_tree_format_text(NULL,payload):NULL;
    la_proto_tree_destroy(tree);
    return json?json->str:NULL;
}
