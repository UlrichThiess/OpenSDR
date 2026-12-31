// Offline-Test: rein synthetische Vokale, kein Rundfunkmitschnitt.
// FAAC 1.28 mit DRM-Unterstuetzung wird nur zur Testdatenerzeugung verwendet.
#include "faac.h"
#include <stdio.h>
#include <math.h>

int main(void) {
    unsigned long count, max;
    faacEncHandle encoder = faacEncOpen(12000, 1, &count, &max);
    if (!encoder || count != 960 || max > 4096) return 1;
    faacEncConfigurationPtr config = faacEncGetCurrentConfiguration(encoder);
    config->inputFormat = FAAC_INPUT_16BIT;
    config->outputFormat = 0;
    config->aacObjectType = LOW;
    config->useLfe = 0;
    config->bitRate = 10800;
    config->bandWidth = 4800;
    if (!faacEncSetConfiguration(encoder, config)) return 2;
    const int formants[3][3] = {{730,1090,2440},{270,2290,3010},{500,850,2410}};
    int16_t pcm[960];
    unsigned char data[4096];
    int written = 0;
    for (int i=0; i<36 && written<15; ++i) {
        int vowel = (i/5)%3, pitch = 125 + 20*vowel;
        for (int k=0;k<960;++k) {
            int n=(i%5)*960+k;
            double v=0;
            for (int h=1;h<=24;++h) {
                for (int j=0;j<3;++j) {
                    double distance=(h*pitch-formants[vowel][j])/(70.+j*30.);
                    v+=sin(2*M_PI*n*h*pitch/12000.)/(sqrt(h)*(1+distance*distance));
                }
            }
            pcm[k]=(int16_t)(8500*v*fmax(0,fmin(1,fmin(n/400.,(4530-n)/800.))));
        }
        int size=faacEncEncode(encoder,(int32_t*)pcm,960,data,sizeof(data));
        if (size<0 || size>114) return 3;
        if (size>0) {
            putchar(size);
            fwrite(data,1,size,stdout);
            ++written;
        }
    }
    faacEncClose(encoder);
    return written==15 ? 0 : 4;
}
