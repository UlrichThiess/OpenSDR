// OpenSDR, GPL-3.0-or-later. Begrenzter Eingang, YUV 4:2:0 zur Darstellung als VideoFrame.
#include <stdint.h>
#include "mpeg2.h"
static mpeg2dec_t *decoder;
static uint8_t input[4194304];
static uint32_t frame[9];
int init(void) {
    decoder = mpeg2_init();
    return decoder ? (int)input : 0;
}
int feed(unsigned length) {
    if (length > sizeof(input)) return -1;
    if (length) mpeg2_buffer(decoder,input,input+length);
    const mpeg2_info_t *info = mpeg2_info(decoder);
    for (int steps=0;steps<65536;steps++) {
        mpeg2_state_t state = mpeg2_parse(decoder);
        if (state == STATE_BUFFER) return 0;
        const mpeg2_sequence_t *s = info->sequence;
        if (s && (s->width>1920 || s->height>1152 || s->chroma_width*2!=s->width ||
            s->chroma_height*2!=s->height)) return -1;
        if (s && info->display_fbuf && (state==STATE_SLICE || state==STATE_END || state==STATE_INVALID_END)) {
            for(int i=0;i<3;i++) frame[i]=(uint32_t)info->display_fbuf->buf[i];
            frame[3]=s->width; frame[4]=s->height;
            frame[5]=s->picture_width; frame[6]=s->picture_height;
            frame[7]=s->pixel_width; frame[8]=s->pixel_height;
            return (int)frame;
        }
    }
    return -1;
}
