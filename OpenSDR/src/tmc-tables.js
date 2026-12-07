// Eine eindeutige Kombination aus ECC, Laendercode und Tabelle ist erforderlich.
// Ohne ECC bleibt eine einzige passende Tabelle eine vorlaeufige Zuordnung.
// RDS-Laendercodes E0-E4, nach redsea tables.cc (MIT), siehe Drittanbieterhinweise.
const countries = {
    224: 'DE DZ AD IL IT BE RU PS AL AT HU MT DE -- EG',
    225: 'GR CY SM CH JO FI LU BG DK GI IQ GB LY RO FR',
    226: 'MA CZ PL VA SK SY TN -- LI IS MC LT RS ES NO',
    227: 'ME IE TR MK -- -- -- NL LV LB AZ HR KZ SE BY',
    228: 'MD EE KG -- -- UA XK PT SI AM -- GE -- -- BA'
};
export const tmcCountries = [...new Set(Object.values(countries).flatMap(row => row.split(' ')).filter(code => code !== '--'))];

export function tmcCountry(service, data = globalThis.OpenSDRTmcData) {
    if (!service || service.encrypted) return '';
    const table = tmcLocationTable(service, data);
    if (table) return table.country;
    // Ohne ECC ist die vierstellige Laenderkennung allein mehrdeutig.
    const code = Number.isInteger(service.country) && service.country > 0 && service.country <= 15
        ? countries[service.ecc]?.split(' ')[service.country - 1] : '';
    return code && code !== '--' ? code : '';
}

export function tmcLocationTable(service, data = globalThis.OpenSDRTmcData) {
    if (!data || !service || service.encrypted) return null;
    const tables = data.tables || [data];
    const matches = tables.filter(table => table.countryCodes?.includes(service.country)
        && table.table === service.table && (service.ecc == null || service.ecc === table.ecc));
    return matches.length === 1 ? matches[0] : null;
}
