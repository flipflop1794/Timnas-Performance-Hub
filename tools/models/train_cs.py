"""Trains the starting numbers of the CS2 model (src/core/model_world.js) from public match data.

Data: ESTA, the Esports Trajectory and Actions dataset (P. Xenopoulos and C. Silva, 2022, arXiv 2209.09861),
https://github.com/pnxenopoulos/esta, licence CC BY-SA 4.0. Only the LAN maps are used (data/lan, 680 files, 1.7 GB).
The dataset is not in this repository; only counts and weights leave this script, and no player names.

    git clone --filter=blob:none --sparse https://github.com/pnxenopoulos/esta && cd esta && git sparse-checkout set data/lan
    python3 -I tools/models/train_cs.py /path/to/esta/data/lan research_notes/models/cs2_esta.json

What it does: reads every round, counts per team and map who killed first, whether the man advantage became a round, pistols,
sides and plants; fits the weights of a map win (logistic regression); and tests them on events left out of the training.
"""
import collections, json, lzma, math, os, sys
from multiprocessing import Pool

# Winners of the events whose final is in the data (the other events are regional stages without a final).
CHAMPIONS = {('PGL Major Antwerp 2022', 'FaZe Clan'), ('ESL Pro League Season 15', 'FaZe Clan'), ('IEM Katowice 2022', 'FaZe Clan'),
             ('PGL Major Stockholm 2021', 'Natus Vincere'), ('IEM Cologne 2021', 'Natus Vincere'), ('IEM Winter 2021', 'Team Vitality'),
             ('BLAST Premier Fall Final 2021', 'NAVI GGBET')}


def read(path):
    """One map file to plain counts for its two teams."""
    with lzma.open(path) as f:
        x = json.load(f)
    rounds = []
    for r in x.get('gameRounds') or []:
        if r.get('isWarmup') or r.get('winningSide') not in ('CT', 'T') or not r.get('ctTeam') or not r.get('tTeam') or r['ctTeam'] == r['tTeam']:
            continue
        kills = sorted((k['seconds'], k.get('attackerSide'), k.get('victimSide')) for k in r.get('kills') or []
                       if not k.get('isSuicide') and not k.get('isTeamkill') and k.get('attackerSide') != k.get('victimSide') and k.get('attackerSide') in ('CT', 'T'))
        plant = any(b.get('bombAction') == 'plant' for b in r.get('bombEvents') or [])
        rounds.append((r['winningSide'], r['ctTeam'], r['tTeam'], kills, plant))
    names = collections.Counter(t for _, a, b, _, _ in rounds for t in (a, b)).most_common(2)
    if len(names) < 2:
        return None
    A, B = sorted(n for n, _ in names)
    rounds = [r for r in rounds if {r[1], r[2]} == {A, B}]
    won = collections.Counter(ct if w == 'CT' else t for w, ct, t, _, _ in rounds)
    if len(rounds) < 16 or max(won[A], won[B]) < 16 or won[A] == won[B]:
        return None   # not finished
    S = {A: collections.Counter(), B: collections.Counter()}
    half = 0
    for i, (w, ct, t, kills, plant) in enumerate(rounds):
        winner, loser = (ct, t) if w == 'CT' else (t, ct)
        S[ct]['ctr'] += 1; S[t]['tr'] += 1; S[winner]['ctw' if w == 'CT' else 'tw'] += 1; S[winner]['w'] += 1
        if i in (0, 15):
            S[winner]['p1' if i == 0 else 'p2'] = 1
        if i < 15 and winner == A:
            half += 1
        if kills:
            first = kills[0][1]; F, O = (ct, t) if first == 'CT' else (t, ct)
            traded = any(k[1] != first and k[0] - kills[0][0] <= 5 for k in kills[1:])
            S[F]['fk'] += 1; S[O]['fd'] += 1; S[F]['fkw'] += winner == F; S[O]['fdw'] += winner == O
            S[O]['traded'] += traded; S[O]['tradedw'] += traded and winner == O
        if plant:
            S[t]['pl'] += 1; S[t]['plw'] += winner == t
    return {'event': x.get('competitionName'), 'A': A, 'B': B, 'rounds': len(rounds), 'half': half - (15 - half), 'a': dict(S[A]), 'b': dict(S[B]), 'win': int(won[A] > won[B])}


def safe(path):
    try:
        return read(path)
    except Exception as e:   # a damaged file is skipped, and counted
        return {'error': f'{os.path.basename(path)}: {e}'}


