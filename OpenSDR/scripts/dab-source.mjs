// Minimale, gepruefte Integrationspunkte; die upstream-Datei bleibt unveraendert.
export function composeDabSource(decoder, modules, adapter) {
    function replace(needle, replacement, expected = 1) {
        if (decoder.split(needle).length - 1 !== expected) throw new Error(`DAB integration anchor changed: ${needle}`);
        decoder = decoder.replaceAll(needle, replacement);
    }
    replace('[this.sel, this.spi]', '[this.sel, this.spi, ...(this.tpegStates?.values() || [])]', 3);
    replace('const need = new Uint8Array(DAB_L);', 'this.tpegPrepare?.();\n    const need = new Uint8Array(DAB_L);');
    replace('if (this.sel) res.audio = this.audio(res.soft, this.sel, pre);',
        'if (this.sel) res.audio = this.audio(res.soft, this.sel, pre);\n    this.tpegDecode?.(res.soft, pre);');
    return [decoder, ...modules.map(source => source.replace(/^import .*;\n/gm, '').replace(/^export /gm, '')), adapter].join('\n');
}
