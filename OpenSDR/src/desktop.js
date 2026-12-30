import { language } from './i18n.js';
import { connectFocusFrame, focusConnected } from './focus-extension.js';
import { readLocal, writeLocal } from './settings-storage.js';
import { joinWorkspace, workspaceOn } from './workspace.js';

const storageKey = 'opensdr-desktop-v1';
const blocked = {
    de:'Fenster konnte nicht geöffnet werden. Pop-ups für OpenSDR erlauben und die Kopfzeile erneut aus dem Tab ziehen.',
    en:'Could not open the window. Allow pop-ups for OpenSDR and drag the title bar out of the tab again.',
    fr:'Ouverture impossible. Autoriser les fenêtres contextuelles pour OpenSDR et faire glisser la barre de titre hors de l’onglet.',
    it:'Apertura non riuscita. Consentire i popup per OpenSDR e trascinare di nuovo la barra del titolo fuori dalla scheda.',
    es:'No se pudo abrir la ventana. Permitir las ventanas emergentes para OpenSDR y arrastrar la barra de título fuera de la pestaña.',
    nl:'Venster openen mislukt. Pop-ups toestaan voor OpenSDR en de titelbalk opnieuw uit het tabblad slepen.',
    pl:'Nie udało się otworzyć okna. Należy zezwolić na wyskakujące okna OpenSDR i ponownie przeciągnąć pasek tytułu poza kartę.',
    pt:'Não foi possível abrir a janela. Permitir pop-ups para o OpenSDR e arrastar de novo a barra de título para fora do separador.'
};

const retryHint = {
    de:'Separates Fenster über ↗ öffnen. Für die automatische Wiederherstellung Pop-ups für OpenSDR erlauben.',
    en:'Use ↗ to open a separate window. Allow pop-ups for OpenSDR to restore windows automatically.',
    fr:'Ouvrir une fenêtre séparée avec ↗. Pour la restauration automatique, autoriser les fenêtres contextuelles pour OpenSDR.',
    it:'Aprire una finestra separata con ↗. Per il ripristino automatico consentire i popup di OpenSDR.',
    es:'Abrir una ventana independiente con ↗. Para la restauración automática, permitir ventanas emergentes para OpenSDR.',
    nl:'Een apart venster openen met ↗. Voor automatisch herstel pop-ups voor OpenSDR toestaan.',
    pl:'Otwieranie osobnego okna za pomocą ↗. Automatyczne przywracanie wymaga zezwolenia na wyskakujące okna OpenSDR.',
    pt:'Abrir uma janela separada com ↗. Para a restauração automática, permitir pop-ups para o OpenSDR.'
};

export function detachAtPointer(event, win = window) {
    if (event.pointerType==='touch') return false;
    return event.clientX<0 || event.clientY<0 || event.clientX>=win.innerWidth || event.clientY>=win.innerHeight;
}

// Mit der Zielbreite messen, bevor der Browser das Fenster oeffnet. Die CSS-Regeln
// blenden auch eingeklappte Inhalte nur fuer diese synchrone Messung ein.
function contentHeight(node, width, minimum) {
    const list = node.querySelector('.station-list, #ft8-text, #rtty-text, #stanag-text, #navtex-text, #aprs-list, #cw-text');
    const scrollTop = list?.scrollTop;
    node.style.setProperty('--desktop-width', width+'px');
    node.classList.add('desktop-sizing');
    try {
        // Auch die noch nicht sichtbaren Zeilen einer scrollbaren Liste zaehlen.
        const overflow = list ? Math.max(0, list.scrollHeight-list.clientHeight) : 0;
        const height = node.scrollHeight + overflow;
        if (height>0) return Math.max(height, node.classList.contains('fixed-content') ? 0 : minimum);
    } finally {
        node.classList.remove('desktop-sizing');
        node.style.removeProperty('--desktop-width');
        if (list && list.scrollTop!==scrollTop) list.scrollTop = scrollTop;
    }
}

