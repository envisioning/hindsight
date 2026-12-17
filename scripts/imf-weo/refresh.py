"""Add one new WEO edition to data/raw/imf-weo/ and re-capture realized.json from it (#58 yearly refresh).

build.py rebuilds every edition from the historical xlsx and the DataMapper API, both on www.imf.org, which can
answer HTTP 403 to scripted requests. This script uses only the IMF SDMX 3.0 API (api.imf.org) and changes no
existing edition file: it writes <edition>.json, replaces `entries` and the vintage fields of realized.json
(keeps `india_calendar_year`), and appends a PROGRESS.md row. INDEX.md is edited by hand.

Usage: python3 refresh.py <edition YYYY-MM> <dataflow> [--check <earlier edition> <its archived dataflow>]
  dataflow: the live `WEO` flow until the IMF archives the edition as WEO_<YYYY>_<MON>_VINTAGE.
  --check: compare an already captured edition with the archived vintage flow (1-decimal match), to confirm
           the economy mapping before writing.
Python 3, standard library only. The downloaded SDMX responses are written next to this script (gitignored).
"""
import datetime, json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'data', 'raw', 'imf-weo')
API = 'https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/%s/+/%s.NGDP_RPCH.A?attributes=all'
# (display name, SDMX code), the same 11 economies and order as build.py
ECON = [('World', 'G001'), ('Advanced economies', 'G110'), ('Emerging market and developing economies', 'G200'),
        ('United States', 'USA'), ('Euro area', 'G163'), ('China', 'CHN'), ('India', 'IND'), ('Brazil', 'BRA'),
        ('Japan', 'JPN'), ('Germany', 'DEU'), ('United Kingdom', 'GBR')]
FIRST_REALIZED = 1990


def fetch(flow):
    url = API % (flow, '+'.join(c for _, c in ECON))
    raw = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120).read()
    open(os.path.join(HERE, 'sdmx_%s.json' % flow), 'wb').write(raw)
    d = json.loads(raw)['data']
    st = d['structures'][0]
    cids = [v['id'] for v in st['dimensions']['series'][0]['values']]
    yrs = [int(v['value']) for v in st['dimensions']['observation'][0]['values']]
    series = {}
    for k, s in d['dataSets'][0]['series'].items():
        series[cids[int(k.split(':')[0])]] = {yrs[int(o)]: float(v[0]) for o, v in s['observations'].items() if v[0] not in (None, '', 'NA')}
    ds_attr = {}
    vals = d['dataSets'][0].get('attributes') or []
    for i, a in enumerate(st['attributes'].get('dataSet', [])):
        v = vals[i] if i < len(vals) else None
        if isinstance(v, list) and v:
            ds_attr[a['id']] = v[0]
    return url.split('?')[0], series, ds_attr


def check(edition, flow):
    _, series, _ = fetch(flow)
    old = json.load(open(os.path.join(OUT, edition + '.json')))
    code = dict(ECON)
    bad = [(e['economy'], e['target_year'], e['value'], series[code[e['economy']]].get(e['target_year']))
           for e in old['entries'] if round(series[code[e['economy']]].get(e['target_year'], 1e9), 1) != round(e['value'], 1)]
    print('check %s vs %s: %d entries, %d differ at 1 decimal %s' % (edition, flow, len(old['entries']), len(bad), bad))
    return not bad


