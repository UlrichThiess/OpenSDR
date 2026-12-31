// OpenSDR, MIT. Ein Empfaenger pro Worker. Nur komplexes Basisband, kein AM-Ton.
#include "modemdrm/drmreceiver.h"
#include "modemdrm/drmaudioframing.h"
#include "modemdrm/drmmsc.h"
#include <algorithm>
#include <cmath>

using namespace modemdrm;
using IQ = std::complex<float>;
constexpr int rate = 48000, frame = rate * 2 / 5;
constexpr int capacity = rate * 4;
static IQ samples[capacity];

// Zweite Instanz mit eigenem Speicher. Ein Defekt eines USAC-Frames
// darf weder die FAC-Synchronisation noch die Programmliste zerstoeren.
extern "C" {
__attribute__((import_module("env"),import_name("configure")))
int configureUSAC(int,int,const uint8_t*,int);
__attribute__((import_module("env"),import_name("decode")))
int decodeUSAC(const uint8_t*,int,int16_t*,int*,int*);
__attribute__((import_module("env"),import_name("close")))
void closeUSAC();
}
class Audio final: public DRMAudioDecoder {
    std::unique_ptr<DRMAudioDecoder> aac = DRMAudioDecoder::create();
    bool usac = false;
    int lastRate = 0, lastChannels = 0, lastCount = 0;
public:
    ~Audio() override { if (usac) closeUSAC(); }
    AudioDecoderCapabilities capabilities() const override {
        return {"FAAD2 + libxaac", true, true, true};
    }
    void reset() override {
        if (usac) closeUSAC();
        usac = false;
        lastCount = 0;
        aac->reset();
    }
    bool configure(const SDCAudioInformation& a,std::string* err) override {
        if (usac != (a.audioCoding==3)) reset();
        usac = a.audioCoding==3;
        if (!usac) return aac->configure(a,err);
        return configureUSAC(a.samplingRateCode,a.audioMode,
            a.codecSpecificConfig.data(),a.codecSpecificConfig.size());
    }
    bool decode(const std::vector<uint8_t>& data,PCMFrame& out,std::string* err) override {
        if (!usac) return aac->decode(data,out,err);
        if (data.size()<=2) return false;
        // Die zwei CRC-Bytes sind bereits vom Superframe-Parser geprueft.
        out.samples.resize(32768);
        int n = decodeUSAC(data.data(), data.size()-2, out.samples.data(), &out.channels, &out.sampleRate);
        if (n<=0 || n>32768 || out.channels<1 || out.channels>2 ||
            out.sampleRate<8000 || out.sampleRate>96000 || n%out.channels!=0) return false;
        lastRate = out.sampleRate;
        lastChannels = out.channels;
        lastCount = n;
        out.samples.resize(n);
        return true;
    }
    bool conceal(PCMFrame& out,std::string* err) override {
        if (!usac) return aac->conceal(out,err);
        // Verlorene Einheiten im Zeitraster und im Qualitaetswert mitzaehlen.
        if (!lastCount) return false;
        out.channels = lastChannels;
        out.sampleRate = lastRate;
        out.samples.assign(lastCount,0);
        out.concealed = true;
        return true;
    }
};

struct Stream {
    FACAcquisitionResult lock;
    FACServiceCache services;
    SDCData sdc;
    int prefix = 0, selected = -1;
    std::unique_ptr<MSCCellDeinterleaver> cells;
    std::unique_ptr<DRMAudioDecoder> audio = std::make_unique<Audio>();
    DRMTextMessageDecoder text;
    SampleClockState clock;
    CarrierNoiseHistory noise;
    DRMSlideshowDecoder slideshow;
    std::string message;
    XHEAACSuperframeParser xhe;

    void clearAudio() {
        audio->reset();
        text.reset();
        xhe.reset();
        slideshow.reset();
        message.clear();
    }
};
static std::unique_ptr<Stream> state;
static std::vector<std::int16_t> pcm;
static ReceiverMSCReport report;
static bool fresh;
static int channels, audioRate;
static const FACService* service(int i) {
    return state->services.findShortIdentifier(i);
}

