# SPDX-License-Identifier: GPL-3.0-or-later
"""Adapt the pinned dumphfdl source without maintaining a fork of the DSP code."""
from pathlib import Path

# Retain the framing tables and channel state, omitting the native I/O layer.
src = Path("dumphfdl/src/hfdl.c").read_text()
body = src[src.index("#define PREKEY_LEN") : src.index("struct block *hfdl_channel_create")]
for line in [
    "\tstruct block block;",
    "\tfft_channelizer channelizer;",
    "\tmsresamp_crcf resampler;",
    "static void *hfdl_decoder_thread(void *ctx);",
    "static void *noise_floor_stats_thread(void *ctx);",
]:
    body = body.replace(line + "\n", "")
body += """
static struct hfdl_channel channel;

static void start_channel(void) {
    hfdl_init_globals();
    struct hfdl_channel *c = &channel;
"""
body += src[src.index("\tc->agc = agc_crcf_create();") : src.index("\tstruct producer producer")]
body += """
}
static void process(float complex *resampled, int resampled_cnt) {
    struct hfdl_channel *c = &channel;
"""
# The worker feeds a continuous stream. Keep counters across audio blocks.
body += (
    src[
        src.index("\tuint32_t noise_floor_sampling_clk") : src.index(
            "\tc->s_state = SAMPLER_EMIT_BITS;"
        )
    ]
    .replace("uint32_t noise_floor_sampling_clk", "static uint32_t noise_floor_sampling_clk")
    .replace("float frame_symbol_cnt", "static float frame_symbol_cnt")
)
body += (
    src[
        src.index("\t\tfor(size_t k = 0; k < resampled_cnt;") : src.index(
            "#ifdef COSTAS_DEBUG", src.index("case FRAMER_DATA_2:")
        )
    ]
    .rstrip()[:-1]
    .replace("gettimeofday(&c->pdu_timestamp, NULL);", "")
    .replace("timersub(&c->pdu_timestamp, &ts_correction, &c->pdu_timestamp);", "")
)
body += (
    "\n}\n"
    + src[
        src.index(
            "static int32_t match_sequence(",
            src.index("static void *hfdl_decoder_thread(void *ctx) {"),
        ) : src.index("\tstruct metadata *m = hfdl_pdu_metadata_create();")
    ]
)
# Dispatch the decoded frame synchronously, before the Viterbi buffer expires.
body += """
    frame(buf,len,c->M1,c->freq_err_hz,c->train_bits_bad,c->train_bits_total);
}
"""
Path("demod.c").write_text(body)