// Beim Ueberqueren einer Monitorgrenze meldet der Browser kurz noch den alten
// Bildschirm. Dessen Grenzen duerfen den Mauszeiger nicht dort festhalten.
function workArea(screen, pointer) {
    if (!(screen?.availHeight>0)) return null;
    const top = screen.availTop || 0, left = screen.availLeft || 0;
    const outside = (point, start, available, full = available) =>
        point<start-(full-available) || point>=start+full;
    if (pointer && (outside(pointer.screenX,left,screen.availWidth,screen.width) ||
        outside(pointer.screenY,top,screen.availHeight,screen.height))) return null;
    return { top, height:screen.availHeight, left, width:screen.availWidth };
}

function geometry(node, saved, { rect, minHeight = 0, grab, event, restore }) {
    const size = (n,min) => Math.round(Math.max(min, Math.min(n,8192)));
    const fallback = size(saved?.height ?? (rect?.height || 300),Math.max(minHeight,160));
    function measure(width, maxHeight, maxWidth, preferredHeight) {
        const image = node.querySelector('#sstv-image, #dvb-video-gl:not([hidden])') || node.querySelector('#dvb-video');
        if (image) width = Math.min(width,maxWidth);
        let height = contentHeight(node,width,minHeight) ?? fallback;
        // Kopfzeile, Bedienung und Rahmen mitmessen. Ein Zeilenumbruch nach
        // der Breitenkorrektur kann eine weitere Messung erfordern.
        if (image) {
            const ratio = image.hidden ? 4/3 : image.width/image.height;
            const target = Math.min(maxHeight,preferredHeight ?? height);
            for (let i=0; i<3 && Math.abs(target-height)>1; i++) {
                const next = Math.min(maxWidth,Math.max(280,Math.round(width+(target-height)*ratio)));
                if (next===width) break;
                width = next;
                height = contentHeight(node,width,minHeight) ?? fallback;
            }
        }
        return {width,height:Math.min(height,maxHeight)};
    }
    const area = workArea(window.screen);
    const stations = node.dataset.panel === 'stations';
    // Die Liste schon vor dem Laden von desktop.html in voller Hoehe
    // anfordern. Die Trefferzahl spielt dabei keine Rolle.
    const mapSize = node.id==='muf-dialog' && saved?.width && saved?.height ?
        {width:size(saved.width,320),height:size(saved.height,160)} : null;
    const {width,height} = restore || mapSize || (stations && area?.width ? {
        width:size(saved?.width ?? rect.width,280),
        height:area.height
    } : measure(size(Number.isFinite(saved?.width) ? saved.width : rect.width || 400,320),
        area ? Math.max(1,area.height-40) : 8192,area?.width || 8192));
    const x = Math.max(0,Math.min(grab?.offsetX ?? width/2,width-20));
    const y = Math.max(0,Math.min(grab?.offsetY ?? 16,48));
    // Die Browserleiste ist erst nach dem Oeffnen messbar. Negative Koordinaten
    // auf einem links oder oberhalb angeordneten Monitor bleiben erhalten.
    let pointer = event;
    let listHeight = height;
    function resizeList(child, width, targetHeight) {
        listHeight = targetHeight;
        if (child.outerWidth === width && child.outerHeight === targetHeight) return;
        try { child.resizeTo?.(width,targetHeight); } catch { /* Chrome begrenzt Bild-in-Bild. */ }
    }
    const position = (next, child, outerHeight) => {
        if (restore) return restore;
        if (next) pointer = next;
        const border = child?.outerWidth ? Math.max(0,Math.min(16,(child.outerWidth-child.innerWidth)/2)) : 0;
        const bar = child?.outerHeight ? Math.max(0,Math.min(160,child.outerHeight-child.innerHeight-border)) : 36;
        const bounds = workArea(child?.screen ?? window.screen,pointer);
        const left = Math.round((pointer.screenX ?? x)-x-border);
        if (stations && bounds) {
            // Auch waehrend des Ziehens an den neuen Monitor anpassen.
            if (child && bounds.height !== listHeight) resizeList(child,child.outerWidth,bounds.height);
            return {left,top:bounds.top};
        }
        const top = Math.round((pointer.screenY ?? y+bar)-y-bar);
        const total = outerHeight || child?.outerHeight || height+40;
        return {left, top:bounds ? Math.max(bounds.top, Math.min(top,bounds.top+bounds.height-total)) : top};
    };
    function fit(child, pip, live, byHeight, dragging) {
        const frame = Math.max(0,child.outerHeight-child.innerHeight);
        const sides = Math.max(0,child.outerWidth-child.innerWidth);
        const bounds = workArea(child.screen ?? window.screen);
        if (stations && bounds?.width) {
            if (dragging && !workArea(child.screen ?? window.screen,pointer)) return;
            const width = Math.min(child.outerWidth || child.innerWidth,bounds.width);
            const left = Math.max(bounds.left,Math.min(child.screenX,bounds.left+bounds.width-width));
            if (!pip && !dragging) place(child,{left,top:bounds.top});
            resizeList(child,width,bounds.height);
            return;
        }
        if (mapSize) return;
        const actual = measure(child.innerWidth,Math.max(1,(bounds?.height || 8192)-frame),
            Math.max(1,(bounds?.width || 8192)-sides),byHeight ? child.innerHeight : undefined);
        const w = actual.width+sides, h = actual.height+frame;
        if (child.outerWidth && child.outerHeight && (Math.abs(child.outerWidth-w)>1 || Math.abs(child.outerHeight-h)>1)) {
            try { child.resizeTo?.(w,h); } catch { /* Der Browser kann die Groesse begrenzen. */ }
        }
        if (pip) return;
        if (!live && !restore) place(child,position(null,child,h));
        else if (bounds) {
            const top = Math.max(bounds.top,Math.min(child.screenY,bounds.top+bounds.height-h));
            const left = bounds.width ? Math.max(bounds.left,Math.min(child.screenX,bounds.left+bounds.width-w)) : child.screenX;
            if (top!==child.screenY || left!==child.screenX) place(child,{left,top});
        }
    }
    return {width,height,position,fit};
}

