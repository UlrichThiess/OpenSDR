"""Gebietszuordnung aus den Originalverweisen, ohne Geocoding oder Textsuche."""


def add_regions(locations, rows, names, region_type=7):
    by_code = {r['LCD']: r for r in rows}
    regions = {r['LCD']: names.get(r.get('NID'), '') for r in rows
               if r.get('CLASS') == 'A' and r.get('TCD') == str(region_type)}
    regions = {code: name for code, name in regions.items() if name}
    membership = {code: set() for code in locations}
    for code, row in by_code.items():
        seen, current = set(), code
        while current and current not in seen:
            seen.add(current)
            if current in regions:
                membership[code].add(int(current))
                break
            current = by_code.get(current, {}).get('POL_LCD')
    # Strassen/Abschnitte koennen mehrere Regionen durchqueren. Die direkte
    # Gebietsangabe und die zugehoerigen Punkte gemeinsam beruecksichtigen.
    for code, row in by_code.items():
        if row.get('CLASS') != 'P':
            continue
        current = row.get('SEG_LCD') or row.get('ROA_LCD')
        seen = set()
        while current in by_code and current not in seen:
            seen.add(current)
            membership[current].update(membership[code])
            parent = by_code[current]
            current = parent.get('SEG_LCD') or parent.get('ROA_LCD')
    # Uebergeordnete Gebiete umfassen alle darin liegenden Regionen.
    for code in regions:
        current, seen = by_code[code].get('POL_LCD'), {code}
        while current in by_code and current not in seen:
            seen.add(current)
            membership[current].add(int(code))
            current = by_code[current].get('POL_LCD')
    for code, row in locations.items():
        row.append(sorted(membership[code]))
    return dict(sorted(regions.items(), key=lambda pair: int(pair[0])))
