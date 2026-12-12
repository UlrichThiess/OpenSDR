import { consoleDiagnostics } from './console-diagnostics.js';
export function initCopyFeedback(element, log = consoleDiagnostics) {
    let timer;
    const position = (x, y) => {
        const width = element.offsetWidth, height = element.offsetHeight;
        const left = x + 14 + width > window.innerWidth - 8 ? x - width - 14 : x + 14;
        const top = y + 18 + height > window.innerHeight - 8 ? y - height - 12 : y + 18;
        element.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
        element.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
    };
    const move = event => position(event.clientX, event.clientY);
    const hide = () => {
        clearTimeout(timer);
        element.hidden = true;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('blur', hide);
    };
    return (message, point, error = false) => {
        hide();
        if (error) log.error('copy', message);
        element.textContent = message;
        element.classList.toggle('error', error);
        element.hidden = false;
        position(point.x, point.y);
        if (point.follow) window.addEventListener('pointermove', move, { passive: true });
        window.addEventListener('blur', hide);
        timer = setTimeout(hide, error ? 4000 : 2000);
    };
}