// Die Kopfzeile wechselt das Dokument. Deshalb die Erfassung zuvor auf ein
// festes Element im Haupttab uebertragen und auch im neuen Fenster zuhoeren.
function followPointer(event, position, cancel) {
    const id = event.pointerId;
    const source = document.body;
    const cleanup = [];
    let stopped = false, x = event.screenX, y = event.screenY;
    try { source.setPointerCapture(id); } catch { /* Erfassung bereits verloren. */ }
    function listen(target, type, fn) {
        target.addEventListener(type,fn,true);
        cleanup.push(()=>target.removeEventListener(type,fn,true));
    }
    function stop() {
        if (stopped) return;
        stopped = true;
        for (const remove of cleanup.splice(0)) remove();
        if (source.hasPointerCapture?.(id)) source.releasePointerCapture(id);
    }
    function start(child, dropped) {
        if (stopped) return;
        // Nach dem Laden von desktop.html die Listener am neuen Dokument anmelden.
        for (const remove of cleanup.splice(0)) remove();
        const finish = () => { stop(); dropped(); };
        const move = next => {
            if (next.pointerId!==id) return;
            if (!(next.buttons & 1)) return finish();
            // Eine Fensterverschiebung kann selbst wieder Mausereignisse ausloesen.
            if (next.screenX===x && next.screenY===y) return;
            x = next.screenX; y = next.screenY;
            place(child,position(next,child));
        };
        const release = next => {
            if ((next.pointerId!==undefined && next.pointerId!==id) || next.button!==0) return;
            stop();
            if (Number.isFinite(next.screenX) && Number.isFinite(next.screenY)) place(child,position(next,child));
            dropped();
        };
        const escape = next => {
            if (next.key!=='Escape') return;
            next.preventDefault();
            next.stopPropagation?.();
            stop();
            cancel();
        };
        for (const target of [window,child]) {
            listen(target,'pointermove',move);
            listen(target,'pointerup',release);
            listen(target,'mouseup',release);
            // Beim Fensterwechsel kann Chrome die Erfassung ohne pointerup beenden.
            listen(target,'pointercancel',next=>{ if (next.pointerId===id) finish(); });
            listen(target,'pointerdown',finish);
            listen(target,'keydown',escape);
        }
        listen(child,'blur',finish);
    }
    return {start,stop,get active() { return !stopped; }};
}