extern "C" {
IQ* input() { return samples; }
std::int16_t* output() { return pcm.data(); }
void reset() { state = std::make_unique<Stream>(); report = {}; pcm.clear(); }
void selectProgram(int id) {
    state->selected = id;
    state->clearAudio();
}
int needed() {
    return state->lock.valid ? state->prefix + frame*4 + 3200 : rate*3;
}
int process(int n) {
    if (n < needed() || n > capacity) return 0;
    Stream& s = *state;
    report = {};
    pcm.clear();
    channels = audioRate = 0;
    fresh = false;
    FACAcquisitionResult fac;
    if (s.lock.valid) {
        fac = FACAcquisition::track(samples,n,rate,s.lock,s.prefix);
    } else {
        FACSearchOptions options;
        options.configuredSearchRangeHz = 750;
        options.passbandLowHz = -18000;
        options.passbandHighHz = 18000;
        fac = FACAcquisition::search(samples,n,rate,options);
    }
    if (!fac.valid || fac.facBlocks.empty() || fac.facBlockValid.size()<fac.facBlocks.size() || !DRMReceiver::maximumCompleteSuperframes(n,rate,fac)) {
        const int chosen = s.selected;
        const int advance = s.lock.valid ? frame : frame*3;
        reset();
        state->selected = chosen;
        return advance;
    }
    int first = 0;
    while (first < 3 && size_t(first)<fac.facBlocks.size() && (!fac.facBlockValid[first] || (fac.facBlocks[first].identity!=0 && fac.facBlocks[first].identity!=3))) ++first;
    const int end = int(fac.frameStartOffsetSamples) + (first+3)*frame;
    if (first==3 || size_t(first)>=fac.facBlocks.size() || end>n) { const int chosen=s.selected; reset(); state->selected=chosen; return frame; }
    const auto& channel = fac.facBlocks.front();
    bool changed = s.lock.valid && (channel.shortInterleaving!=s.lock.facBlocks.front().shortInterleaving
        || channel.mscMode!=s.lock.facBlocks.front().mscMode);
    for (size_t i=0;i<fac.facBlocks.size();++i) {
        if (fac.facBlockValid[i] && s.services.observe(fac.facBlocks[i])) changed = true;
    }
    if (changed) {
        s.sdc = {};
        s.clearAudio();
        s.cells.reset();
    }
    SDCData update;
    if (fac.facBlockValid.front() && DRMReceiver::decodeSDC(samples,n,rate,fac,update,1))
        fresh = SDCParser::mergeBlock(s.sdc,update);
    if (s.sdc.multiplex.present) {
        if (!s.cells) s.cells = std::make_unique<MSCCellDeinterleaver>(fac.coarse.mode,!channel.shortInterleaving);
        const auto emit = [](const PCMFrame& block) {
            if (block.channels<1 || block.channels>2 || block.sampleRate<=0 || block.sampleRate>96000
                || pcm.size()+block.samples.size()>384000 || (channels && (block.channels!=channels || block.sampleRate!=audioRate))) return;
            channels = block.channels;
            audioRate = block.sampleRate;
            pcm.insert(pcm.end(),block.samples.begin(),block.samples.end());
        };
        if (!DRMReceiver::decodeMSC(samples,n,rate,fac,s.sdc,report,s.selected,1,emit,nullptr,
                &s.text,s.audio.get(),s.cells.get(),nullptr,nullptr,&s.xhe,false,&s.services,
                &s.clock,&s.noise,&s.slideshow)) {
            s.cells.reset();
            s.clearAudio();
        }
        if (report.clearTextMessage) s.message.clear();
        if (report.textMessageUpdated) s.message = report.textMessage;
    }
    s.lock = std::move(fac);
    s.prefix = frame + Parameters::forMode(s.lock.coarse.mode).guardSamples(rate);
    return end - s.prefix;
}
int info(int field,int i) {
    const auto& f = state->lock;
    if (!f.valid) return -1;
    const auto* svc = service(i);
    switch (field) {
        case 0: return int(f.coarse.mode);
        case 1: return Parameters::forSpectrum(f.coarse.mode,f.occupancy)->nominalBandwidthHz;
        case 2: return f.validatedFACBlockCount;
        case 3: return fresh ? 2 : state->sdc.valid ? 1 : 0;
        case 4: return report.mscReady;
        case 5: return f.facBlocks.front().mscMode==3 ? 16 : 64;
        case 6: return report.mscMERAvailable && std::isfinite(report.mscMERDB) ?
            int(std::round(10*std::clamp(report.mscMERDB,-50.,100.))) : -999;
        case 7: return int(report.selectedServiceIdentifier);
        case 8: return report.decodedPCMFrames;
        case 9: return report.concealedPCMFrames;
        case 10: return audioRate;
        case 11: return channels;
        case 12: return int(pcm.size());
        case 13: return report.invalidAudioSuperframes;
        case 14: return int(std::round(f.coarse.fractionalCarrierOffsetHz +
            f.integerCarrierOffset*Parameters::forMode(f.coarse.mode).carrierSpacingHz()));
        case 15: return report.audioCodecAvailable;
        case 16: return int(report.slideshowObjects.size());
        case 17: return i>=0 && size_t(i)<report.slideshowObjects.size() ? int(report.slideshowObjects[i].body.size()) : 0;
        case 18: return int(std::round(f.coarse.cyclicPrefixCorrelation*100));
        case 20: return svc ? int(svc->serviceIdentifier) : -1;
        case 21: return svc && svc->dataService;
        case 22: return svc && svc->audioConditionalAccess;
        case 23: return svc ? svc->language : -1;
    }
    for (const auto& a : state->sdc.audio) if (a.shortId==i) {
        if (field==24) return a.audioCoding;
        if (field==25) return a.sbr;
        if (field==26) return a.audioMode;
        for (const auto& stream : state->sdc.multiplex.streams)
            if (field==27 && stream.streamId==a.streamId)
                return (stream.partALengthBytes+stream.partBLengthBytes)*20;
    }
    return -1;
}
const char* description(int field,int i) {
    if (field==0) return state->message.c_str();
    if (field==1) for (const auto& l : state->sdc.labels) if (l.shortId==i) return l.utf8.c_str();
    for (const auto& l : state->sdc.languageCountries) if (l.shortId==i) {
        if (field==2) return l.language.c_str();
        if (field==3) return l.country.c_str();
    }
    return "";
}
const unsigned char* picture(int i) {
    return i>=0 && size_t(i)<report.slideshowObjects.size() ? report.slideshowObjects[i].body.data() : nullptr;
}
}
