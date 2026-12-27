import { language } from './i18n.js';
import { readLocal, writeLocal } from './settings-storage.js';
import { joinWorkspace } from './workspace.js';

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

export function detachAtPointer(event, win = window) {
    if (event.pointerType==='touch') return false;
    // Bild-im-Bild wird beim Loslassen angefordert. Seine Position bestimmt der Browser.
    if ((event.buttons & 1) && event.shiftKey && win.documentPictureInPicture) return false;
    return event.clientX<0 || event.clientY<0 || event.clientX>=win.innerWidth || event.clientY>=win.innerHeight;
}

function geometry(saved, rect, minHeight, grab) {
    const size = (n,min) => Math.round(Math.max(min, Math.min(n,8192)));
    const width = size(Number.isFinite(saved?.width) ? saved.width : rect.width || 400,320);
    const height = size(Number.isFinite(saved?.height) ? saved.height : rect.height || 300,Math.max(minHeight,160));
    const x = Math.max(0,Math.min(grab?.offsetX ?? width/2,width-20));
    const y = Math.max(0,Math.min(grab?.offsetY ?? 16,48));
    // Die Browserleiste ist erst nach dem Oeffnen messbar. Negative Koordinaten
    // auf einem links oder oberhalb angeordneten Monitor bleiben erhalten.
    const position = (event, child) => {
        const border = child?.outerWidth ? Math.max(0,Math.min(16,(child.outerWidth-child.innerWidth)/2)) : 0;
        const bar = child?.outerHeight ? Math.max(0,Math.min(160,child.outerHeight-child.innerHeight-border)) : 36;
        return {left:Math.round((event.screenX ?? x)-x-border), top:Math.round((event.screenY ?? y+bar)-y-bar)};
    };
    return {width,height,position};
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
    function start(child) {
        const move = next => {
            if (next.pointerId!==id) return;
            if (!(next.buttons & 1)) { stop(); return; }
            // Eine Fensterverschiebung kann selbst wieder Mausereignisse ausloesen.
            if (next.screenX===x && next.screenY===y) return;
            x = next.screenX; y = next.screenY;
            place(child,position(next,child));
        };
        const release = next => {
            if ((next.pointerId!==undefined && next.pointerId!==id) || next.button!==0) return;
            stop();
            if (Number.isFinite(next.screenX) && Number.isFinite(next.screenY)) place(child,position(next,child));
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
            listen(target,'pointercancel',next=>{ if (next.pointerId===id) stop(); });
            listen(target,'pointerdown',stop);
            listen(target,'keydown',escape);
        }
        listen(child,'blur',stop);
    }
    return {start,stop};
}

function place(child, {left,top}) {
    try {
        if (!child.closed) child.moveTo?.(left,top);
    } catch { /* Der Browser kann die Bewegung eines Pop-ups begrenzen. */ }
}

// Ein leeres Fenster derselben Herkunft erhaelt nur die vorhandene Ansicht.
// Keine zweite App starten, keine Audio-, USB- oder Decoderinstanzen kopieren.
export function createDesktop({ report, canSave }) {
    const windows = new Map(), pending = new Map();
    const stored = readLocal(storageKey);
    // Aus frueheren Versionen ausschliesslich die Groessen uebernehmen.
    const sizes = {};
    for (const [id,size] of Object.entries(stored || {})) {
        if (Number.isFinite(size?.width) && Number.isFinite(size?.height)) sizes[id] = {width:size.width,height:size.height};
    }

    function dock(id, close = true) {
        pending.delete(id);
        const item = windows.get(id);
        if (!item) return;
        windows.delete(id);
        const {child,node,slot,changed,leave,remember,timer} = item;
        item.moving?.stop();
        clearInterval(timer);
        remember();
        leave();
        const modal = node.open;
        if (modal) node.close();
        slot.replaceWith(node);
        if (modal) node.showModal();
        changed(false);
        if (close && !child.closed) child.close();
    }

    function mount(id,node,name,changed,child,pip,moving) {
        const doc = child.document;
        doc.documentElement.lang = document.documentElement.lang;
        if (!pip) child.opener = null;
        const title = document.createElement('title');
        title.textContent = name+' · OpenSDR';
        doc.head.append(title);
        for (const source of document.querySelectorAll('style:not(#startup-style), link[rel="stylesheet"]')) {
            const style = source.cloneNode(true);
            if (source.href) style.href = source.href;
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
        const remember = () => {
            if (pip || !canSave()) return;
            try {
                if (child.closed || child.innerWidth<100 || child.innerHeight<80) return;
                const current = {width:child.innerWidth, height:child.innerHeight};
                if (current.width!==sizes[id]?.width || current.height!==sizes[id]?.height) {
                    sizes[id] = current;
                    writeLocal(storageKey,sizes);
                }
            } catch { /* Fenster bereits geschlossen oder auf eine andere Seite gewechselt. */ }
        };
        const release = () => { if (windows.get(id)?.doc===doc) dock(id,false); };
        const leave = joinWorkspace(doc);
        const timer = setInterval(()=>{
            if (child.closed) release();
            else remember();
        },1000);
        node.before(slot);
        windows.set(id,{child,doc,node,slot,changed,leave,remember,timer,moving});
        child.addEventListener('pagehide',release,{once:true});
        child.addEventListener('contextmenu',event=>event.preventDefault(),true);
        child.addEventListener('resize',remember);
        const modal = node.open;
        if (modal) node.close();
        doc.body.append(node);
        if (modal) node.showModal();
        changed(true);
    }

    async function open(id,node,name,event,rect,minHeight,changed,grab) {
        if (windows.has(id) || pending.has(id)) return;
        const token = {};
        pending.set(id,token);
        let child, moving;
        try {
            const {width,height,position} = geometry(sizes[id],rect,minHeight,grab);
            const {left,top} = position(event);
            const pip = event.shiftKey && window.documentPictureInPicture;
            if (!pip && (event.buttons & 1)) moving = followPointer(event,position,()=>dock(id));
            // Direkt beim Grenzuebertritt oeffnen, solange die Mausgeste aktiv ist.
            child = pip ? await pip.requestWindow({width,height}) :
                window.open('','_blank',`popup=yes,width=${width},height=${height},left=${left},top=${top}`);
            if (!child || child.closed) throw Error('popup');
            if (pending.get(id)!==token || node.hidden || (id==='map' && !node.open)) {
                moving?.stop();
                child.close();
                return;
            }
            if (!pip) place(child,position(event,child));
            moving?.start(child);
            mount(id,node,name,changed,child,Boolean(pip),moving);
        } catch {
            moving?.stop();
            if (windows.has(id)) dock(id);
            else child?.close();
            report(blocked[language] || blocked.en);
        } finally {
            if (pending.get(id)===token) pending.delete(id);
        }
    }

    function closeAll(reset = false) {
        pending.clear();
        for (const id of [...windows.keys()]) dock(id);
        if (reset) {
            for (const id of Object.keys(sizes)) delete sizes[id];
            if (canSave()) writeLocal(storageKey,sizes);
        }
    }
    window.addEventListener('pagehide',()=>closeAll());
    return { open, dock, closeAll, has:id=>windows.has(id) };
}
