const key = 'websdr-layout-v2';
const initial = { main: ['tuning', 'spectrum', 'waterfall', 'rds', 'presets', 'controls'], side: ['stations'], bottom: [], width: 340 };
const definitions = { tuning: ['.tuning-card', 'Abstimmung'], spectrum: ['.spectrum-card', 'Spektrum'], waterfall: ['.waterfall-card', 'Wasserfall'], controls: ['.controls-card', 'Empfänger'], rds: ['.rds-card', 'RDS'], presets: ['.presets-card', 'Frequenzen'], stations: ['.stations-card', 'Senderliste'] };

export function initLayout() {
    const main = document.querySelector('main');
    const layout = document.createElement('div'); layout.className = 'dock-layout';
    const zones = {};
    for (const zone of ['main', 'side', 'bottom']) {
        zones[zone] = document.createElement('div');
        zones[zone].className = `dock-zone dock-${zone}`; zones[zone].dataset.zone = zone;
        zones[zone].setAttribute('aria-label', { main: 'Hauptbereich', side: 'Rechter Bereich', bottom: 'Unten: volle Breite' }[zone]);
    }
    const splitter = document.createElement('div'); splitter.className = 'dock-splitter';
    splitter.tabIndex = 0; splitter.setAttribute('role', 'separator'); splitter.setAttribute('aria-orientation', 'vertical');
    splitter.setAttribute('aria-label', 'Breite des rechten Bereichs');
    const panels = {};
    for (const [id, [selector, name]] of Object.entries(definitions)) {
        const content = document.querySelector(selector);
        const panel = document.createElement('section'); panel.className = 'dock-panel'; panel.dataset.panel = id;
        const bar = document.createElement('div'); bar.className = 'panel-bar';
        const grip = document.createElement('button'); grip.type = 'button'; grip.draggable = false; grip.className = 'panel-grip';
        grip.textContent = `⠿ ${name}`; grip.title = `${name} am Griff verschieben`; grip.setAttribute('aria-label', `${name} verschieben`);
        const location = document.createElement('select'); location.setAttribute('aria-label', `${name}: Bereich`);
        location.add(new Option('Hauptbereich', 'main')); location.add(new Option('Rechts', 'side')); location.add(new Option('Unten · breit', 'bottom'));
        location.addEventListener('change', () => { zones[location.value].append(panel); save(); });
        bar.append(grip, location);
        for (const [label, delta, text] of [['nach oben', -1, '↑'], ['nach unten', 1, '↓']]) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = text;
            button.setAttribute('aria-label', `${name} ${label}`);
            button.addEventListener('click', () => {
                const sibling = delta < 0 ? panel.previousElementSibling : panel.nextElementSibling;
                if (sibling) { if (delta < 0) sibling.before(panel); else sibling.after(panel); save(); }
            });
            bar.append(button);
        }
        let drag = null;
        const finishDrag = (event, cancel = false) => {
            if (!drag) return;
            if (drag.active && !cancel) {
                const target = document.elementFromPoint(event.clientX, event.clientY);
                const zone = target?.closest('.dock-zone');
                const sibling = target?.closest('.dock-panel');
                if (zone && layout.contains(zone) && sibling !== panel) {
                    const rect = sibling?.getBoundingClientRect();
                    zone.insertBefore(panel, sibling ? (event.clientY < rect.top + rect.height / 2 ? sibling : sibling.nextSibling) : null);
                }
            }
            drag = null; layout.classList.remove('dragging'); panel.classList.remove('moving');
            Object.values(zones).forEach((z) => z.classList.remove('drop-target'));
            if (grip.hasPointerCapture(event.pointerId)) grip.releasePointerCapture(event.pointerId);
            save();
        };
        grip.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            drag = { x: event.clientX, y: event.clientY, active: false }; grip.setPointerCapture(event.pointerId);
        });
        grip.addEventListener('pointermove', (event) => {
            if (!drag) return;
            if (!drag.active && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
            drag.active = true; layout.classList.add('dragging'); panel.classList.add('moving');
            const zone = document.elementFromPoint(event.clientX, event.clientY)?.closest('.dock-zone');
            Object.values(zones).forEach((z) => z.classList.toggle('drop-target', z === zone));
            if (window.innerWidth <= 900) {
                if (event.clientY > window.innerHeight - 60) window.scrollBy(0, 24);
                if (event.clientY < 60) window.scrollBy(0, -24);
            }
            if (zone) {
                const rect = zone.getBoundingClientRect();
                if (event.clientY < rect.top + 40) zone.scrollTop -= 18;
                if (event.clientY > rect.bottom - 40) zone.scrollTop += 18;
            }
        });
        grip.addEventListener('pointerup', (event) => finishDrag(event));
        grip.addEventListener('pointercancel', (event) => finishDrag(event, true));
        grip.addEventListener('lostpointercapture', (event) => finishDrag(event, true));
        panel.append(bar, content); panels[id] = panel;
    }
    main.querySelector('.workspace').remove();
    const toolbar = document.createElement('div'); toolbar.className = 'layout-toolbar';
    const hint = document.createElement('span'); hint.textContent = 'Am Griff verschieben · Unten über die volle Breite andocken · Rechte Trennlinie: Breite';
    const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = 'Layout zurücksetzen';
    toolbar.append(hint, reset); main.append(toolbar, layout);
    layout.append(zones.main, splitter, zones.side, zones.bottom);
    let width = 340;
    function setWidth(value) {
        width = Math.min(620, Math.max(260, value)); layout.style.setProperty('--side-width', `${width}px`);
        splitter.setAttribute('aria-valuemin', '260'); splitter.setAttribute('aria-valuemax', '620'); splitter.setAttribute('aria-valuenow', String(Math.round(width)));
    }
    function save() {
        for (const zone of ['main', 'side', 'bottom']) for (const panel of zones[zone].children) panel.querySelector('select').value = zone;
        layout.classList.toggle('has-side', !!zones.side.children.length);
        layout.classList.toggle('has-bottom', !!zones.bottom.children.length);
        try { localStorage.setItem(key, JSON.stringify({ width, main: [...zones.main.children].map((p) => p.dataset.panel), side: [...zones.side.children].map((p) => p.dataset.panel), bottom: [...zones.bottom.children].map((p) => p.dataset.panel) })); } catch {}
    }
    function restore(config) {
        const used = new Set();
        for (const zone of ['main', 'side', 'bottom']) for (const id of Array.isArray(config[zone]) ? config[zone] : []) {
            if (panels[id] && !used.has(id)) { zones[zone].append(panels[id]); used.add(id); }
        }
        for (const id of Object.keys(panels)) if (!used.has(id)) zones.main.append(panels[id]);
        setWidth(Number(config.width) || 340); save();
    }
    let config = initial; try { config = JSON.parse(localStorage.getItem(key)) || initial; } catch {}
    restore(config); reset.addEventListener('click', () => { restore(initial); Object.values(zones).forEach((zone) => { zone.scrollTop = 0; }); });
    const fitHeight = () => {
        const top = layout.getBoundingClientRect().top + window.scrollY;
        const footer = document.querySelector('footer').getBoundingClientRect().height;
        layout.style.setProperty('--work-height', `${Math.max(320, window.innerHeight - top - footer - 8)}px`);
    };
    const observer = new ResizeObserver(fitHeight);
    for (const element of [document.querySelector('.topbar'), document.querySelector('#message'), toolbar, document.querySelector('footer')]) observer.observe(element);
    window.addEventListener('resize', fitHeight); fitHeight();
    splitter.addEventListener('pointerdown', (event) => { splitter.setPointerCapture(event.pointerId); splitter.classList.add('resizing'); });
    splitter.addEventListener('pointermove', (event) => { if (splitter.hasPointerCapture(event.pointerId)) setWidth(layout.getBoundingClientRect().right - event.clientX); });
    const endResize = () => { splitter.classList.remove('resizing'); save(); };
    splitter.addEventListener('pointerup', endResize); splitter.addEventListener('lostpointercapture', endResize);
    splitter.addEventListener('keydown', (event) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); setWidth(event.key === 'Home' ? 260 : event.key === 'End' ? 620 : width + (event.key === 'ArrowLeft' ? 20 : -20)); save(); } });
}
