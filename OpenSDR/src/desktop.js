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
    de:'Senderliste über ↗ im Hauptfenster öffnen. Für den automatischen Start Pop-ups für OpenSDR erlauben.',
    en:'Open the station list with ↗ in the main window. Allow pop-ups for OpenSDR to open it automatically.',
    fr:'Ouvrir la liste des stations avec ↗ dans la fenêtre principale. Autoriser les fenêtres contextuelles pour OpenSDR pour une ouverture automatique.',
    it:'Aprire la lista delle stazioni con ↗ nella finestra principale. Consentire i popup di OpenSDR per l’apertura automatica.',
    es:'Abrir la lista de emisoras con ↗ en la ventana principal. Permitir ventanas emergentes para OpenSDR para abrirla automáticamente.',
    nl:'De zenderlijst openen met ↗ in het hoofdvenster. Pop-ups voor OpenSDR toestaan om de lijst automatisch te openen.',
    pl:'Listę stacji można otworzyć za pomocą ↗ w oknie głównym. Automatyczne otwieranie wymaga zezwolenia na wyskakujące okna OpenSDR.',
    pt:'Abrir a lista de estações com ↗ na janela principal. Permitir pop-ups para o OpenSDR para abrir a lista automaticamente.'
};

export function detachAtPointer(event, win = window) {
    if (event.pointerType==='touch') return false;
    return event.clientX<0 || event.clientY<0 || event.clientX>=win.innerWidth || event.clientY>=win.innerHeight;
}

