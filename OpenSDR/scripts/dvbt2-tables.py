"""Standardtabellen aus GNU Radio gr-dtv (651667e0ebfcf005ee8ef33903ac7eb6781ee573).
Aufruf im Programmordner: python3 scripts/dvbt2-tables.py /pfad/zu/gnuradio
"""
import json
import re
import sys
from pathlib import Path

lib = Path(sys.argv[1]) / 'gr-dtv/lib'
out = Path('src/dvb/t2-tables.js')
header = """// Tabellen aus GNU Radio gr-dtv, Copyright 2015-2019 Free Software Foundation, Inc.
// SPDX-License-Identifier: GPL-3.0-or-later
// Fuer OpenSDR gekuerzt und umgeordnet. Erzeugt mit scripts/dvbt2-tables.py.
"""


def extract(name):
    src = (lib / name).read_text()
    result = {}
    for key, body in re.findall(r'::(\w+)\[.+?\]\s*=\s*\{(.*?)\};', src, re.S):
        numbers = lambda s: [int(x, 0) for x in re.findall(r'0x[0-9a-fA-F]+|\d+', s)]
        rows = re.findall(r'\{([^{}]+)\}', body)
        result[key] = [numbers(s) for s in rows] if rows else numbers(body)
    return result


pilot = extract('dvbt2/dvbt2_pilotgenerator_cc_impl.cc')
frame = extract('dvbt2/dvbt2_framemapper_cc_impl.cc')
bits = extract('dvbt2/dvbt2_interleaver_bb_impl.cc')
ldpc = extract('dvb/dvb_ldpc_bb_impl.cc')
codes = {}
for size in 'NS':
    for rate in ('1_2', '3_5', '2_3', '3_4', '4_5', '5_6', '1_4'):
        if size == 'N' and rate == '1_4':
            continue
        key = 'ldpc_tab_' + rate + size
        table = ldpc.get(key + '_DVBT2', ldpc.get(key))
        assert table and all(0 < r[0] < len(r) for r in table)
        codes[size + rate.replace('_', '')] = [r[1:1+r[0]] for r in table]
with out.open('w') as f:
    f.write(header)
    for name, data in [
        ('pilots', {k:v for k,v in pilot.items() if not re.search(r'_(1|2|4)k$', k)}),
        ('l1', {k:v for k,v in frame.items() if k.startswith(('pre_', 'post_', 'mux'))}),
        ('bitOrder', {k:v for k,v in bits.items() if k.startswith(('mux','twist')) and not k.endswith(('_13','_25'))}),
        ('codes', codes)
    ]:
        f.write('export const ' + name + ' = {\n')
        for k, v in data.items():
            f.write('    ' + k + ': ' + json.dumps(v, separators=(',', ':')).replace('],[', '],\n        [') + ',\n')
        f.write('};\n')
