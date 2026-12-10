// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// WebUSB adapter for the unmodified OpenRSP 3.15.2-49 protocol and DSP.
#include <emscripten.h>
#include <algorithm>
#include <cmath>
#include <memory>
#include <string>
#include "core/device/DefaultParams.h"
#include "core/device/rspduo/RspDuoProtocol.h"
#include "core/dsp/StreamProcessor.h"
#include "core/dsp/agc/Agc.h"
#include "core/dsp/agc/PowerEstimation.h"

using namespace sdrplay;
using namespace sdrplay::device;

EM_ASYNC_JS(int, usb_control, (int type, int request, int value, int index, int length, unsigned char *data), {
    try { return await Module.usb.control(type, request, value, index, length, data); }
    catch (e) { Module.usb.error = e.message; return 1; }
});
EM_ASYNC_JS(int, usb_stream, (int operation), {
    try { return await Module.usb.stream(operation); }
    catch (e) { Module.usb.error = e.message; return 1; }
});
EM_ASYNC_JS(int, usb_first, (), {
    try { return await Module.usb.first(); }
    catch (e) { Module.usb.error = e.message; return -1; }
});
EM_ASYNC_JS(int, usb_read, (unsigned char *data), {
    try {
        const bytes = await Module.usb.read();
        Module.HEAPU8.set(bytes, data);
        return bytes.length;
    } catch (e) { Module.usb.error = e.message; return -1; }
});
EM_ASYNC_JS(void, usb_sleep, (int ms), { await new Promise(resolve => setTimeout(resolve, ms)); });

namespace {
ipc::CmdMap parameters{};
std::unique_ptr<rspduo::Protocol> protocol;
dsp::StreamProcessor processor;
dsp::agc::AgcChannel agc;
dsp::agc::PowerEstimator power;
int tuner = 1;
std::string error;
unsigned gaps = 0;
bool retuning = false, tuneFailed = false;
alignas(16) std::uint8_t input[384 * 1024];
alignas(16) std::int16_t xi[dsp::kMaxBlockSamples], xq[dsp::kMaxBlockSamples];
alignas(16) float outI[384 * 504], outQ[384 * 504];

class BrowserIo final : public rspduo::Io {
public:
    int control(rsp1b::ControlTransfer &t) override {
        return usb_control(t.bmRequestType, t.bRequest, t.wValue, t.wIndex, t.wLength, t.data.data());
    }
    int stream(rsp1b::StreamOp op) override { return usb_stream(static_cast<int>(op)); }
    int readFirstBlock(rsp1b::ToggleBits &t) override {
        const int bits = usb_first();
        if (bits < 0) return 1;
        t = {bool(bits & 1), bool(bits & 2), bool(bits & 4)};
        return 0;
    }
    void sleepMs(unsigned ms) override { usb_sleep(ms); }
    void armed(rsp1b::Change change, bool, bool) override {
        if (!retuning || tuneFailed || change != rsp1b::Change::Rf) return;
        // Der native Dienst bestaetigt parallel aus seinem Lesethread. Im Browser
        // hier lesen, bevor ein Bandwechsel seinen zweiten RF-Befehl ausfuehrt.
        for (int block = 0; block < 64; ++block) {
            const int bytes = usb_read(input);
            if (bytes <= 0 || bytes > int(sizeof input) || bytes % 1024) break;
            bool confirmed = false;
            for (int off = 0; off < bytes; off += 1024) {
                const auto h = dsp::parsePacketHeader(input + off);
                const auto result = protocol->onPacketToggles({bool(h.grToggle), bool(h.rfToggle), bool(h.fsToggle)});
                if (result.grConfirmedMask & tuner) agc.gainConfirmed();
                confirmed |= (result.rfConfirmedMask & tuner) != 0;
            }
            // Auch den Block mit dem Umschaltpunkt verwerfen: keine alten Samples
            // mit der neuen Frequenz an Spektrum und Demodulator weiterreichen.
            if (confirmed) return;
        }
        tuneFailed = true;
        ::error = "RSPduo-Frequenzwechsel wurde im Datenstrom nicht bestaetigt.";
    }
    void error(const rsp1b::ErrorRecord &r) override { if (!r.logOnly) ::error = r.message; }
} io;

class Hooks final : public dsp::StreamHooks {
public:
    void agc(dsp::StreamProcessor &, const dsp::BlockView &v) override {
        if (!::agc.enabled() || ::agc.waiting()) return;
        auto &rx = tuner == 1 ? parameters.rxChannelA : parameters.rxChannelB;
        const double db = dsp::agc::powerFromSum(dsp::agc::sumSquares(v.xi, v.xq, v.n, false), v.n);
        dsp::agc::AgcGainState gain;
        gain.gRdB = protocol->appliedGr(tuner - 1);
        gain.lnaState = rx.tunerParams.gain.LNAstate;
        gain.minGr = rx.tunerParams.gain.minGr;
        const auto decision = ::agc.evaluate(db, gain);
        if (decision.apply) {
            const int rc = protocol->applyAgcGain(tuner, decision.newGRdB);
            ::agc.applied(rc, protocol->appliedGr(tuner - 1), gain.lnaState);
        }
    }
} hooks;
}

