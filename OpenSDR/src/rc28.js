// Icom RC-28: 32 Bytes, bei unnummerierten HID-Reports ist 01 das erste Nutzbyte.
const filter = { vendorId: 0x0c26, productId: 0x001e };
const matches = device => device.vendorId === filter.vendorId && device.productId === filter.productId;
export const keys = ['ptt', 'f1', 'f2'];
export const actions = ['smaller', 'larger', 'mute', 'down', 'up', 'quieter', 'louder', 'off'];

// Impulse je Frequenzschritt bei langsamem Drehen.
export const sensitivityDivisors = { veryLow: 64, low: 32, normal: 16, high: 8, veryHigh: 4 };

export function rc28Settings(input) {
    const value = { enabled: input?.enabled === true, ptt: 'mute', f1: 'smaller', f2: 'larger' };
    value.sensitivity = Object.keys(sensitivityDivisors).includes(input?.sensitivity) ? input.sensitivity : 'normal';
    for (const key of keys) if (actions.includes(input?.[key])) value[key] = input[key];
    return value;
}

export function decodeReport({ reportId, data }) {
    const base = reportId === 1 ? 0 : 1;
    if (data.byteLength < base + 5 || (base && (reportId !== 0 || data.getUint8(0) !== 1))) return null;
    const pulses = data.getUint8(base), direction = data.getUint8(base + 2);
    // Langsam zaehlt jeder Impuls genau einmal. Schnelles Drehen beschleunigt
    // nur die Bewegung, die im Frequenzfenster gewaehlte Stelle bleibt gleich.
    const multiplier = pulses >= 12 ? 4 : pulses >= 5 ? 2 : 1;
    const steps = pulses * multiplier * (direction === 1 ? 1 : direction === 2 ? -1 : 0);
    return { steps, pressed: ~data.getUint8(base + 4) & 7 };
}

function outputReport(device, leds) {
    const numbered = device.collections?.some(c => c.outputReports?.some(r => r.reportId === 1));
    const data = new Uint8Array(numbered ? 31 : 32);
    if (!numbered) data[0] = 1;
    data[numbered ? 0 : 1] = leds;
    return device.sendReport(numbered ? 1 : 0, data);
}

// Die HID-Verbindung ist unabhaengig vom Empfaenger und dessen USB-Lebenszyklus.
export class Rc28 {
    constructor({ hid, settings, turn, action, change, error }) {
        Object.assign(this, { hid, settings, turn, action, change, error });
        this.muted = false;
        this.generation = 0;
        this.onInput = event => this.input(event);
        hid?.addEventListener('disconnect', ({ device }) => {
            if (device === this.device) this.close(true, true);
        });
        hid?.addEventListener('connect', ({ device }) => {
            if (settings.enabled && matches(device) && !this.device && !this.busy) this.connect(device);
        });
    }

    async restore() {
        if (!this.hid || !this.settings.enabled || this.busy || this.device) return;
        const generation = this.generation;
        try {
            const device = (await this.hid.getDevices()).find(matches);
            if (device && generation === this.generation) await this.connect(device);
        } catch (error) { this.error(error); }
    }

    async connect(known) {
        if (!this.hid || this.busy || this.device) return;
        const generation = ++this.generation;
        this.busy = true;
        this.change();
        try {
            // Der Browserdialog darf nur direkt aus dem Klick gestartet werden.
            const device = known || (await this.hid.requestDevice({ filters: [filter] })).find(matches);
            if (!device || !matches(device) || generation !== this.generation) return;
            this.device = device;
            await device.open();
            if (generation !== this.generation) { await device.close(); return; }
            this.settings.enabled = true;
            this.pressed = 0;
            this.writer = { device };
            device.addEventListener('inputreport', this.onInput);
            this.updateLeds();
        } catch (error) {
            if (generation !== this.generation) return;
            this.device = null;
            if (error.name !== 'NotFoundError') this.error(error);
        } finally {
            if (generation === this.generation) {
                this.busy = false;
                this.change();
            }
        }
    }

    input(event) {
        if (event.device !== this.device) return;
        const report = decodeReport(event);
        if (!report) return;
        const { pressed, steps } = report, previous = this.pressed;
        this.pressed = pressed;
        // Beide F-Tasten sperren ihre Einzelaktionen bis zum vollstaendigen Loslassen.
        // Der erste Druck kann in einem eigenen HID-Report eintreffen.
        if ((pressed & 6) === 6) {
            if (!this.fChord) this.action('bandwidth');
            this.fChord = true;
        } else if (!this.fChord) {
            for (const [bit, key] of [[2, 'f1'], [4, 'f2']]) {
                if ((previous & bit) && !(pressed & bit) && this.settings[key] !== 'off') this.action(this.settings[key]);
            }
        }
        if (!(pressed & 6)) this.fChord = false;
        if ((pressed & 1) && !(previous & 1)) {
            if (this.pttTimer != null) {
                clearTimeout(this.pttTimer);
                this.pttTimer = null;
                this.action('reception');
            } else {
                const single = this.settings.ptt;
                this.pttTimer = setTimeout(() => {
                    this.pttTimer = null;
                    if (single !== 'off') this.action(single);
                }, 350);
            }
        }
        if (steps) this.turn(steps);
        this.updateLeds();
    }

    updateLeds(muted = this.muted) {
        this.muted = muted;
        const writer = this.writer;
        if (!writer || writer.failed) return;
        // Active-low: LINK leuchtet, Stumm bleibt eingerastet, andere Tasten
        // leuchten bei Druck. Es wird kein Sendebefehl erzeugt.
        let leds = 7;
        for (const [index, key] of keys.entries()) {
            const action = this.settings[key], bit = 1 << index;
            if (action === 'mute' ? muted : action !== 'off' && (this.pressed & bit)) leds &= ~bit;
        }
        if (leds === writer.next) return;
        writer.next = leds;
        if (!writer.sending) this.writeLeds(writer);
    }

    async writeLeds(writer) {
        writer.sending = true;
        try {
            while (writer === this.writer && writer.last !== writer.next) {
                writer.last = writer.next;
                await outputReport(writer.device, writer.last);
            }
        } catch (error) {
            writer.failed = true;
            if (writer === this.writer) this.error(error, 'LED');
        } finally { writer.sending = false; }
    }

    async close(remember = false, unplugged = false) {
        const device = this.device;
        const generation = ++this.generation;
        this.device = null;
        this.writer = null;
        clearTimeout(this.pttTimer);
        this.pttTimer = null;
        this.fChord = false;
        if (!remember) this.settings.enabled = false;
        this.busy = !unplugged && Boolean(device?.opened);
        device?.removeEventListener('inputreport', this.onInput);
        this.change();
        if (!device?.opened) return;
        try {
            if (!unplugged) await outputReport(device, 15);
        } catch { /* Beim Abziehen kann der letzte Report entfallen. */ }
        try { await device.close(); }
        catch (error) { if (!unplugged && generation === this.generation) this.error(error); }
        finally {
            if (generation === this.generation) {
                this.busy = false;
                this.change();
            }
        }
    }
}