def sig(z):
    return 1 / (1 + math.exp(-max(-30, min(30, z))))


def solve(M, v):
    n = len(v); A = [row[:] + [v[i]] for i, row in enumerate(M)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(A[r][i])); A[i], A[p] = A[p], A[i]
        for r in range(n):
            if r != i:
                f = A[r][i] / A[i][i]
                A[r] = [x - f * y for x, y in zip(A[r], A[i])]
    return [A[i][n] / A[i][i] for i in range(n)]


def fit(X, y):
    """Logistic regression without intercept (the two teams are interchangeable), with standard errors."""
    d = len(X[0]); b = [0.0] * d
    for _ in range(60):
        g = [0.0] * d; H = [[1e-9 if i == j else 0.0 for j in range(d)] for i in range(d)]
        for x, t in zip(X, y):
            p = sig(sum(a * c for a, c in zip(b, x)))
            for i in range(d):
                g[i] += (t - p) * x[i]
                for j in range(d):
                    H[i][j] += p * (1 - p) * x[i] * x[j]
        step = solve(H, g); b = [a + s for a, s in zip(b, step)]
        if max(map(abs, step)) < 1e-10:
            break
    se = [math.sqrt(solve(H, [1.0 if i == j else 0.0 for i in range(d)])[j]) for j in range(d)]
    return b, se


def apart(sides, least=12):
    """How far teams really lie from each other on each point, once the luck of the draw is taken out, and how closely the
    points go together. It tells the hub how much a handful of games may move its opinion of a team (`trust`)."""
    T = collections.defaultdict(collections.Counter)
    for _, name, s, w in sides:
        T[name].update(s); T[name]['maps'] += 1; T[name]['won'] += w
    big = [t for t in T.values() if t['maps'] >= least]; mean = lambda xs: sum(xs) / len(xs)
    parts = {'fk': lambda t: (t['fk'], t['fk'] + t['fd']), 'conv': lambda t: (t['fkw'], t['fk']), 'sal': lambda t: (t['fdw'], t['fd']), 'ct': lambda t: (t['ctw'], t['ctr']), 't': lambda t: (t['tw'], t['tr']), 'pistol': lambda t: (t['p1'] + t['p2'], 2 * t['maps'])}
    level = {k: [a / b for a, b in map(f, big)] for k, f in parts.items()}
    # Rounds of one map are not independent: they scatter 1.5 times as much as separate coin throws. The two pistols do not.
    luck = {k: mean([(a / b) * (1 - a / b) / b * (1 if k == 'pistol' else 1.5) for a, b in map(f, big)]) for k, f in parts.items()}
    sd = lambda xs: math.sqrt(mean([(x - mean(xs)) ** 2 for x in xs]))
    cor = lambda x, y: mean([(a - mean(x)) * (b - mean(y)) for a, b in zip(x, y)]) / (sd(x) * sd(y))
    return {'teams': len(big), 'maps_at_least': least, 'sd': {k: round(math.sqrt(max(0, sd(v) ** 2 - luck[k])), 4) for k, v in level.items()},
            'go_together': {f'{a}~{b}': round(cor(level[a], level[b]), 2) for a, b in (('fk', 'conv'), ('fk', 'sal'), ('conv', 'sal'), ('ct', 't'))}}