extern "C" {
const char *rsp_error() { return error.c_str(); }
void *rsp_input() { return input; }
void *rsp_i() { return outI; }
void *rsp_q() { return outQ; }
unsigned rsp_gaps() { return gaps; }
int rsp_alignment(int bytes) {
    return int(dsp::bulkAlignmentOffset(input, std::size_t(std::clamp(bytes, 0, int(sizeof input)))));
}
int rsp_stop() {
    if (protocol) { protocol->release(); protocol.reset(); }
    return 0;
}

int rsp_start(double rate, double hz, int selected, int antenna, int lna, int gr,
              int automatic, double ppm, int bias, int fmNotch, int dabNotch, int amNotch) {
    rsp_stop();
    error.clear(); gaps = 0;
    if ((selected != 1 && selected != 2) || rate < 1024000 || rate > 10000000 ||
        hz < 1000 || hz > 2000000000 || lna < 0 || lna > 9 || gr < 20 || gr > 59 ||
        (antenna && (selected != 1 || hz > 30000000)) || (bias && selected != 2)) {
        error = "Invalid RSPduo configuration"; return 2;
    }
    tuner = selected;
    writeDefaultParams(parameters, 1, 0, false);
    auto &dev = parameters.devParams;
    dev.mode = sdrplay_api_BULK;
    dev.fsFreq.fsHz = rate < 2000000 ? rate * 2 : rate;
    dev.ppm = ppm;
    auto &rx = selected == 1 ? parameters.rxChannelA : parameters.rxChannelB;
    auto &tp = rx.tunerParams;
    tp.rfFreq.rfHz = hz;
    // Select the widest available anti-alias filter that fits within the sample rate.
    const int bw = rate < 5000000 ? 1536 : rate < 6000000 ? 5000 : rate < 7000000 ? 6000 : rate < 8000000 ? 7000 : 8000;
    tp.bwType = static_cast<sdrplay_api_Bw_MHzT>(bw);
    tp.gain.LNAstate = static_cast<unsigned char>(lna);
    tp.gain.gRdB = gr;
    rx.ctrlParams.decimation.enable = rate < 2000000;
    rx.ctrlParams.decimation.decimationFactor = rate < 2000000 ? 2 : 1;
    rx.ctrlParams.agc.enable = automatic ? sdrplay_api_AGC_50HZ : sdrplay_api_AGC_DISABLE;
    rx.ctrlParams.agc.setPoint_dBfs = -30;
    rx.rspDuoTunerParams.tuner1AmPortSel = static_cast<sdrplay_api_RspDuo_AmPortSelectT>(antenna);
    rx.rspDuoTunerParams.biasTEnable = bias;
    rx.rspDuoTunerParams.rfNotchEnable = fmNotch;
    rx.rspDuoTunerParams.rfDabNotchEnable = dabNotch;
    rx.rspDuoTunerParams.tuner1AmNotchEnable = amNotch && selected == 1;
    rspduo::Config config;
    config.dev = &dev; config.rxA = &parameters.rxChannelA; config.rxB = &parameters.rxChannelB;
    config.tuner = selected; config.mode = sdrplay_api_RspDuoMode_Single_Tuner;
    protocol = std::make_unique<rspduo::Protocol>(config, io);
    protocol->select();
    const int rc = protocol->init();
    if (rc) { protocol->release(); protocol.reset(); return rc; }
    processor = dsp::StreamProcessor();
    auto &p = processor.params();
    p.bwType = bw; p.ifType = 0; p.lnaState = tp.gain.LNAstate;
    p.decEnable = rate < 2000000; p.decFactor = p.decEnable ? 2 : 1;
    p.agcEnable = rx.ctrlParams.agc.enable;
    processor.setSamplesPerPacket(protocol->fsState().spp);
    processor.setConfirmedFsHz(dev.fsFreq.fsHz);
    processor.initChannel(protocol->fsState().fsMHz);
    processor.dcOffsetIqControl(); processor.updateDecimation(); processor.requestReset();
    agc = dsp::agc::AgcChannel();
    dsp::agc::AgcParams ap; ap.enable = p.agcEnable; ap.setPoint_dBfs = -30;
    agc.setParams(ap); agc.channelInit();
    agc.control(dsp::agc::setPointMin(protocol->fsState().spp, 3, 1, 0));
    protocol->takeDspRequests();
    return 0;
}

int rsp_tune(double hz, int lna) {
    error.clear();
    if (!protocol || !protocol->initialised()) { error = "RSPduo ist nicht gestartet."; return 2; }
    auto &rx = tuner == 1 ? parameters.rxChannelA : parameters.rxChannelB;
    const bool hiz = tuner == 1 && rx.rspDuoTunerParams.tuner1AmPortSel == sdrplay_api_RspDuo_AMPORT_1;
    const int maxLna = hz < 60000000 ? (hiz ? 4 : 6) : hz >= 1000000000 ? 8 : 9;
    if (!std::isfinite(hz) || hz < 1000 || hz > 2000000000 ||
        (hiz && hz > 30000000) || lna < 0 || lna > maxLna) {
        error = "Ungueltige RSPduo-Frequenz oder LNA-Stufe."; return 2;
    }
    std::uint32_t reason = sdrplay_api_Update_Tuner_Frf;
    if (rx.tunerParams.gain.LNAstate != lna) reason |= sdrplay_api_Update_Tuner_Gr;
    rx.tunerParams.rfFreq.rfHz = hz;
    rx.tunerParams.gain.LNAstate = static_cast<unsigned char>(lna);
    retuning = true; tuneFailed = false;
    const int rc = protocol->update(tuner, reason, 0);
    retuning = false;
    if (rc || tuneFailed || !error.empty()) return rc ? rc : 1;
    const auto requests = protocol->takeDspRequests();
    processor.params().lnaState = lna;
    if (requests.downConverterReinit) processor.configureDownConverter(protocol->fsState().fsMHz);
    processor.dcOffsetIqControl(); processor.requestReset();
    if (requests.agcForced || requests.agcUserRequest) agc.requestApply();
    return 0;
}

int rsp_process(int bytes) {
    if (!protocol || bytes <= 0 || bytes > int(sizeof input) || bytes % (32 * 1024)) return -1;
    unsigned output = 0;
    for (int off = 0; off < bytes; off += 4 * 1024) {
        dsp::StreamProcessor::ExternalToggles toggles{};
        for (int p = 0; p < 4; ++p) {
            const auto h = dsp::parsePacketHeader(input + off + p * 1024);
            const auto t = protocol->onPacketToggles({bool(h.grToggle), bool(h.rfToggle), bool(h.fsToggle)});
            if (t.grConfirmedMask & tuner) { toggles.grConfirmed |= 1u << p; agc.gainConfirmed(); }
        }
        processor.setExternalToggles(&toggles);
        const auto fs = parameters.devParams.fsFreq.fsHz;
        agc.blockStart(fs, processor.samplesPerPacket(), 4);
        dsp::MemoryPacketSource source(input + off, 4);
        dsp::BlockBuffers b{xi, xq, dsp::kMaxBlockSamples, dsp::kMaxBlockSamples};
        dsp::BlockInfo info;
        processor.processBlock(source, b, info, &hooks);
        gaps += info.gaps;
        if (info.readError || output + info.numSamples > 384 * 504) return -1;
        for (unsigned i = 0; i < info.numSamples; ++i) {
            outI[output + i] = float(xi[i]) / 32768.0f;
            outQ[output + i] = float(xq[i]) / 32768.0f;
        }
        output += info.numSamples;
        agc.blockEnd(fs, processor.samplesPerPacket(), 4);
    }
    processor.setExternalToggles(nullptr);
    return int(output);
}
}
