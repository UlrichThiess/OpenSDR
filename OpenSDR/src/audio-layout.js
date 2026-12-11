// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function audioSplitRows(height, percentage) {
    const available = Math.max(0, height - 34);
    const preferred = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 50;
    const minimumScale = Math.min(1, available / 200);
    const spectrum = Math.max(100 * minimumScale, Math.min(available - 100 * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

