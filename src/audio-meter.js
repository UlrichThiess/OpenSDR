// Flacher Kreisbogen ueber die gesamte Breite, unabhaengig von der Fensterhoehe.
export function needleGeometry(width, height) {
    const halfSpan = Math.max(1, width / 2 - 14);
    const rise = Math.max(1, Math.min(40, height - 40, halfSpan / 2));
    const radius = (halfSpan ** 2 + rise ** 2) / (2 * rise);
    const halfAngle = Math.asin(halfSpan / radius);
    return {
        cx: width / 2, cy: radius + 20, radius,
        angle: db => -Math.PI / 2 + (Math.max(-60, Math.min(0, db)) + 30) / 30 * halfAngle
    };
}