def main():
    edition, flow = sys.argv[1], sys.argv[2]
    if '--check' in sys.argv:
        i = sys.argv.index('--check')
        if not check(sys.argv[i + 1], sys.argv[i + 2]):
            sys.exit('mapping check failed; nothing written')
    url, series, attr = fetch(flow)
    pub = str(attr.get('PUBLICATION_DATE', ''))[:10]
    assert pub[:7] == edition, 'dataflow %s has PUBLICATION_DATE %s, not edition %s' % (flow, pub, edition)
    yr = int(edition[:4])
    season = 'S' if int(edition[5:]) <= 6 else 'F'
    month = 'April' if season == 'S' else 'October'
    entries, missing = [], []
    for name, code in ECON:
        for ty, h in ((yr, 'current_year'), (yr + 1, 'next_year')):
            v = series.get(code, {}).get(ty)
            if v is None:
                missing.append('%s %d' % (name, ty))
                continue
            entries.append({'economy': name, 'economy_code': code, 'metric': 'real GDP growth', 'target_year': ty, 'horizon': h,
                            'value': round(v, 3), 'unit': '%', 'label': '%s.NGDP_RPCH.A' % code,
                            'source_url': API.split('?')[0] % (flow, code), 'confidence': 'high'})
    notes = ['IMF SDMX 3.0 API, dataflow IMF.RES:%s, indicator NGDP_RPCH, dataset PUBLICATION_DATE %s (the %s %d WEO).' % (flow, pub, month, yr),
             'Values are annual percent change, rounded here to 3 decimals from the source value.',
             'Group aggregates use the country composition at the time of the vintage.']
    if flow == 'WEO':
        notes.append('Captured from the live WEO dataflow before the IMF archived this edition as a vintage dataflow; a later WEO release replaces the live values.')
    if missing:
        notes.append('Not in source for this vintage: ' + ', '.join(missing) + '.')
    ed = {'edition': edition, 'published': edition, 'publisher': 'International Monetary Fund', 'series': 'World Economic Outlook',
          'source_vintage': '%s%d' % (season, yr), 'status': 'complete' if not missing else 'partial',
          'sources': [url.replace('+'.join(c for _, c in ECON), '*')], 'entries': entries, 'notes': ' '.join(notes)}
    json.dump(ed, open(os.path.join(OUT, edition + '.json'), 'w'), indent=1, ensure_ascii=False)

    last = yr - 1  # the edition's current year is a projection
    path = os.path.join(OUT, 'realized.json')
    old = json.load(open(path))
    real = {'source': 'IMF World Economic Outlook (%s %d), via IMF SDMX 3.0 API' % (month, yr), 'vintage': edition,
            'vintage_published': pub, 'source_url': url, 'metric': 'real GDP growth', 'unit': '%',
            'notes': ('Latest values from the %s %d WEO (dataflow IMF.RES:%s). Years up to %d only; %d onward are projections and are excluded. '
                      'Values for %d can still be IMF staff estimates, and all values are subject to later revision. Group aggregates use the '
                      '%s %d country composition (current membership), not the composition at the time of each forecast. Values are rounded '
                      'here to 3 decimals from the source value.') % (month, yr, flow, last, yr, last, month, yr),
            'entries': []}
    for name, code in ECON:
        for y in range(FIRST_REALIZED, last + 1):
            v = series.get(code, {}).get(y)
            if v is None:
                continue
            real['entries'].append({'economy': name, 'economy_code': code, 'target_year': y, 'value': round(v, 3), 'unit': '%',
                                    'confidence': 'high' if y < last else 'medium',
                                    **({'note': 'Latest-year value; may be an IMF staff estimate.'} if y == last else {})})
    if 'india_calendar_year' in old:
        real['india_calendar_year'] = old['india_calendar_year']
    json.dump(real, open(path, 'w'), indent=1, ensure_ascii=False)

    prog = os.path.join(OUT, 'PROGRESS.md')
    lines = [l for l in open(prog).read().splitlines() if not l.startswith('| %s |' % edition)]
    lines.append('| %s | %s | %d entries | %s |' % (edition, ed['status'], len(entries), datetime.datetime.now().strftime('%Y-%m-%d %H:%M')))
    open(prog, 'w').write('\n'.join(lines) + '\n')
    print('%s: %d entries, missing %s; realized %d rows (%d to %d)' % (edition, len(entries), missing, len(real['entries']), FIRST_REALIZED, last))


if __name__ == '__main__':
    main()
