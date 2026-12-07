// RDS-Zeichensatz G0; ein Byte bleibt fuer RT+-Positionen genau ein Zeichen.
const extended = [...'áàéèíìóòúùÑÇŞβ¡Ĳâäêëîïôöûüñçşǧıĳªα©‰Ǧěňőπ€£$←↑→↓º¹²³±İńűµ¿÷°¼½¾§ÁÀÉÈÍÌÓÒÚÙŘČŠŽÐĿÂÄÊËÎÏÔÖÛÜřčšžđŀÃÅÆŒŷÝÕØÞŊŔĆŚŹŦðãåæœŵýõøþŋŕćśźŧ '];
const special = { 0x24: '¤', 0x5e: '―', 0x60: '‖', 0x7e: '¯' };
export const rdsCharacter = byte => byte >= 128 ? extended[byte - 128] || ' ' : special[byte] || (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ' ');

// Radiotext kommt segmentweise (2A: 4 Zeichen, 2B: 2 Zeichen).
// Erst ein lueckenlos empfangener Text gehoert in den Verlauf.
export class RdsRadioText {
    constructor() { this.reset(); }

    reset() {
        this.revision = (this.revision || 0) + 1;
        this.characters = Array(64).fill(null);
        this.flag = null;
        this.versionB = null;
    }

    receive(b, c, d) {
        const versionB = (b & 0x0800) !== 0, flag = (b >>> 4) & 1;
        const bytes = versionB ? [d >>> 8, d & 255] : [c >>> 8, c & 255, d >>> 8, d & 255];
        const position = (b & 15) * bytes.length;
        // Auch Sender ohne korrekt umgeschaltetes A/B-Flag sauber trennen.
        if (flag !== this.flag || versionB !== this.versionB || bytes.some((byte, index) => {
            const previous = this.characters[position + index];
            return previous !== null && previous !== byte;
        })) {
            if (this.flag !== null) this.revision++;
            this.characters = Array(versionB ? 32 : 64).fill(null);
            this.flag = flag;
            this.versionB = versionB;
        }
        this.characters.splice(position, bytes.length, ...bytes);
    }

    read() {
        const terminator = this.characters.indexOf(13);
        const bytes = terminator < 0 ? this.characters : this.characters.slice(0, terminator);
        return {
            text: bytes.map(rdsCharacter).join('').trim(),
            textComplete: this.flag !== null && bytes.every(byte => byte !== null)
        };
    }

    slice(start, length) {
        const terminator = this.characters.indexOf(13);
        const size = terminator < 0 ? this.characters.length : terminator;
        if (!this.read().textComplete || start < 0 || length < 1 || start + length > size) return '';
        return this.characters.slice(start, start + length).map(rdsCharacter).join('').trim();
    }
}
