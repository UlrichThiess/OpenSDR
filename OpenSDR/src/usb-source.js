// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { FilteredRtlSource } from './rtl-filter.js';
import { RTL2832U } from '@jtarrio/webrtlsdr/rtlsdr.js';
import { receiverKey } from './receiver-profiles.js';
import { RSP_FILTERS, isRspDuo, rspBootloader } from './rsp-usb.js';

// Die RTL-IDs entsprechen den unterstuetzten Geraeten von Web RTL-SDR 3.0.7.
export const USB_FILTERS = [{ vendorId: 0x0bda, productId: 0x2832 }, { vendorId: 0x0bda, productId: 0x2838 }, ...RSP_FILTERS];
export function usbReceiverType(device) {
    if (isRspDuo(device)) return 'sdrplay';
    if (device.vendorId === 0x0bda && [0x2832, 0x2838].includes(device.productId)) return 'rtl';
    throw new Error('Dieses USB-Gerät wird nicht unterstützt.');
}
async function openRtl(device, getWidth) {
    try { await device.open(); return new FilteredRtlSource(await RTL2832U.open(device), getWidth); }
    catch (error) { await device.close().catch(() => {}); throw error; }
}
export class UsbReceiverProvider {
    constructor(rsp, usb = globalThis.navigator?.usb, createRtl = openRtl) {
        this.rsp = rsp; this.usb = usb; this.createRtl = createRtl; this.device = null; this.kind = null;
    }
    requestDevice() {
        // Direkt im Klick anfordern. Abbruch laesst den laufenden Empfaenger unveraendert.
        return this.usb.requestDevice({ filters: USB_FILTERS }).then(device => { usbReceiverType(device); return device; });
    }
    async authorizedDevice(selected) {
        const devices = (await this.usb.getDevices()).filter(device =>
            USB_FILTERS.some(filter => device.vendorId === filter.vendorId && device.productId === filter.productId));
        if (devices.includes(this.device)) return this.device;
        // Nach einem Neuladen ist die USB-Objektreferenz verloren, das Empfaengerprofil bleibt.
        const matches = devices.filter(device => receiverKey(device, usbReceiverType(device)) === selected);
        if (matches.length === 1) return matches[0];
        return devices.length === 1 ? devices[0] : null;
    }
    prepareDevice(device) {
        // Erst nach dem Firmware-Neustart das Profil anhand der endgueltigen Seriennummer laden.
        return isRspDuo(device) && rspBootloader(device) ? this.rsp.prepareDevice(device) : device;
    }
    useDevice(device) {
        const kind = usbReceiverType(device);
        if (kind === 'sdrplay') this.rsp.useDevice(device);
        this.device = device; this.kind = kind;
        return kind;
    }
    async get() {
        if (!this.device) throw new Error('Bitte „Empfang starten“ anklicken und ein USB-Gerät auswählen.');
        // Hier niemals requestDevice aufrufen: Die Radio-Warteschlange hat keine Benutzeraktion.
        return this.kind === 'sdrplay' ? this.rsp.get() : this.createRtl(this.device, this.getWidth);
    }
}
