// Der Schriftzug und die Linkliste bilden eine gemeinsame Hover-Flaeche.
// Auch bei abgeschalteten Erklaerungen bleiben Klick und Tastatur nutzbar.
export function initBrandLinks(document = globalThis.document) {
    const home = document.getElementById('brand-home');
    const button = document.getElementById('brand-button');
    const panel = document.getElementById('brand-links');
    const help = document.getElementById('help-enabled');
    const group = button.parentElement;

    // Bei einer entpackten Kopie liegt die Projektseite einen Ordner hoeher.
    if (document.location.protocol === 'file:' && home.getAttribute('href') === '/') home.href = '../index.html';

    let pinned = false, closeTimer;
    function setOpen(open, pin = false) {
        clearTimeout(closeTimer);
        pinned = open && pin;
        panel.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
    }
    group.addEventListener('pointerenter', event => {
        clearTimeout(closeTimer);
        if (help.checked && event.pointerType !== 'touch' && !event.buttons && panel.hidden) setOpen(true);
    });
    group.addEventListener('pointerleave', () => {
        if (pinned || panel.hidden) return;
        // Auch eine kurze diagonale Bewegung neben dem Fenster tolerieren.
        closeTimer = setTimeout(() => {
            if (!panel.contains(document.activeElement)) setOpen(false);
        }, 250);
    });
    button.addEventListener('click', () => setOpen(!pinned, true));
    group.addEventListener('focusout', event => {
        if (!group.contains(event.relatedTarget)) setOpen(false);
    });
    document.addEventListener('pointerdown', event => {
        if (!panel.hidden && !group.contains(event.target)) setOpen(false);
    }, true);
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || panel.hidden) return;
        const restore = panel.contains(document.activeElement);
        setOpen(false);
        if (restore) button.focus({ preventScroll: true });
    });
    document.defaultView.addEventListener('blur', () => setOpen(false));
    help.addEventListener('change', () => { if (!help.checked && !pinned) setOpen(false); });
}
