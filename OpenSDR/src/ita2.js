// ITA2, erstes Nutzbit ist das niederwertigste Bit. WRU, Klingel und NUL
// erzeugen keinen Text. Ein Fernschreiber sendet oft CR CR LF.
const letters = '\0E\nA SIU\rDRJNFCKTZLWHYPQOBG\0MXV\0';
const figures = [ '', '3', '\n', '-', ' ', "'", '8', '7', '\r', '', '4', '', ',', '!', ':', '(',
    '5', '+', ')', '2', '£', '6', '0', '1', '9', '?', '&', '', '.', '/', '=', '' ];
export class Ita2 {
    constructor() { this.figures = this.cr = false; }
    read(code) {
        if (code === 31 || code === 27) { this.figures = code === 27; return ''; }
        if (code === 8) { this.cr = true; return ''; }
        const char = (this.figures ? figures : letters)[code];
        if (!char || char === '\0') return '';
        const prefix = this.cr && char !== '\n' ? '\n' : '';
        this.cr = false;
        return prefix + char;
    }
}