def main(folder, out):
    files = [os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith('.xz')]
    with Pool() as pool:
        read_all = list(pool.imap(safe, files, chunksize=4))
    maps = [m for m in read_all if m and 'error' not in m]
    row = [{'y': m['win'], 'event': m['event'], 'p1': m['a'].get('p1', 0) - m['b'].get('p1', 0), 'p2': m['a'].get('p2', 0) - m['b'].get('p2', 0),
            'fk': (m['a'].get('fk', 0) / (m['a'].get('fk', 0) + m['b'].get('fk', 0)) - .5) * 10} for m in maps]
    keys = ['p1', 'p2', 'fk']; X = lambda rs: [[r[k] for k in keys] for r in rs]
    b, se = fit(X(row), [r['y'] for r in row])
    p1, sp1 = fit([[r['p1']] for r in row], [r['y'] for r in row]); p2, sp2 = fit([[r['p1'], r['p2']] for r in row], [r['y'] for r in row])
    b3, se3 = fit([[r['p1'], r['p2'], (r['fk'] > 0) - (r['fk'] < 0)] for r in row], [r['y'] for r in row])
    # The exam: each event is called by a model trained on the other events only.
    calls = []
    for e in sorted({r['event'] for r in row}):
        w, _ = fit(X([r for r in row if r['event'] != e]), [r['y'] for r in row if r['event'] != e])
        calls += [(sig(sum(a * r[k] for a, k in zip(w, keys))), r['y'], r['p1']) for r in row if r['event'] == e]
    n = len(calls); right = sum((p > .5) == (y == 1) for p, y, _ in calls) / n; pistol = sum((q > 0) == (y == 1) for _, y, q in calls) / n
    bins = [[0, 0.0, 0] for _ in range(5)]
    for p, y, _ in calls:
        q = bins[min(4, int(p * 5))]; q[0] += 1; q[1] += p; q[2] += y
    sides = [(m['event'], m[t], m[s], w) for m in maps for t, s, w in (('A', 'a', m['win']), ('B', 'b', 1 - m['win']))]

    def level(rows):
        S = collections.Counter(); won = 0
        for _, _, s, w in rows:
            S.update(s); won += w
        r = lambda a, c: round(S[a] / S[c], 4)
        return {'maps': len(rows), 'won': round(won / len(rows), 3), 'fk': round(S['fk'] / (S['fk'] + S['fd']), 4), 'conv': r('fkw', 'fk'), 'sal': r('fdw', 'fd'), 'ct': r('ctw', 'ctr'), 't': r('tw', 'tr'),
                'p1': round(S['p1'] / len(rows), 4), 'p2': round(S['p2'] / len(rows), 4), 'traded': r('traded', 'fd'), 'plant': r('plw', 'pl')}
    S = collections.Counter()
    for _, _, s, _ in sides:
        S.update(s)
    more = [(r['fk'] > 0) == (r['y'] == 1) for r in row if r['fk']]; both = [(r['p1'] > 0) == (r['y'] == 1) for r in row if r['p1'] == r['p2'] and r['p1']]
    halves = collections.defaultdict(lambda: [0, 0])
    for m in maps:
        h = halves[abs(m['half'])]; h[0] += 1; h[1] += (m['half'] > 0) == (m['win'] == 1)
    result = {
        'source': 'ESTA dataset, Xenopoulos and Silva (2022), CC BY-SA 4.0, https://github.com/pnxenopoulos/esta, data/lan', 'made_by': 'tools/models/train_cs.py',
        'files': len(files), 'maps': len(maps), 'left_out': len(files) - len(maps), 'rounds': sum(m['rounds'] for m in maps), 'events': len({m['event'] for m in maps}),
        'worth_after_what_came_before': {'p1': [round(p1[0], 3), round(sp1[0], 3)], 'p2': [round(p2[1], 3), round(sp2[1], 3)]},
        'weights': {k: [round(x, 3), round(s, 3)] for k, x, s in zip(['p1', 'p2', 'fk_per_10_points'], b, se)}, 'weights_first_kill_as_sign': {k: [round(x, 3), round(s, 3)] for k, x, s in zip(keys, b3, se3)},
        'exam_on_events_left_out': {'maps': n, 'right': round(right, 3), 'first_pistol_alone': round(pistol, 3), 'log_loss': round(-sum(math.log(p if y else 1 - p) for p, y, _ in calls) / n, 4),
                                    'calibration': [[round(q[1] / q[0], 2), round(q[2] / q[0], 2), q[0]] for q in bins if q[0]]},
        'everybody': level(sides), 'champions': level([s for s in sides if (s[0], s[1]) in CHAMPIONS]), 'champion_events': len(CHAMPIONS),
        'teams_apart': apart(sides),
        'counts': {'more_first_kills_won': [sum(more), len(more)], 'first_pistol_won': [sum((r['p1'] > 0) == (r['y'] == 1) for r in row), len(row)], 'second_pistol_won': [sum((r['p2'] > 0) == (r['y'] == 1) for r in row), len(row)], 'both_pistols_won': [sum(both), len(both)],
                   'round_won_after_losing_first_player_traded': [S['tradedw'], S['traded']], 'round_won_after_losing_first_player_not_traded': [S['fdw'] - S['tradedw'], S['fd'] - S['traded']],
                   'map_won_by_half_time_lead': {str(k): [v[1], v[0]] for k, v in sorted(halves.items()) if k}},
    }
    with open(out, 'w') as f:
        json.dump(result, f, indent=1); f.write('\n')
    print(json.dumps(result, indent=1))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
