// OpenSDR, GPL-3.0-or-later. Synthetisches Testsignal, DRM30 B, 10 kHz,
// 16-QAM, kurze Verschachtelung, eine AAC-Tonspur. Kein HF-Sender.
#include "modemdrm/drmcellmap.h"
#include "modemdrm/drmbitutils.h"
#include "modemdrm/drmconvolutional.h"
#include "modemdrm/drminterleaver.h"
#include "modemdrm/drmmsc.h"
#include <algorithm>
#include <cassert>
#include <string>
#include <cstdio>
#include <cmath>

using namespace modemdrm;
using Bits = std::vector<uint8_t>;
using IQ = std::complex<double>;
const Mode mode = Mode::B;
constexpr int occ = 3, sizeBytes = 582;
static IQ grid[45][256];

void put(Bits& b, int n, int len) {
    for (int i=len-1;i>=0;--i) b.push_back((n>>i)&1);
}
void qpsk(int frame,const std::vector<CellPosition>& cells,Bits data) {
    const auto b = BitInterleaver::interleave(data,21);
    assert(b.size()==2*cells.size());
    size_t i=0;
    for (auto c:cells) {
        grid[frame*15+c.symbol][c.carrier&255]=IQ(1-2*b[i],1-2*b[i+1])/sqrt(2.);
        i+=2;
    }
}
void fac(int frame) {
    Bits b;
    put(b,0,1); put(b,frame,2); put(b,0,1); put(b,occ,3);
    put(b,1,1); put(b,3,2); put(b,1,1); put(b,4,4); put(b,0,5);
    put(b,0x0d0123,24); put(b,0,3); put(b,3,4); put(b,0,13);
    assert(b.size()==64);
    put(b,CRC::crc8(b.data(),b.size()),8);
    EnergyDispersal::apply(b);
    qpsk(frame,CellMap::facCells(mode),ConvolutionalCode::encode(b,CodeRate::R3_5));
}
void sdc(bool usac) {
    Bits b;
    put(b,0,8);
    put(b,6,8); put(b,0,8); put(b,0,12); put(b,sizeBytes,12);
    if (usac) {
        // xHE-AAC, Mono, 24 kHz, 1024 Samples, eine Fill-Erweiterung.
        put(b,8,8); put(b,0x90,8); put(b,0xc4,8); put(b,0,8); put(b,0x0800,16);
    } else {
        put(b,4,8); put(b,0x90,8); put(b,1,8); put(b,0,8);
    }
    std::string name="OpenSDR Test";
    put(b,2*name.size(),8); put(b,0x10,8);
    for (auto c:name) put(b,c,8);
    int size = Parameters::sdcDataFieldBytes(mode,occ,1);
    assert(int(b.size())<=8+size*8);
    b.resize(8+size*8);
    put(b,CRC::crc16(b.data(),b.size()),16);
    b.erase(b.begin(),b.begin()+4);
    b.resize(SDCDecoder::informationBitCount(mode,occ,1));
    EnergyDispersal::apply(b);
    qpsk(0,CellMap::sdcCells(mode,occ),ConvolutionalCode::encodePunctured(b,CodeRate::R1_2,0));
}
void aacFrame(Bits& b) {
    std::vector<Bits> units;
    int offset=0;
    for (int i=0;i<5;++i) {
        int length=getchar();
        assert(length>1 && length<115);
        Bits a(length);
        assert(fread(a.data(),1,length,stdin)==size_t(length));
        offset+=length-1;
        if (i<4) put(b,offset,12);
        units.push_back(a);
    }
    for (const auto& a:units) put(b,a.front(),8);
    for (const auto& a:units)
        for(size_t j=1;j<a.size();++j) put(b,a[j],8);
}

void xheFrame(Bits& b) {
    // Rahmenverzeichnis am Ende, juengster Eintrag zuerst.
    const int count=getchar();
    assert(count>=1 && count<=15);
    const uint8_t header=count<<4;
    put(b,header,8);
    put(b,CRC::crc8Bytes(&header,1),8);
    std::vector<int> starts;
    for (int i=0;i<count;i++) {
        const int length=getchar();
        assert(length>0);
        starts.push_back(int(b.size()/8)-2);
        Bits data(length);
        assert(fread(data.data(),1,length,stdin)==size_t(length));
        if (i==count-1) {
            assert(b.size()/8+data.size()+2+count*2<=sizeBytes);
            data.resize(sizeBytes-count*2-2-b.size()/8);
        }
        for (auto v:data) put(b,v,8);
        put(b,CRC::crc16Bytes(data.data(),data.size()),16);
    }
    for (auto i=starts.rbegin();i!=starts.rend();i++) {
        put(b,*i,12);
        put(b,count,4);
    }
    assert(b.size()==sizeBytes*8);
}

void msc(bool usac) {
    std::vector<IQ> coded;
    for (int frame=0;frame<3;++frame) {
        Bits b;
        if (usac) xheFrame(b); else aacFrame(b);
        assert(b.size()<=sizeBytes*8);
        b.resize(MSCChannelDecoder::informationBitCount(mode,occ,3,0));
        EnergyDispersal::apply(b);
        int part=b.size()/3;
        auto lo=BitInterleaver::interleave(ConvolutionalCode::encodePunctured(
            Bits(b.begin(),b.begin()+part),CodeRate::R1_3,0),13);
        auto hi=BitInterleaver::interleave(ConvolutionalCode::encodePunctured(
            Bits(b.begin()+part,b.end()),CodeRate::R2_3,0),21);
        const auto axis=[&](size_t k){return (3-2*lo[k]-4*hi[k])/sqrt(10.);};
        assert(lo.size()==4674 && lo.size()==hi.size());
        for (auto k:BitInterleaver::permutation(lo.size()/2,5))
            coded.push_back(IQ(axis(k*2),axis(k*2+1)));
    }
    size_t i=0;
    for (int f=0;f<3;++f)
        for (const auto c:CellMap::mscCells(mode,occ,f))
            grid[f*15+c.symbol][c.carrier&255]=i<coded.size()?coded[i++]:IQ(1,1)/sqrt(10.);
    assert(i==coded.size());
}
int main(int argc,char** argv) {
    const bool usac = argc==2 && std::string(argv[1])=="--xhe";
    msc(usac);
    sdc(usac);
    for (int f=0;f<3;++f) fac(f);
    for (int i=0;i<45;++i) {
        for (const auto& p:CellMap::referenceCells(mode,occ,i%15,i/15))
            grid[i][p.carrier&255]=std::polar(double(p.amplitude),2*M_PI*p.phase1024/1024);
        for (int n=-64;n<256;++n) {
            IQ x;
            for (int k=0;k<256;++k) x+=grid[i][k]*std::polar(1.,2*M_PI*k*n/256);
            for (double v:{x.real(),x.imag()}) putchar(int(std::round(std::clamp(2.4*v,-127.,127.)))&255);
        }
    }
}
