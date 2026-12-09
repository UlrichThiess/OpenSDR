import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const root = new URL('../third_party/openrsp/', import.meta.url);
const read = name => readFileSync(new URL(name, root));
async function core() {
    const context = { require: createRequire(import.meta.url), __dirname: fileURLToPath(root), process, console,
        setTimeout, clearTimeout, TextDecoder, TextEncoder, performance, WebAssembly };
    vm.runInNewContext(read('openrsp.js').toString(), context);
    const module = await context.createOpenRsp({ wasmBinary: read('openrsp.wasm') });
    const controls = [];
    module.usb = { error: '', control: async (type, request, value, index, length, pointer) => {
        controls.push({ type, request, value, index });
        if (type & 128) module.HEAPU8.fill(0, pointer, pointer + length);
        return 0;
    }, stream: async () => 0, first: async () => 0 };
    const call = (name, args = []) => module.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
    return { module, controls, call };
}
function packets(spp, start = 0, lost = 0) {
    const data = new Uint8Array(384 * 1024), view = new DataView(data.buffer);
    const putBits = (byte, bit, width, value) => {
        value &= (1 << width) - 1;
        for (let b = 0; b < width; b++) if (value & (1 << b)) data[byte + ((bit + b) >> 3)] |= 1 << ((bit + b) & 7);
    };
    for (let p = 0; p < 384; p++) {
        const sample = start + (p + (p >= 100 ? lost : 0)) * spp, base = p * 1024 + 16;
        view.setUint32(p * 1024, sample >>> 0, true);
        for (let n = 0; n < spp; n++) for (let iq = 0; iq < 2; iq++) {
            const angle = (sample + n) * .1 - iq * Math.PI / 2;
            if (spp === 252) view.setInt16(base + n * 4 + iq * 2, Math.round(1000 * Math.cos(angle)), true);
            else if (spp === 336) putBits(base, (n * 2 + iq) * 12, 12, Math.round(250 * Math.cos(angle)));
            else if (spp === 384) putBits(base + Math.floor(n / 64) * 164, ((n % 64) * 2 + iq) * 10, 10, Math.round(100 * Math.cos(angle)));
            else view.setInt8(base + n * 2 + iq, Math.round(30 * Math.cos(angle)));
        }
    }
    return data;
}

test('Mitgelieferter OpenRSP-Kern und Firmware stimmen mit dem Buildmanifest ueberein', () => {
    for (const line of read('SHA256SUMS').toString().trim().split('\n')) {
        const [hash, name] = line.split(/\s+/);
        assert.equal(createHash('sha256').update(read(name)).digest('hex'), hash, name);
    }
});
test('Echter WASM-Kern verarbeitet alle Formate, Dezimation und Tuner ohne verlorene Bloecke', async () => {
    const { module: m, call } = await core();
    for (const [rate, spp, factor] of [[1024000,336,2],[2048000,336,1],[2400000,336,1],[4000000,252,1],[6000000,252,1],[8000000,336,1],[9000000,384,1],[10000000,504,1]]) {
        for (const tuner of [1,2]) {
            assert.equal(await call('rsp_start', [rate,99500000,tuner,0,3,40,0,0,0,0,0,0]), 0, m.UTF8ToString(m._rsp_error()));
            for (let block = 0; block < 2; block++) {
                const bytes = packets(spp, block * 384 * spp);
                m.HEAPU8.set(bytes, m._rsp_input());
                const count = await call('rsp_process', [bytes.length]);
                assert.equal(count, 384 * spp / factor, `${rate}/${tuner}`);
                assert.equal(m._rsp_gaps(), 0, `${rate}/${tuner}`);
                const values = m.HEAPF32.slice(m._rsp_i()/4, m._rsp_i()/4 + count);
                assert.ok(values.every(x => Number.isFinite(x) && Math.abs(x) <= 1));
                assert.ok(values.some(x => Math.abs(x) > .01));
                if (spp === 252 || spp === 336) assert.ok(values.some(x => !Number.isInteger(x * 128)), 'Keine Reduktion auf RTL-SDR-8-Bit-Aufloesung');
            }
        }
    }
    assert.equal(await call('rsp_start',[2048000,99500000,1,0,3,40,0,0,0,0,0,0]),0);
    m.HEAPU8.set(packets(336,0,1),m._rsp_input());
    assert.ok(await call('rsp_process',[384*1024]) > 0);
    assert.ok(m._rsp_gaps() > 0, 'Fehlendes Paket erkannt');
    assert.equal(await call('rsp_process',[1]),-1);
    await call('rsp_stop');
    assert.equal(await call('rsp_process',[32*1024]),-1);
});
test('WASM lehnt falsche Tuner-/Antennen-/Gain-Konfigurationen vor USB-Schreibzugriff ab', async () => {
    const { module: m, controls, call } = await core();
    for (const [tuner,antenna,bias,gr] of [[3,0,0,40],[2,1,0,40],[1,1,0,40],[1,0,1,40],[1,0,0,99]]) {
        assert.notEqual(await call('rsp_start',[2048000,99500000,tuner,antenna,3,gr,0,0,bias,0,0,0]),0);
        assert.match(m.UTF8ToString(m._rsp_error()),/Invalid/);
    }
    assert.equal(controls.length,0);
});


test('WASM-Regelung und Tuner-1-Hi-Z starten mit gueltigen Einstellungen', async () => {
    const {module:m,call}=await core();
    assert.equal(await call('rsp_start',[2048000,7100000,1,1,3,40,1,0,0,1,1,1]),0);
    for(let block=0;block<3;block++) {
        m.HEAPU8.set(packets(336,block*384*336),m._rsp_input());
        assert.equal(await call('rsp_process',[384*1024]),384*336);
    }
    assert.equal(m.usb.error,'');assert.equal(m._rsp_gaps(),0);
    await call('rsp_stop');
});
