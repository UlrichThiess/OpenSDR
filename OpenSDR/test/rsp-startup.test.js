import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RspUsbTransport } from '../src/rsp-usb.js';

const root = new URL('../third_party/openrsp/', import.meta.url);
async function core() {
    const context = { require: createRequire(import.meta.url), __dirname: fileURLToPath(root), process, console,
        setTimeout, clearTimeout, TextDecoder, TextEncoder, performance, WebAssembly };
    vm.runInNewContext(readFileSync(new URL('openrsp.js', root), 'utf8'), context);
    return context.createOpenRsp({ wasmBinary: readFileSync(new URL('openrsp.wasm', root)) });
}
function fragments() {
    let position = 0;
    return length => {
        const offset = position % 1024, packet = Math.floor(position / 1024);
        const data = new Uint8Array(length + 1024), view = new DataView(data.buffer);
        for (let i = 0; i * 1024 + 4 <= data.length; i++) view.setUint32(i * 1024, ((packet + i) * 336) >>> 0, true);
        position += length;
        return new DataView(data.buffer, offset, length);
    };
}
test('Echter WASM-Start und Neustart vertragen Nullpakete, Fragmente und einen USB-Stall', async () => {
    for (const kind of ['empty', 'null', 'short', 'stall']) {
        const m = await core(), next = fragments();
        let reads = 0, cleared = 0;
        const device = {
            selectAlternateInterface: async () => {},
            controlTransferIn: async (_setup, length) => ({ status: 'ok', data: new DataView(new ArrayBuffer(length)) }),
            controlTransferOut: async (_setup, data) => ({ status: 'ok', bytesWritten: data.length }),
            close: async () => {},
            clearHalt: async (direction, endpoint) => { assert.equal(direction, 'in'); assert.equal(endpoint, 1); cleared++; },
            transferIn: async () => {
                const read = reads++;
                if (kind === 'null' && read < 3) return { status: 'ok', data: null };
                if (kind === 'stall' && !cleared) return { status: 'stall' };
                const length = kind === 'empty' && read < 3 ? 0
                    : kind === 'short' ? ([512, 8192, 32768, 32768][read] ?? 384 * 1024) : 384 * 1024;
                return { status: 'ok', data: next(length) };
            }
        };
        m.usb = new RspUsbTransport(device, m);
        const call = (name, args = []) => m.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
        for (let start = 0; start < 2; start++) {
            assert.equal(await call('rsp_start', [2048000, 99500000, 1, 0, 3, 40, 0, 0, 0, 0, 0, 0]), 0, kind + ': ' + m.UTF8ToString(m._rsp_error()));
            assert.equal(m.usb.error, '', kind);
            for (let i = 0; i < 2; i++) {
                const bytes = await m.usb.read(); m.HEAPU8.set(bytes, m._rsp_input());
                assert.equal(await call('rsp_process', [bytes.length]), bytes.length / 1024 * 336, kind);
                assert.equal(m._rsp_gaps(), 0, kind);
            }
            await call('rsp_stop');
        }
        assert.equal(cleared, kind === 'stall' ? 1 : 0);
    }
});
