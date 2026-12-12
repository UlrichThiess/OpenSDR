export function element() {
    return {
        children: [], dataset: { help: '' }, title: '', text: '',
        get textContent() { return this.children.length ? this.children.map(child => child.textContent).join('') : this.text; },
        set textContent(value) { this.children = []; this.text = value; },
        replaceChildren(...children) { this.children = children; this.text = ''; },
        setAttribute(name, value) { this[name] = value; }
    };
}
