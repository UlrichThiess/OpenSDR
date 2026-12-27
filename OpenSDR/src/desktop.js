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

export function outsideTab(event, win = window) {
    return event.clientX<0 || event.clientY<0 || event.clientX>=win.innerWidth || event.clientY>=win.innerHeight;
}

function geometry(saved, event, rect, minHeight) {
    const size = (n,min) => Math.round(Math.max(min, Math.min(n,8192)));
    const width = size(Number.isFinite(saved?.width) ? saved.width : rect.width || 400,320);
    const height = size(Number.isFinite(saved?.height) ? saved.height : rect.height || 300,Math.max(minHeight,160));
    const left = Math.round(Number.isFinite(saved?.left) ? saved.left : (event.screenX ?? width/2)-width/2);
    const top = Math.round(Number.isFinite(saved?.top) ? saved.top : (event.screenY ?? 36)-36);
    return {width,height,left,top};
}

// Ein leeres Fenster derselben Herkunft erhaelt nur die vorhandene Ansicht.
// Keine zweite App starten, keine Audio-, USB- oder Decoderinstanzen kopieren.
export function createDesktop({ report, canSave }) {
    const windows = new Map(), pending = new Map();
    const stored = readLocal(storageKey);
    let bounds = stored && typeof stored==='object' && !Array.isArray(stored) ? stored : {};

    function dock(id, close = true) {
        pending.delete(id);
        const item = windows.get(id);
        if (!item) return;
        windows.delete(id);
        const {child,node,slot,changed,leave,remember,timer} = item;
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

    function mount(id,node,name,changed,child,pip) {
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
                const current = {left:child.screenX, top:child.screenY, width:child.innerWidth, height:child.innerHeight};
                if (Object.keys(current).some(key=>current[key]!==bounds[id]?.[key])) {
                    bounds[id] = current;
                    writeLocal(storageKey,bounds);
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
        windows.set(id,{child,doc,node,slot,changed,leave,remember,timer});
        child.addEventListener('pagehide',release,{once:true});
        child.addEventListener('contextmenu',event=>event.preventDefault(),true);
        child.addEventListener('resize',remember);
        const modal = node.open;
        if (modal) node.close();
        doc.body.append(node);
        if (modal) node.showModal();
        changed(true);
    }

    async function open(id,node,name,event,rect,minHeight,changed) {
        if (windows.has(id) || pending.has(id)) return;
        const token = {};
        pending.set(id,token);
        let child;
        try {
            const {width,height,left,top} = geometry(bounds[id],event,rect,minHeight);
            const pip = event.shiftKey && window.documentPictureInPicture;
            // Die Oeffnung muss direkt beim Loslassen erfolgen, vor jedem Timer.
            child = pip ? await pip.requestWindow({width,height}) :
                window.open('','_blank',`popup=yes,width=${width},height=${height},left=${left},top=${top}`);
            if (!child || child.closed) throw Error('popup');
            if (pending.get(id)!==token || node.hidden || (id==='map' && !node.open)) {
                child.close();
                return;
            }
            mount(id,node,name,changed,child,Boolean(pip));
        } catch {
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
            bounds = {};
            if (canSave()) writeLocal(storageKey,bounds);
        }
    }
    window.addEventListener('pagehide',()=>closeAll());
    return { open, dock, closeAll, has:id=>windows.has(id) };
}