// Mit der Zielbreite messen, bevor der Browser das Fenster oeffnet. Die CSS-Regeln
// blenden auch eingeklappte Inhalte nur fuer diese synchrone Messung ein.
function contentHeight(node, width, minimum) {
    const list = node.querySelector('.station-list, #ft8-text, #rtty-text, #cw-text');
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
    const {width,height} = restore || (stations && area?.width ? {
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
    const windows = new Map(), pending = new Map(), suspended = new Map();
    const stored = readLocal(storageKey);
    // Nur die Senderliste bekommt einen dauerhaften Fensterplatz. Alle
    // anderen Ansichten oeffnen beim Ziehen weiterhin am Mauszeiger.
    const sizes = {};
    for (const [id,size] of Object.entries(stored || {})) {
        // 2.6.0.16 hat die gesamte Monitorbreite als Listenbreite gespeichert.
        if (id==='stations' && !size?.keepWidth) continue;
        if (Number.isFinite(size?.width) && Number.isFinite(size?.height)) {
            sizes[id] = {width:size.width,height:size.height};
            if (id==='stations') {
                const list = sizes[id];
                list.keepWidth = true;
                if (/^opensdr-stations-[a-z0-9-]{8,64}$/.test(size.target) &&
                    [size.left,size.top].every(Number.isFinite) && size.width >= 100 && size.height >= 80) {
                    Object.assign(list,{target:size.target,left:size.left,top:size.top});
                }
            }
        }
    }

    if (stored?.mapDetached === true) sizes.mapDetached = true;
    let pointer;
    workspaceOn(window,'pointermove',event=>{
        if (sizes.mapDetached && !windows.has('map') && event.pointerType==='mouse') {
            pointer = {screenX:event.screenX,screenY:event.screenY};
        }
    },true);
    const forgetFocus = wireWindowFocus(windows);
    let closing = false, dockTimer, listChannel, retryList;
    function forgetList() {
        clearTimeout(dockTimer);
        const size = sizes.stations;
        if (!size?.target || closing) return;
        sizes.stations = {width:size.width,height:size.height,keepWidth:true};
        if (canSave()) writeLocal(storageKey,sizes);
    }

    function bindList(child, name) {
        clearTimeout(dockTimer);
        retryList?.remove();
        retryList = null;
        // Ein wiederhergestelltes Chrome-Fenster kann seinen Oeffner
        // verloren haben. Ueber die Kennung nur dessen leere Huelle abloesen.
        if (!child.history || !/^https?:$/.test(window.location?.protocol)) return;
        child.name = name;
        child.history.replaceState(null,'','#'+name);
        listStatus(name,'mounted');
    }

    function listStatus(name,status) {
        listChannel?.close();
        listChannel = null;
        if (!name || !window.BroadcastChannel) return;
        const channel = listChannel = new window.BroadcastChannel(name);
        channel.onmessage = event=>{
            if (event.data==='restored') channel.postMessage(status);
        };
        channel.postMessage(status);
    }

    function dock(id, close = true, keepWindow = false) {
        pending.delete(id);
        const item = windows.get(id);
        if (!item) return;
        windows.delete(id);
        const {child,node,slot,changed,leave,remember,timer} = item;
        item.moving?.stop();
        forgetFocus(child);
        if (!windows.size) forgetFocus(window);
        clearInterval(timer);
        remember();
        if (id==='stations') {
            listStatus();
            // Beim Beenden kann das Popup sein pagehide zuerst erhalten.
            // Das Hauptfenster behaelt in diesem Fall den gespeicherten Platz.
            if (close) forgetList();
            else if (!closing) dockTimer = setTimeout(forgetList,400);
        }
        leave(keepWindow);
        const modal = node.open;
        if (modal) node.close();
        slot.replaceWith(node);
        // Das Schliessen ueber die Browserleiste beendet auch den Kartendialog.
        if (modal && (id!=='map' || close)) node.showModal();
        changed(false);
        if (close && !child.closed) child.close();
    }

    // Nur automatisch ausgeblendete Fenster in dieser Sitzung zurueckholen.
    // Das Schliessen per Titelleiste ruft direkt dock() auf.
    function suspend(id) {
        const item = windows.get(id);
        if (item && !item.child.closed) {
            const {child,pip} = item;
            suspended.set(id,{left:child.screenX,top:child.screenY,
                width:child.innerWidth,height:child.innerHeight,pip});
        }
        dock(id);
    }

    function mount(id,node,name,changed,child,pip,moving,fit) {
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
        const stationTarget = id==='stations' && !pip ?
            sizes.stations?.target || 'opensdr-stations-'+(globalThis.crypto?.randomUUID?.() || Date.now().toString()) : null;
        const remember = () => {
            if (pip || !canSave()) return;
            try {
                if (child.closed || child.innerWidth<100 || child.innerHeight<80) return;
                const current = {width:child.innerWidth, height:child.innerHeight};
                if (stationTarget) Object.assign(current,{keepWidth:true,target:stationTarget,left:child.screenX,top:child.screenY});
                if (Object.keys(current).some(key=>current[key]!==sizes[id]?.[key])) {
                    sizes[id] = current;
                    writeLocal(storageKey,sizes);
                }
            } catch { /* Fenster bereits geschlossen oder auf eine andere Seite gewechselt. */ }
        };
        const release = () => { if (windows.get(id)?.doc===doc) dock(id,false); };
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
        suspended.delete(id);
        const contextMenu = event=>event.preventDefault();
        child.addEventListener('pagehide',release,{once:true});
        child.addEventListener('contextmenu',contextMenu,true);
        child.addEventListener('resize',remember);
        const modal = node.open;
        if (modal) node.close();
        doc.body.append(node);
        if (stationTarget) {
            remember();
            bindList(child,stationTarget);
        }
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
        if (windows.has(id) || pending.has(id)) return;
        const {event,restore} = options;
        const token = {};
        pending.set(id,token);
        let child, moving;
        try {
            const {width,height,position,fit} = geometry(node,sizes[id],options);
            const {left,top} = position(event);
            const pip = (restore?.pip ?? event?.shiftKey) && window.documentPictureInPicture;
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
                moving?.start(child,()=>{});
                await desktopReady(child);
            }
            if (child.closed || pending.get(id)!==token || node.hidden || (id==='map' && !node.open)) {
                moving?.stop();
                child.close();
                return;
            }
            if (!pip) place(child,position(null,child));
            // Auch nach Monitorwechsel die nutzbare Hoehe der Liste neu ermitteln.
            const resize = !restore || id==='sstv' || id==='video' || id==='stations';
            mount(id,node,name,changed,child,Boolean(pip),moving,resize ? fit : null);
        } catch {
            moving?.stop();
            if (windows.has(id)) dock(id);
            else child?.close();
            if (restore?.target && !closing) {
                // Keine fremde Benutzeraktion fuer ein gesperrtes Popup verbrauchen.
                // Die integrierte Liste bleibt bis zum ausdruecklichen Klick bedienbar.
                if (!retryList) {
                    retryList = document.createElement('button');
                    retryList.className = 'icon-button';
                    retryList.type = 'button';
                    retryList.textContent = '↗';
                    retryList.dataset.help = retryHint[language] || retryHint.en;
                    listStatus(restore.target,{blocked:retryList.dataset.help});
                    retryList.setAttribute('aria-label',retryList.dataset.help);
                    retryList.addEventListener('click',()=>show(id,node,name,changed,options));
                    node.querySelector('.panel-bar').append(retryList);
                }
            } else if (!closing) report(blocked[language] || blocked.en);
        } finally {
            if (pending.get(id)===token) pending.delete(id);
        }
    }

    function open(id,node,name,event,rect,minHeight,changed,grab) {
        return show(id,node,name,changed,{event,rect,minHeight,grab});
    }

    function resume(id,node,name,changed) {
        const restore = suspended.get(id);
        if (restore) return show(id,node,name,changed,{restore});
    }

    function restoreStations(node,name,changed) {
        const previous = sizes.stations;
        if (!previous?.target || closing) return;
        const restore = {...previous,width:Math.min(8192,previous.width),height:Math.min(8192,previous.height)};
        return show('stations',node,name,changed,{restore});
    }

    function closeAll(reset = false) {
        suspended.clear();
        pending.clear();
        for (const id of [...windows.keys()]) dock(id);
        listStatus();
        if (reset) {
            retryList?.remove();
            retryList = null;
            clearTimeout(dockTimer);
            for (const id of Object.keys(sizes)) delete sizes[id];
            if (canSave()) writeLocal(storageKey,sizes);
        }
    }
    window.addEventListener('pagehide',()=>{
        closing = true;
        clearTimeout(dockTimer);
        const child = windows.get('stations')?.child;
        // Beim Neuladen bleibt das benannte, leere Listenfenster erhalten.
        // Chrome kann es auch bei aktiver Popup-Sperre erneut ansprechen.
        if (child && !child.closed && child.name && child.name===sizes.stations?.target) {
            dock('stations',false,true);
            child.dispatchEvent(new Event('opensdr-stations-wait'));
        }
        closeAll();
    });
    window.addEventListener('pageshow',()=>{ closing = false; });
    return {
        open, dock, suspend, resume, closeAll, restoreStations, has:id=>windows.has(id),
        get mapDetached() { return !!sizes.mapDetached; },
        set mapDetached(value) {
            if (value===!!sizes.mapDetached) return;
            sizes.mapDetached = value;
            if (canSave()) writeLocal(storageKey,sizes);
        },
        mapPointer:()=>pointer || {
            screenX:window.screenX+window.innerWidth/2,
            screenY:window.screenY+window.outerHeight/2
        }
    };
}
