import { language } from './i18n.js';

const labels = {
    de: ['Fensterfokus für Chrome installieren …','Die Erweiterung aktiviert das OpenSDR-Fenster unter dem Mauszeiger, ohne dass ein Klick nötig ist.',
        'OpenSDR-Fensterfokus.zip entpacken und den Ordner dauerhaft aufbewahren.','In Chrome folgende Adresse öffnen','„Entwicklermodus“ einschalten und „Entpackte Erweiterung laden“ wählen.',
        'Den Ordner OpenSDR-Fensterfokus mit der Datei manifest.json auswählen.','Bei bereits installierter Erweiterung den Websitezugriff für OpenSDR prüfen.','Für den Dateistart unter „Details“ den Zugriff auf Datei-URLs erlauben.'],
    en: ['Install window focus for Chrome…','The extension activates the OpenSDR window under the pointer without a click.',
        'Unzip OpenSDR-Fensterfokus.zip and keep the folder in a permanent location.','Open this address in Chrome','Enable Developer mode and choose Load unpacked.',
        'Select the OpenSDR-Fensterfokus folder containing manifest.json.','If already installed, check site access for OpenSDR.','For local files, enable Allow access to file URLs under Details.'],
    fr: ['Installer le focus pour Chrome…','L’extension active la fenêtre OpenSDR sous le pointeur sans clic.',
        'Décompresser OpenSDR-Fensterfokus.zip et conserver le dossier.','Ouvrir cette adresse dans Chrome','Activer le mode développeur et choisir « Charger l’extension non empaquetée ».',
        'Sélectionner le dossier OpenSDR-Fensterfokus contenant manifest.json.','Si l’extension est déjà installée, vérifier son accès à OpenSDR.','Pour les fichiers locaux, autoriser l’accès aux URL de fichiers dans les détails.'],
    it: ['Installa il focus per Chrome…','L’estensione attiva la finestra OpenSDR sotto il puntatore senza clic.',
        'Estrarre OpenSDR-Fensterfokus.zip e conservare la cartella.','Aprire questo indirizzo in Chrome','Attivare la modalità sviluppatore e scegliere “Carica estensione non pacchettizzata”.',
        'Selezionare la cartella OpenSDR-Fensterfokus contenente manifest.json.','Se già installata, verificare l’accesso al sito OpenSDR.','Per i file locali, consentire l’accesso agli URL dei file in Dettagli.'],
    es: ['Instalar enfoque para Chrome…','La extensión activa la ventana de OpenSDR bajo el puntero sin hacer clic.',
        'Descomprimir OpenSDR-Fensterfokus.zip y conservar la carpeta.','Abrir esta dirección en Chrome','Activar el modo de desarrollador y elegir «Cargar descomprimida».',
        'Seleccionar la carpeta OpenSDR-Fensterfokus con el archivo manifest.json.','Si ya está instalada, comprobar el acceso a OpenSDR.','Para archivos locales, permitir el acceso a URL de archivo en Detalles.'],
    nl: ['Vensterfocus voor Chrome installeren…','De extensie activeert het OpenSDR-venster onder de muisaanwijzer zonder te klikken.',
        'OpenSDR-Fensterfokus.zip uitpakken en de map bewaren.','Dit adres openen in Chrome','Ontwikkelaarsmodus inschakelen en ‘Uitgepakte extensie laden’ kiezen.',
        'De map OpenSDR-Fensterfokus met manifest.json selecteren.','Bij een bestaande installatie de sitetoegang voor OpenSDR controleren.','Voor lokale bestanden toegang tot bestands-URL’s toestaan onder Details.'],
    pl: ['Zainstaluj fokus okna w Chrome…','Rozszerzenie aktywuje okno OpenSDR pod kursorem bez klikania.',
        'Rozpakować OpenSDR-Fensterfokus.zip i zachować folder.','Otworzyć ten adres w Chrome','Włączyć tryb dewelopera i wybrać opcję „Załaduj rozpakowane”.',
        'Wybrać folder OpenSDR-Fensterfokus zawierający manifest.json.','Jeśli rozszerzenie jest zainstalowane, sprawdzić dostęp do witryny OpenSDR.','Dla plików lokalnych zezwolić na dostęp do adresów URL plików w szczegółach.'],
    pt: ['Instalar foco de janela no Chrome…','A extensão ativa a janela do OpenSDR sob o ponteiro sem clicar.',
        'Descompactar OpenSDR-Fensterfokus.zip e manter a pasta.','Abrir este endereço no Chrome','Ativar o modo de programador e escolher “Carregar expandida”.',
        'Selecionar a pasta OpenSDR-Fensterfokus que contém manifest.json.','Se já estiver instalada, verificar o acesso ao site OpenSDR.','Para ficheiros locais, permitir o acesso a URLs de ficheiros em Detalhes.']
};

export function supportsFocus(nav, url) {
    if (nav.userAgentData?.mobile || /Android|iPhone|iPad|Mobile|Edg\/|OPR\//.test(nav.userAgent) ||
        !/Chrome\/|Chromium\//.test(nav.userAgent)) return false;
    const app = /^\/OpenSDR\/(index\.html)?$/.test(url.pathname);
    if (url.protocol === 'file:') return !url.host && url.pathname.endsWith('/OpenSDR/index.html');
    if (['https://opensdr.io','https://www.opensdr.io'].includes(url.origin)) return app;
    return url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname) &&
        ['4173','5173'].includes(url.port) && (app || ['/', '/index.html'].includes(url.pathname));
}

export function focusConnected(doc) {
    return !doc.dispatchEvent(new Event('opensdr-focus-check',{cancelable:true}));
}

// Eine neue Erweiterung kann sich ueber die Hilfsseite im laufenden Tab anmelden.
export function connectFocusFrame(win) {
    const doc = win.document;
    const frame = doc.createElement('iframe');
    frame.hidden = true;
    frame.id = 'opensdr-focus-frame';
    frame.src = new URL('focus.html',win.location.href).href;
    doc.getElementById(frame.id)?.remove();
    doc.body.append(frame);
}

export function initFocusInstall(close) {
    const button = document.getElementById('focus-install');
    if (!button || !supportsFocus(navigator,window.location)) return ()=>{};
    const dialog = document.getElementById('focus-instructions');
    const [label,description,extract,address,developer,folder,access,files] = labels[language] || labels.en;
    const local = window.location.protocol === 'file:';
    button.textContent = label;
    dialog.querySelector('p').textContent = description;
    const list = dialog.querySelector('ol');
    for (const step of [extract,address,developer,folder,...(local?[files]:[]),access]) {
        const li = document.createElement('li');
        li.textContent = step;
        if (step === address) {
            const code = document.createElement('code');
            code.textContent = 'chrome://extensions';
            li.append(' ',code);
        }
        list.append(li);
    }
    let waiting = false;
    function check() {
        button.hidden = focusConnected(document);
        if (button.hidden) waiting = false;
        if (button.hidden && dialog.open) dialog.close();
        return button.hidden;
    }
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-opensdr-focus']});
    button.addEventListener('click',()=>{
        close();
        if (check()) return;
        waiting = true;
        dialog.showModal();
        dialog.querySelector('a').click();
    });
    dialog.querySelector('button').addEventListener('click',()=>dialog.close());
    window.addEventListener('focus',()=>{
        if (waiting && !check() && !local) connectFocusFrame(window);
    });
    return check;
}
