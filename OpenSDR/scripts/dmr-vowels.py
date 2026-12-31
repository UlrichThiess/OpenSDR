"""Erzeugt zwei synthetische Vokalfolgen als 8-kHz-PCM fuer den DMR-Empfangstest."""
import math
import struct
import sys

vowels = [(730, 1090, 2440), (530, 1840, 2480), (270, 2290, 3010),
          (500, 850, 2410), (300, 870, 2240)]
for slot in range(2):
    samples = []
    for j, (f1, f2, f3) in enumerate(vowels):
        f0 = 114 + 10*j if slot == 0 else 210 - 15*j
        formants = [(f1, 58, 1), (f2, 90, 1.3), (f3, 120, .7)]
        amps = [(1.0/k**1.25) * sum(w/(1+((k*f0-f)/bw)**2) for f, bw, w in formants)
                for k in range(1, 3700//f0)]
        for i in range(2880):
            phase = i*f0/8000 + 0.9*math.sin(i/1200)
            v = sum(a*math.sin(2*math.pi*(k+1)*phase) for k, a in enumerate(amps))
            samples.append(int(7500*v/sum(amps)*min(1, i/320, (2460-i)/450)) if i < 2460 else 0)
    sys.stdout.buffer.write(struct.pack('<%dh' % len(samples), *samples))
