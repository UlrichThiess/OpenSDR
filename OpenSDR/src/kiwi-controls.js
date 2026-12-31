import { kiwiDefaults, kiwiFm, KIWI_MODES } from './kiwi-profiles.js';
import { t, locale } from './i18n.js';

export function initKiwiControls({ $, state, profiles, selected, client }) {
    const panel = $('kiwi-controls');
    const fields = Object.keys(kiwiDefaults).map(key => [key, $('kiwi-' + key)]);
    const profile = url => profiles[url]?.[state.mode] ?? kiwiDefaults;
    const format = new Intl.NumberFormat(locale);
    function refresh() {
        const url = selected()?.url;
        panel.hidden = !url || !KIWI_MODES.includes(state.mode);
        if (panel.hidden) return;
        const settings = profile(url), fm = kiwiFm(state);
        const units = { gain: ' dB', threshold: ' dBm', slope: ' dB', decay: ' ms', squelch: fm ? '' : ' dB' };
        for (const [key, field] of fields) {
            if (['blanker','notch','reduction','squelch','compression'].includes(key)) {
                field.closest('.control-stack, .control-row').hidden = state.mode==='DRM';
            }
            if (key === 'squelch') field.max = fm ? '99' : '40';
            if (field.type === 'checkbox') field.checked = settings[key];
            else field.value = String(settings[key]);
            if (field.type === 'range') {
                const value = Number(field.value);
                const label = key === 'squelch' && !value ? t('Aus') : format.format(value) + units[key];
                $(field.id + '-output').textContent = label;
                field.setAttribute('aria-valuetext', label);
            }
            if (key === 'gain' || ['threshold', 'slope', 'decay', 'hang'].includes(key)) {
                field.closest('.control-stack, .control-row').hidden = key === 'gain' ? settings.agc : !settings.agc;
            }
        }
    }
    for (const [key, field] of fields) {
        field.addEventListener(field.type === 'range' ? 'input' : 'change', () => {
            const url = selected()?.url;
            if (!url || panel.hidden) return;
            const value = field.type === 'checkbox' ? field.checked : Number(field.value);
            (profiles[url] ??= {})[state.mode] = { ...profile(url), [key]: value };
            refresh();
            client()?.applyProfile();
        });
    }
    return { refresh, profile, remove(url) { delete profiles[url]; } };
}
