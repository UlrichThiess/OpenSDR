// Kleiner Renderer fuer unsere festen Lizenzhinweise, ohne Laufzeit-Abhaengigkeit.
export const escapeHtml = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function inline(text) {
    return escapeHtml(text)
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|[A-Za-z0-9_./-]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}
export function licenseMarkdown(markdown) {
    const lines = markdown.split(/\r?\n/), out = [];
    for (let i = 0; i < lines.length;) {
        const line = lines[i];
        if (!line.trim()) { i++; continue; }
        const heading = /^(#{1,3}) (.*)$/.exec(line);
        if (heading) { const level = heading[1].length; out.push(`<h${level}>${inline(heading[2])}</h${level}>`); i++; continue; }
        if (line.startsWith('|') && /^\|[\s:|-]+\|$/.test(lines[i + 1] || '')) {
            const cells = row => row.split('|').slice(1, -1).map(cell => cell.trim());
            out.push('<div class="table-scroll"><table><thead><tr>' + cells(line).map(cell => `<th>${inline(cell)}</th>`).join('') + '</tr></thead><tbody>'); i += 2;
            while (lines[i]?.startsWith('|')) { out.push('<tr>' + cells(lines[i++]).map(cell => `<td>${inline(cell)}</td>`).join('') + '</tr>'); }
            out.push('</tbody></table></div>'); continue;
        }
        if (line.startsWith('- ')) {
            out.push('<ul>'); while (lines[i]?.startsWith('- ')) out.push(`<li>${inline(lines[i++].slice(2))}</li>`); out.push('</ul>'); continue;
        }
        const paragraph = [];
        while (i < lines.length && lines[i].trim() && !/^(#{1,3} |\||- )/.test(lines[i])) paragraph.push(lines[i++]);
        // Einzelne nichttabellarische |-Zeile ebenfalls als Text behandeln.
        if (!paragraph.length) paragraph.push(lines[i++]);
        out.push(`<p>${inline(paragraph.join(' '))}</p>`);
    }
    return out.join('\n');
}
export function licensePage(notices, texts) {
    return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>OpenSDR · Lizenzen und Quellen</title>
<style>
:root { color-scheme: dark; font: 16px/1.65 system-ui, sans-serif; background: #0c1724; color: #d7e8f1; }
body { max-width: 1000px; margin: auto; padding: 24px; } a { color: #69e9d8; } h1,h2,h3 { line-height: 1.3; } h2 { margin-top: 2em; }
code { overflow-wrap: anywhere; color: #b7ebe1; } .table-scroll { overflow-x: auto; } table { border-collapse: collapse; width: 100%; } td,th { padding: 12px; border: 1px solid #37485c; text-align: left; vertical-align: top; }
details { margin: 16px 0; border: 1px solid #37485c; border-radius: 6px; padding: 14px; } summary { cursor: pointer; font-weight: 700; } pre { white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.5 ui-monospace, monospace; }
nav { display: flex; flex-wrap: wrap; gap: 20px; margin-bottom: 24px; } li { margin-bottom: 10px; }
</style></head><body><nav><a href="./index.html">OpenSDR</a><a href="https://opensdr.io" target="_blank" rel="noopener">opensdr.io</a><a href="https://github.com/UlrichThiess/opensdr" target="_blank" rel="noopener">Vollständiger Quellcode</a></nav><main>
${licenseMarkdown(notices)}
<h2>Vollständige Lizenztexte</h2>
${texts.map(([title, text]) => `<details><summary>${escapeHtml(title)}</summary><pre>${escapeHtml(text)}</pre></details>`).join('\n')}
</main></body></html>\n`;
}
