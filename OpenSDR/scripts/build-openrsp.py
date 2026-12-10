#!/usr/bin/env python3
"""Build the pinned OpenRSP core and its free RSPduo firmware."""
import hashlib
import pathlib
import subprocess
import tarfile
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
vendor = root / 'third_party/openrsp'
archive = vendor / 'upstream.tar.gz'
assert hashlib.sha256(archive.read_bytes()).hexdigest() == '6f9dfd980cb545d54293f15db833e36c1ac6fa4d215e3224aeae13c759891024'
with tempfile.TemporaryDirectory(prefix='opensdr-rsp-') as tmp:
    work = pathlib.Path(tmp)
    with tarfile.open(archive) as tar:
        tar.extractall(work, filter='data')
    source = work / 'openrsp-3.15.2-49-src'
    files = ['device/DefaultParams.cpp', 'device/common/CommonRspProtocol.cpp',
             'device/rspduo/RspDuoProtocol.cpp', 'device/rspduo/RspDuoCalc.cpp', 'device/rspduo/RspDuoTables.cpp',
             'device/rsp1b/Rsp1bCalc.cpp', 'device/rsp1b/Rsp1bTables.cpp',
             'dsp/Packet.cpp', 'dsp/StreamProcessor.cpp', 'dsp/DcIq.cpp', 'dsp/DownConverter.cpp',
             'dsp/UserDecimator.cpp', 'dsp/DspTables.cpp', 'dsp/Kernels.cpp', 'dsp/StageTimes.cpp',
             'dsp/agc/Agc.cpp', 'dsp/agc/PowerEstimation.cpp',
             'dsp/simd/KernelsSse2.cpp', 'dsp/simd/KernelsAvx2.cpp', 'dsp/simd/KernelsAvx512.cpp', 'dsp/simd/KernelsNeon.cpp']
    exports = ['rsp_start', 'rsp_tune', 'rsp_stop', 'rsp_process', 'rsp_input', 'rsp_i', 'rsp_q', 'rsp_error', 'rsp_alignment', 'rsp_gaps']
    subprocess.run(['em++', '-O2', '-std=c++17', '-ffp-contract=off', '-fno-exceptions',
                    '-I' + str(source / 'src'), '-I' + str(source / 'include'), str(vendor / 'bridge.cpp'),
                    *[str(source / 'src/core' / f) for f in files],
                    '-sASYNCIFY=1', '-sALLOW_MEMORY_GROWTH=1', '-sINITIAL_MEMORY=33554432',
                    '-sMAXIMUM_MEMORY=268435456', '-sSTACK_SIZE=1048576',
                    '-sMODULARIZE=1', '-sEXPORT_NAME=createOpenRsp', '-sENVIRONMENT=worker,node',
                    '-sEXPORTED_RUNTIME_METHODS=ccall,UTF8ToString',
                    '-sEXPORTED_FUNCTIONS=' + ','.join('_' + x for x in exports),
                    '-o', str(vendor / 'openrsp.js')], check=True)
    subprocess.run(['make', '-C', str(source / 'firmware/src'), 'VARIANT=rspduo', 'O=' + str(work / 'fw')], check=True)
    (vendor / 'fw_rspduo.bin').write_bytes((work / 'fw/fw_rspduo.bin').read_bytes())
    names = ['openrsp.js', 'openrsp.wasm', 'fw_rspduo.bin']
    (vendor / 'SHA256SUMS').write_text(''.join(hashlib.sha256((vendor / n).read_bytes()).hexdigest() + '  ' + n + '\n' for n in names))
