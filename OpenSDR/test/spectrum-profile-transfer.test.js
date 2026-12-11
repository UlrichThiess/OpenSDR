import test from 'node:test';
import assert from 'node:assert/strict';
import { SpectrumProfileTransfer, SpectrumProfileStore } from '../src/spectrum-profile-transfer.js';

test('Grafik-Worker erhaelt nach dem ersten Vollbild nur neue Zeilen, in richtiger Reihenfolge', () => {
    const sender = new SpectrumProfileTransfer(), receiver = new SpectrumProfileStore();
    let profiles = Array.from({ length: 48 }, (_, age) => Float32Array.from({ length: 513 }, (_, x) => -age - x / 10));
    let bytes = 0;
    for (let frame = 0; frame < 300; frame++) {
        const packet = sender.encode(profiles);
        assert.equal(packet.updates.length, frame ? 1 : 48);
        const buffers = packet.updates.map(row => row.values.buffer);
        bytes += buffers.reduce((sum, buffer) => sum + buffer.byteLength, 0);
        const decoded = receiver.decode(structuredClone(packet, { transfer: buffers }));
        assert.deepEqual(decoded, profiles);
        assert.equal(sender.known.size, 48); assert.equal(receiver.known.size, 48);
        assert.equal(profiles[0].length, 513, 'Original bleibt fuer Messwerte lesbar');
        profiles = [new Float32Array(513).fill(frame), ...profiles.slice(0, -1)];
    }
    assert.equal(bytes, (48 + 299) * 513 * 4);
});

test('Unveraenderte Bilder, ausgelassene Zeilen, Zoom-Reset und kleinere Historie bleiben korrekt', () => {
    const sender = new SpectrumProfileTransfer(), receiver = new SpectrumProfileStore();
    const row = value => new Float32Array([value, value + 1]);
    const first = [row(3), row(2), row(1)];
    receiver.decode(sender.encode(first));
    const unchanged = sender.encode(first); assert.equal(unchanged.updates.length, 0);
    assert.deepEqual(receiver.decode(unchanged), first);
    const skip = [row(6), row(5), row(4)]; assert.deepEqual(receiver.decode(sender.encode(skip)), skip);
    sender.reset(); const reset = sender.encode(first); assert.equal(reset.updates.length, 3);
    assert.deepEqual(receiver.decode(reset), first);
    assert.deepEqual(receiver.decode(sender.encode(first.slice(0, 1))), first.slice(0, 1));
    assert.equal(receiver.known.size, 1); assert.equal(sender.known.size, 1);
    assert.deepEqual(receiver.decode(sender.encode([])), []); assert.equal(receiver.known.size, 0);
    assert.throws(() => receiver.decode({ ids: [1000], updates: [] }), /Profil fehlt/);
});
