import packageInfo from '../package.json' with { type: 'json' };

export const APP_VERSION = packageInfo.version;
export const RELEASES_URL = 'https://github.com/UlrichThiess/OpenSDR/releases';
export const RELEASE_API = 'https://api.github.com/repos/UlrichThiess/OpenSDR/releases/latest';
export function versionUrl(version) {
    return version.split('.').length === 4
        ? 'https://github.com/UlrichThiess/OpenSDR/tree/develop' : `${RELEASES_URL}/tag/v${version}`;
}
export const APP_VERSION_URL = versionUrl(APP_VERSION);

// Zwei-/dreistellige Releases und vierstellige Zwischenstaende numerisch vergleichen.
export function versionParts(value) {
    if (typeof value !== 'string' || !/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*)){0,2}$/.test(value)) return null;
    const parts = value.replace(/^v/, '').split('.').map(Number);
    if (!parts.every(Number.isSafeInteger)) return null;
    return parts.length === 2 ? [...parts, 0] : parts;
}

export function compareVersions(left, right) {
    const a = versionParts(left), b = versionParts(right);
    if (!a || !b) throw new Error('Invalid release version');
    for (let index = 0; index < 4; index++) {
        if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) > (b[index] ?? 0) ? 1 : -1;
    }
    return 0;
}

export async function checkForUpdate({ fetchImpl = globalThis.fetch, currentVersion = APP_VERSION, timeoutMs = 6000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetchImpl(RELEASE_API, {
            signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
            cache: 'no-cache', headers: { Accept: 'application/vnd.github+json' }
        });
        if (response.status === 404) return { status: 'unreleased' };
        if (!response.ok) return { status: 'unavailable' };
        const release = await response.json();
        if (!release || release.draft !== false || release.prerelease !== false ||
            !release.published_at || versionParts(release.tag_name)?.length !== 3) return { status: 'unavailable' };
        const order = compareVersions(release.tag_name, currentVersion);
        return {
            status: order > 0 ? 'available' : order === 0 ? 'current' : 'ahead',
            version: versionParts(release.tag_name).join('.'),
            // Keine fremde URL aus einer API-Antwort in die Oberflaeche uebernehmen.
            url: `${RELEASES_URL}/tag/${release.tag_name}`
        };
    } catch {
        // Offline, Zeitlimit und API-Limit beeinflussen den Empfang nicht.
        return { status: 'unavailable' };
    } finally {
        clearTimeout(timer);
    }
}
