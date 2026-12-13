export function menuPosition(anchor, size, viewport) {
    const gap = 8, x = viewport.left || 0, y = viewport.top || 0;
    const width = Math.min(size.width, Math.max(0, viewport.width - 2 * gap));
    const height = Math.min(size.height, Math.max(0, viewport.height - 2 * gap));
    return {
        left: Math.max(x + gap, Math.min(anchor.left, x + viewport.width - gap - width)),
        top: Math.max(y + gap, Math.min(anchor.bottom + 6, y + viewport.height - gap - height))
    };
}

export function fitSettingsMenu(button, menu, view = window) {
    const position = () => {
        if (menu.hidden) return;
        const visual = view.visualViewport;
        const viewport = { left: visual?.offsetLeft || 0, top: visual?.offsetTop || 0,
            width: visual?.width || view.innerWidth, height: visual?.height || view.innerHeight };
        menu.style.minWidth = `${Math.max(0, Math.min(280, viewport.width - 16))}px`;
        menu.style.maxWidth = `${Math.max(0, viewport.width - 16)}px`;
        menu.style.maxHeight = `${Math.max(0, viewport.height - 16)}px`;
        const point = menuPosition(button.getBoundingClientRect(), menu.getBoundingClientRect(), viewport);
        menu.style.left = `${point.left}px`; menu.style.top = `${point.top}px`;
    };
    view.addEventListener('resize', position);
    view.addEventListener('scroll', position, { capture: true, passive: true });
    view.visualViewport?.addEventListener('resize', position);
    view.visualViewport?.addEventListener('scroll', position);
    if (view.ResizeObserver) new view.ResizeObserver(position).observe(menu);
    return position;
}