function place(child, {left,top}) {
    try {
        if (!child.closed) child.moveTo?.(left,top);
    } catch { /* Der Browser kann die Bewegung eines Pop-ups begrenzen. */ }
}

// Eigene, gleichurspruengliche Fensterseite fuer die Chrome-Erweiterung.
// Nur das soeben geoeffnete Fenster darf seine Bereitschaft melden.
function desktopReady(child) {
    return new Promise((resolve,reject)=>{
        function finish(ok) {
            clearTimeout(timer);
            window.removeEventListener('message',ready);
            if (ok) resolve();
            else reject(Error('desktop'));
        }
        function ready(event) {
            if (event.source===child && event.origin===window.location.origin && event.data==='opensdr-desktop-ready') finish(true);
        }
        const timer = setTimeout(()=>finish(false),5000);
        window.addEventListener('message',ready);
    });
}

// Beim Wechsel zwischen Browserfenstern fehlt bisweilen das erste pointerover.
// Nur einmal je Eintritt anfordern, auch wenn der Browser den Fokus verweigert.
function wireWindowFocus(windows) {
    let hovered;
    // Beim Neuladen der Erweiterung verlieren auch laufende Empfaenger
    // ihre Inhaltsskripte. Die DOM-Markierung allein bleibt dabei erhalten.
    function connected(win) {
        const doc = win.document;
        const data = doc.documentElement?.dataset;
        if (data?.opensdrFocus !== 'extension') return false;
        if (!/^https?:/.test(win.location?.href)) return true;
        if (focusConnected(doc)) return true;
        // Bis 1.2.0 antwortet nur das Hauptfenster. Solange es die alte
        // Version bestaetigt, auch deren Popup-Markierung beibehalten.
        if (win !== window && !data.opensdrFocusCheck) {
            const main = window.document;
            if (main.documentElement.dataset?.opensdrFocus === 'extension' &&
                !main.documentElement.dataset.opensdrFocusCheck &&
                focusConnected(main)) return true;
        }
        // Nur einmal je abgerissener Verbindung, nie bei normalem Betrieb
        // ohne Erweiterung. Hauptfenster und Popups behalten ihren Inhalt.
        delete data.opensdrFocus;
        delete data.opensdrFocusCheck;
        connectFocusFrame(win);
        return false;
    }
    function leave(win) {
        if (win === hovered) hovered = null;
    }
    function activate(win) {
        if (win.document.hasFocus()) return;
        try { win.focus(); } catch { /* Der Browser entscheidet ueber den Fensterwechsel. */ }
    }
    function enter(event) {
        const win = event.currentTarget;
        if (!windows.size || !win || win === hovered || event.buttons || event.pointerType !== 'mouse') return;
        if (event.type === 'pointerover' && event.relatedTarget) return;
        hovered = win;
        // Bei verbundener Erweiterung den Fokus nur einmal anfordern.
        if (!connected(win)) activate(win);
    }
    // Nach Rueckkehr aus der Erweiterungsverwaltung alle bereits geoeffneten
    // Ansichten verbinden, bevor der Zeiger das naechste Fenster erreicht.
    function reconnect() {
        if (!windows.size) return;
        connected(window);
        for (const {child} of windows.values()) if (!child.closed) connected(child);
    }
    workspaceOn(window,'focus',reconnect);
    document.addEventListener('visibilitychange',()=>{
        if (!document.hidden) reconnect();
    });
    workspaceOn(window,'pointerover',enter,true);
    workspaceOn(window,'pointermove',enter,true);
    workspaceOn(window,'pointerout',event=>{
        if (!event.relatedTarget && event.pointerType==='mouse') leave(event.currentTarget);
    },true);
    workspaceOn(window,'keydown',event=>{
        // Ein echter Tastendruck kann den zuvor abgewiesenen Wechsel erlauben.
        const win = hovered;
        if (!win || win === event.currentTarget || win.closed || !event.isTrusted ||
            event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        // Die erste Navigationstaste wurde noch an das bisherige Fenster geliefert.
        // Nur OpenSDR-Diagramme ansprechen, ohne Texteingaben oder Menues umzuleiten.
        if (event.target?.isContentEditable || event.target?.closest?.('input, textarea, select, [role="textbox"]')) return;
        const overlay = 'dialog[open]:not(.muf-dialog), .plot-menu:not([hidden]), #band-picker:not([hidden]), #settings-menu:not([hidden])';
        if (win.document.querySelector(overlay) || event.currentTarget.document.querySelector(overlay)) return;
        if (!event.repeat) activate(win);
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','=','-'].includes(event.key)) return;
        const target = win.document.querySelector('#spectrum:hover, #waterfall:hover, .muf-view:hover canvas[tabindex]');
        if (!target) return;
        target.focus({preventScroll:true});
        const key = new win.KeyboardEvent('keydown',{key:event.key,code:event.code,shiftKey:event.shiftKey,
            repeat:event.repeat,bubbles:true,cancelable:true});
        if (!target.dispatchEvent(key)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    },true);
    return leave;
}

// Ein leeres Fenster derselben Herkunft erhaelt nur die vorhandene Ansicht.
// Keine zweite App starten, keine Audio-, USB- oder Decoderinstanzen kopieren.
export function createDesktop({ report, canSave }) {
    const windows = new Map(), pending = new Map();
    const dockTimers = new Map(), channels = new Map(), retries = new Map();
    const stored = readLocal(storageKey);
    const sizes = Object.create(null);
    const save = () => { if (canSave()) writeLocal(storageKey,sizes); };
    for (const [id,size] of Object.entries(stored || {})) {
        // 2.6.0.16 hat die gesamte Monitorbreite als Listenbreite gespeichert.
        if (id==='stations' && !size?.keepWidth) continue;
        if (!Number.isFinite(size?.width) || !Number.isFinite(size?.height)) continue;
        const entry = sizes[id] = {width:size.width,height:size.height};
        if (id==='stations') entry.keepWidth = true;
        // Aeltere Eintraege enthalten nur Abmessungen. Sie sollen kein Fenster oeffnen.
        if (/^opensdr-[a-z][a-z0-9]*-[a-z0-9-]{8,64}$/.test(size.target) &&
            size.target.startsWith('opensdr-'+id+'-') && [size.left,size.top].every(Number.isFinite) &&
            size.width >= 100 && size.height >= 80) {
            Object.assign(entry,{target:size.target,left:size.left,top:size.top,pip:size.pip===true});
        }
    }
    if (stored?.mapDetached === true) sizes.mapDetached = true;
    if (stored?.mapMaximized === true) sizes.mapMaximized = true;
    function mapChoices(values) {
        const result = {};
        for (const key of ['water','marine','cities','regions','stations','daylight','path','locators','dx','wspr','ft']) {
            if (typeof values?.[key] === 'boolean') result[key] = values[key];
        }
        if (Number.isInteger(values?.opacity) && values.opacity>=0 && values.opacity<=95) result.opacity=values.opacity;
        return result;
    }
    if (stored?.mapDetails) sizes.mapDetails = mapChoices(stored.mapDetails);
    if (['fof2','off'].includes(stored?.mapLayer)) sizes.mapLayer = stored.mapLayer;
    let pointer;
    workspaceOn(window,'pointermove',event=>{
        if (sizes.mapDetached && !windows.has('map') && event.pointerType==='mouse') {
            pointer = {screenX:event.screenX,screenY:event.screenY};
        }
    },true);
    const forgetFocus = wireWindowFocus(windows);
    let closing = false;
    function cancelDock(id) {
        clearTimeout(dockTimers.get(id));
        dockTimers.delete(id);
    }
    function forget(id) {
        cancelDock(id);
        const size = sizes[id];
        if (!size?.target || closing) return;
        sizes[id] = {width:size.width,height:size.height};
        if (id==='stations') sizes[id].keepWidth = true;
        save();
    }
    function clearRetry(id) {
        retries.get(id)?.remove();
        retries.delete(id);
    }
    function bindWindow(id,child,name) {
        if (!child.history || !/^https?:$/.test(window.location?.protocol)) return;
        child.name = name;
        child.history.replaceState(null,'','#'+name);
        windowStatus(id,name,'mounted');
    }
    // Nur die zu diesem Fenster gehoerende leere Browserhuelle abloesen.
    function windowStatus(id,name,status) {
        channels.get(id)?.close();
        channels.delete(id);
        if (!name || !window.BroadcastChannel) return;
        const channel = new window.BroadcastChannel(name);
        channels.set(id,channel);
        channel.onmessage = event=>{
            if (event.data==='restored') channel.postMessage(status);
        };
        channel.postMessage(status);
    }

    function cancelPending(id) {
        const token = pending.get(id);
        pending.delete(id);
        if (token?.child && !token.child.closed) token.child.close();
    }

    function dock(id, {close=true,keepWindow=false,preserve=false}={}) {
        cancelPending(id);
        const item = windows.get(id);
        if (!item) {
            if (!preserve && retries.has(id)) {
                clearRetry(id);
                windowStatus(id);
                forget(id);
            }
            return;
        }
        windows.delete(id);
        const {child,node,slot,changed,leave,remember,timer} = item;
        item.moving?.stop();
        forgetFocus(child);
        if (!windows.size) forgetFocus(window);
        clearInterval(timer);
        remember();
        windowStatus(id);
        if (!closing && !preserve) {
            // Beim Beenden kann das Popup sein pagehide zuerst erhalten.
            // Bis zur Entscheidung auch bei schnellem Start nicht erneut oeffnen.
            if (close) forget(id);
            else dockTimers.set(id,setTimeout(()=>forget(id),400));
        }
        leave(keepWindow);
        const modal = node.open;
        if (modal) node.close();
        slot.replaceWith(node);
        if (modal && (id!=='map' || close)) node.showModal();
        changed(false);
        if (close && !child.closed) child.close();
    }

    // Automatisches Ausblenden aendert den gespeicherten Fensterplatz nicht.
    function suspend(id) {
        dock(id,{preserve:true});
    }

    function mount(id,node,name,changed,child,pip,moving,fit,preferPip) {
        const doc = child.document;
        doc.documentElement.lang = document.documentElement.lang;
        const title = document.createElement('title');
        title.textContent = name+' · OpenSDR';
        doc.head.append(title);
        let frame, pendingStyles = 0, lastWidth, lastHeight;
        const scheduleFit = (live = false) => {
            if (!fit || pendingStyles || frame!=null || child.closed || windows.get(id)?.doc!==doc) return;
            frame = child.requestAnimationFrame?.(()=>{
                frame = null;
                if (child.closed || windows.get(id)?.doc!==doc || doc.fullscreenElement) return;
                const byHeight = live && child.innerWidth===lastWidth && child.innerHeight!==lastHeight;
                fit(child,pip,live,byHeight,moving?.active);
                lastWidth = child.innerWidth;
                lastHeight = child.innerHeight;
            });
        };
        for (const source of document.querySelectorAll('style:not(#startup-style), link[rel="stylesheet"]')) {
            const style = source.cloneNode(true);
            if (source.href) {
                style.href = source.href;
                pendingStyles++;
                const loaded = () => { pendingStyles--; scheduleFit(); };
                style.addEventListener('load',loaded,{once:true});
                style.addEventListener('error',loaded,{once:true});
            }
            doc.head.append(style);
        }
        doc.body.className = 'desktop-host';
        const slot = document.createElement('div');
        // Der unsichtbare Platz bleibt im gespeicherten Spaltenlayout erhalten.
        if (node.dataset.panel) {
            slot.className = 'dock-panel';
            slot.dataset.panel = id;
        }
        slot.hidden = true;
        const target = sizes[id]?.target || 'opensdr-'+id+'-'+(globalThis.crypto?.randomUUID?.() || Date.now().toString());
        const remember = () => {
            try {
                if (child.closed || child.innerWidth<100 || child.innerHeight<80) return;
                const current = {width:child.innerWidth,height:child.innerHeight,left:child.screenX,top:child.screenY,target,pip:preferPip};
                if (id==='stations') current.keepWidth = true;
                if (Object.keys(current).some(key=>current[key]!==sizes[id]?.[key])) {
                    sizes[id] = current;
                    save();
                }
            } catch { /* Fenster bereits geschlossen oder auf eine andere Seite gewechselt. */ }
        };
        const release = () => { if (windows.get(id)?.doc===doc) dock(id,{close:false}); };
        const leaveWorkspace = joinWorkspace(doc);
        let formats, controls;
        const refit = () => scheduleFit(true);
        const leave = keepWindow => {
            // Nur solange das Fenster OpenSDR zeigt, bleibt der Oeffner fuer window.focus() erhalten.
            if (!keepWindow && !pip && !child.closed && child.opener === window) child.opener = null;
            child.removeEventListener('pagehide',release);
            child.removeEventListener('contextmenu',contextMenu,true);
            formats?.disconnect();
            controls?.disconnect();
            child.removeEventListener('resize',remember);
            child.removeEventListener('resize',refit);
            doc.removeEventListener('fullscreenchange',refit);
            leaveWorkspace();
        };
        const timer = setInterval(()=>{
            if (child.closed) release();
            else remember();
        },1000);
        node.before(slot);
        windows.set(id,{child,doc,node,slot,changed,leave,remember,timer,moving,pip});
        cancelDock(id);
        clearRetry(id);
        const contextMenu = event=>event.preventDefault();
        child.addEventListener('pagehide',release,{once:true});
        child.addEventListener('contextmenu',contextMenu,true);
        child.addEventListener('resize',remember);
        const modal = node.open;
        if (modal) node.close();
        doc.body.append(node);
        remember();
        if (!pip) bindWindow(id,child,target);
        if (modal) node.showModal();
        changed(true);
        moving?.start(child,scheduleFit);
        scheduleFit();
        if (id==='video' || id==='sstv') {
            child.addEventListener('resize',refit);
            doc.addEventListener('fullscreenchange',refit);
            if (child.MutationObserver) {
                formats = new child.MutationObserver(refit);
                for (const canvas of node.querySelectorAll('canvas')) {
                    formats.observe(canvas,{attributeFilter:['width','height','hidden']});
                }
            }
            if (child.ResizeObserver) {
                controls = new child.ResizeObserver(refit);
                for (const row of node.querySelectorAll('.panel-bar, .sstv-readout')) controls.observe(row);
            }
        }
    }

    async function show(id,node,name,changed,options) {
        if (closing || node.hidden || windows.has(id) || pending.has(id)) return;
        const {event,restore} = options;
        const token = {};
        pending.set(id,token);
        let child, moving;
        try {
            const {width,height,position,fit} = geometry(node,sizes[id],options);
            const {left,top} = position(event);
            // Bild-in-Bild setzt eine aktuelle Benutzeraktion voraus. Beim
            // Programmstart kann stattdessen ein normales Popup geoeffnet werden.
            const preferPip = Boolean((restore?.pip ?? event?.shiftKey) && window.documentPictureInPicture);
            const pip = preferPip && (!restore || window.navigator?.userActivation?.isActive !== false)
                && window.documentPictureInPicture;
            if (!pip && (event?.buttons & 1)) moving = followPointer(event,position,()=>dock(id));
            // Beim Dateistart erbt nur about:blank den Ursprung des Hauptfensters.
            // Auch nach einem Neuladen der Erweiterung muss das neue Fenster
            // seinen eigenen Einstieg haben, wenn der Haupttab noch offen ist.
            const hosted = !pip && ['http:','https:'].includes(window.location?.protocol);
            // Direkt beim Grenzuebertritt oeffnen, solange die Mausgeste aktiv ist.
            child = pip ? await pip.requestWindow({width,height,preferInitialWindowPlacement:!restore}) :
                window.open(hosted ? 'desktop.html' : 'about:blank',restore?.target || '_blank',`popup=yes,width=${width},height=${height},left=${left},top=${top}`);
            if (!child || child.closed) throw Error('popup');
            if (hosted) {
                token.child = child;
                moving?.start(child,()=>{});
                await desktopReady(child);
                token.child = null;
            }
            if (child.closed || pending.get(id)!==token || node.hidden || (id==='map' && !node.open)) {
                moving?.stop();
                child.close();
                return;
            }
            if (!pip) place(child,position(null,child));
            // Auch nach Monitorwechsel die nutzbare Hoehe der Liste neu ermitteln.
            const resize = !restore || id==='sstv' || id==='video' || id==='stations';
            mount(id,node,name,changed,child,Boolean(pip),moving,resize ? fit : null,preferPip);
        } catch {
            moving?.stop();
            if (pending.get(id)!==token) { child?.close(); return; }
            if (windows.has(id)) dock(id,{preserve:!!restore});
            else child?.close();
            if (restore && !closing) {
                if (!retries.has(id)) {
                    const button = document.createElement('button');
                    button.className = 'icon-button';
                    button.type = 'button';
                    button.textContent = '↗';
                    button.dataset.help = retryHint[language] || retryHint.en;
                    windowStatus(id,restore.target,{blocked:button.dataset.help});
                    button.setAttribute('aria-label',button.dataset.help);
                    button.addEventListener('click',()=>show(id,node,name,changed,options));
                    node.querySelector(id==='map' ? '.kiwi-heading' : '.panel-bar').append(button);
                    retries.set(id,button);
                }
            } else if (!closing) report(blocked[language] || blocked.en);
        } finally {
            if (pending.get(id)===token) pending.delete(id);
        }
    }

    function open(id,node,name,event,rect,minHeight,changed,grab) {
        return show(id,node,name,changed,{event,rect,minHeight,grab});
    }

    function shouldRestore(id) {
        return !!sizes[id]?.target && !closing && !dockTimers.has(id);
    }
    function resume(id,node,name,changed) {
        if (!shouldRestore(id)) return;
        const previous = sizes[id];
        // Eine vom Browser wiederhergestellte, aber noch leere Huelle schliessen,
        // wenn das zugehoerige Panel erst beim Empfang sichtbar wird.
        if (node.hidden) {
            windowStatus(id,previous.target,'hidden');
            return;
        }
        const restore = {...previous,width:Math.min(8192,previous.width),height:Math.min(8192,previous.height)};
        return show(id,node,name,changed,{restore});
    }

    function closeAll(reset = false) {
        for (const id of pending.keys()) cancelPending(id);
        for (const id of [...windows.keys()]) dock(id);
        for (const id of channels.keys()) windowStatus(id);
        for (const id of dockTimers.keys()) cancelDock(id);
        if (reset) {
            for (const id of retries.keys()) clearRetry(id);
            for (const id of Object.keys(sizes)) delete sizes[id];
            save();
        }
    }
    window.addEventListener('pagehide',()=>{
        closing = true;
        // Beim Neuladen die benannten Fenster nach Moeglichkeit wiederverwenden.
        for (const [id,{child,pip}] of windows) {
            if (pip || child.closed || !child.name || child.name!==sizes[id]?.target) continue;
            dock(id,{close:false,keepWindow:true});
            child.dispatchEvent(new Event('opensdr-desktop-wait'));
        }
        closeAll();
    });
    window.addEventListener('pageshow',()=>{ closing = false; });
    return {
        open, dock, suspend, resume, closeAll, shouldRestore, has:id=>windows.has(id),
        get mapLayer() { return sizes.mapLayer ?? 'muf'; },
        get mapDetails() { return {...sizes.mapDetails}; },
        set mapDetails(value) {
            sizes.mapDetails = mapChoices(value);
            save();
        },
        set mapLayer(value) {
            if (value === this.mapLayer || !['muf','fof2','off'].includes(value)) return;
            sizes.mapLayer = value;
            save();
        },
        get mapMaximized() { return !!sizes.mapMaximized; },
        set mapMaximized(value) {
            if (value===!!sizes.mapMaximized) return;
            sizes.mapMaximized = value;
            save();
        },
        get mapDetached() { return !!sizes.mapDetached; },
        set mapDetached(value) {
            if (value===!!sizes.mapDetached) return;
            sizes.mapDetached = value;
            save();
        },
        mapPointer:()=>pointer || {
            screenX:window.screenX+window.innerWidth/2,
            screenY:window.screenY+window.outerHeight/2
        }
    };
}
