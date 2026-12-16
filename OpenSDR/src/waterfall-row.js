// Nur einen kleinen Zeilenpuffer beschreiben; die Historie bleibt beim schnellen drawImage.
const empty = [12, 23, 36];
export class WaterfallRow {
    constructor(createCanvas = () => document.createElement('canvas')) { this.createCanvas = createCanvas; }
    paint(ctx, width, rows, colors, indexAt) {
        if (width <= 0 || rows <= 0) return;
        if (!this.canvas) { this.canvas = this.createCanvas(); this.context = this.canvas.getContext('2d'); }
        if (!this.image || this.image.width !== width) {
            this.canvas.width = width; this.canvas.height = 1;
            this.image = this.context.createImageData(width, 1);
        }
        const pixels = this.image.data;
        for (let x = 0; x < width; x++) {
            const index = indexAt(x), color = index === null ? empty : colors[index], offset = x * 4;
            pixels[offset] = color[0]; pixels[offset + 1] = color[1]; pixels[offset + 2] = color[2]; pixels[offset + 3] = 255;
        }
        this.context.putImageData(this.image, 0, 0);
        ctx.drawImage(this.canvas, 0, 0, width, 1, 0, 0, width, rows);
    }
}
