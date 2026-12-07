// Radiotext kommt segmentweise (2A: 4 Zeichen, 2B: 2 Zeichen).
// Erst ein lueckenlos empfangener Text gehoert in den Verlauf.
export class RdsRadioText {
    constructor() { this.reset(); }

    reset() {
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
            text: bytes.map(byte => byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ' ').join('').trim(),
            textComplete: this.flag !== null && bytes.every(byte => byte !== null)
        };
    }
}
