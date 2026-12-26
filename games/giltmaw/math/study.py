"""Compares the released 0.6.0 rules with unreleased 0.7.0 profiles. Reads game.yaml, writes nothing."""
import json
import sys
from copy import deepcopy
from itertools import product
from math import comb, sqrt
from pathlib import Path

import numpy as np
import yaml

GAME = Path(__file__).resolve().parents[1]
SPEC = yaml.safe_load((GAME / 'game.yaml').read_text(encoding='utf-8'))
KEYS = 'SCETKO'
STRENGTH = np.array(SPEC['math']['multipliers'])


def profile(name, *, free=None, vault=None, boost=False):
    rules = deepcopy(SPEC['math'])
    if free:
        rules['weights']['free'] = dict(zip(KEYS, free))
    if vault:
        rules['vault'] = [dict(marks=m, weight=w) for m, w in vault]
    return dict(name=name, rules=rules, boost=boost)


PROFILES = [
    profile('0.6.0 released'),
    profile('A 2,500x', free=(320, 140, 180, 140, 160, 60), boost=True,
            vault=[(600, 7600), (1500, 1800), (4000, 480), (12000, 90), (50000, 24), (250000, 6)]),
    profile('B 5,000x', free=(320, 140, 180, 140, 160, 60), boost=True,
            vault=[(600, 77000), (1500, 17700), (4000, 4200), (12000, 820), (50000, 210), (150000, 50), (500000, 20)]),
]


def parts(rules, mode):
    """Exact mean of each award on one spin at 1x, in hundredths, and the sword line probability."""
    weights = rules['weights'][mode]
    p = {k: w / sum(weights.values()) for k, w in weights.items()}
    powers, fire, c, e = rules['powers'], rules['breath'], p['C'], p['E']
    line_hit = lambda k: 1 - (1 - p[k]**3)**4
    tail = lambda n: 1 - sum(comb(n, i) * e**i * (1-e)**(n-i) for i in range(fire['threshold']))
    orb = 1 - (1 - p['O']**3)**3
    lines = sum(4 * sum(v * p[s['id']]**n * (1-p[s['id']] if n < 5 else 1) for n, v in s['pays'].items())
                * (1 + (powers['orb']-1) * (1 if s['id'] == 'O' else orb)) for s in SPEC['symbols'])
    column, torch = 1 - (1-c)**4, p['T']**3
    front = column - (1-torch)**4 + (1-c-torch)**4
    return dict(lines=lines, chest=powers['chest'] * line_hit('K'),
                torch=(3*front + 2*column*line_hit('T')) * powers['ignite_column'],
                fire=fire['base']*tail(20) + fire['per_crown']*20*c*tail(19)), line_hit('S')


def exact(profile):
    rules = profile['rules']
    base, trigger = parts(rules, 'base')
    free, strike = parts(rules, 'free')
    state, strength = np.array([0., 1., 0., 0.]), 0.
    for _ in range(rules['hunt_spins']):
        strength += state @ STRENGTH
        state = np.array([0, state[1]*(1-strike), state[1]*strike + state[2]*(1-strike), state[2]*strike + state[3]])
    vault = state[3]
    strength += vault * STRENGTH[3]
    count = rules['hunt_spins'] + vault
    total = sum(t['weight'] for t in rules['vault'])
    gift = sum(t['marks'] * t['weight'] for t in rules['vault']) / total
    relic = (free['chest'] + free['torch']) * (strength if profile['boost'] else count)
    hunt = free['lines']*strength + relic + free['fire']*count + vault*gift
    return dict(rtp=(sum(base.values()) + trigger*hunt)/100, base=sum(base.values())/100, free=trigger*hunt/100,
                relics_in_free=trigger*relic/100, gift=trigger*vault*gift/100, hunt_1_in=1/trigger,
                vault_1_in=1/(trigger*vault), top=rules['vault'][-1]['marks']/100,
                top_gift_1_in=total/rules['vault'][-1]['weight']/(trigger*vault))


def row_table(rules, mode):
    weights = np.array([rules['weights'][mode][k] for k in KEYS], float)
    pays = {s['id']: s['pays'] for s in SPEC['symbols']}
    rows = np.array(list(product(range(6), repeat=5)))
    chance = (weights / weights.sum())[rows].prod(1)
    run = np.cumprod(rows == rows[:, :1], axis=1).sum(1)
    value = np.array([pays[KEYS[a]][n] if n > 2 else 0 for a, n in zip(rows[:, 0], run)])
    first = np.where(run > 2, rows[:, 0], -1)
    crowns = rows == KEYS.index('C')
    return dict(cdf=np.cumsum(chance), value=value, first=first, gems=(rows == KEYS.index('E')).sum(1),
                crowns=crowns.sum(1), mask=(crowns << np.arange(5)).sum(1))


BITS = np.array([bin(i).count('1') for i in range(32)])


def spins(rng, table, rules, strength, boost):
    pick = np.minimum(np.searchsorted(table['cdf'], rng.random((len(strength), 4))), 7775)
    first = table['first'][pick]
    has = lambda k: (first == KEYS.index(k)).any(1)
    lines = table['value'][pick].sum(1) * strength * np.where(has('O'), rules['powers']['orb'], 1)
    lit = BITS[np.bitwise_or.reduce(table['mask'][pick], axis=1)]
    relic = has('K') * rules['powers']['chest'] + has('T') * lit * rules['powers']['ignite_column']
    burn = table['gems'][pick].sum(1) >= rules['breath']['threshold']
    fire = burn * (rules['breath']['base'] + rules['breath']['per_crown'] * table['crowns'][pick].sum(1))
    return lines + relic * (strength if boost else 1) + fire, has('S')


def simulate(profile, rounds, seed=7007):
    rules, boost, rng = profile['rules'], profile['boost'], np.random.default_rng(seed)
    base, free = row_table(rules, 'base'), row_table(rules, 'free')
    marks, prizes = [], np.array([t['marks'] for t in rules['vault']])
    weights = np.array([t['weight'] for t in rules['vault']], float)
    hunts, blank, spun, broke_at = [], 0, 0, 0
    for start in range(0, rounds, 1_000_000):
        n = min(1_000_000, rounds - start)
        total, sword = spins(rng, base, rules, np.ones(n, int), False)
        live = np.flatnonzero(sword)
        broken, won = np.ones(len(live), int), total[live].copy()
        for _ in range(rules['hunt_spins']):
            got, hit = spins(rng, free, rules, STRENGTH[broken], boost)
            won, broken = won + got, np.minimum(3, broken + hit)
            blank, spun = blank + (got == 0).sum(), spun + len(got)
        inside = np.flatnonzero(broken == 3)
        got, _ = spins(rng, free, rules, STRENGTH[broken[inside]], boost)
        won[inside] += got + rng.choice(prizes, len(inside), p=weights/weights.sum())
        spun += len(inside)
        total[live] = won
        marks.append(total)
        hunts.append(won)
    x, h = np.concatenate(marks) / 100, np.concatenate(hunts) / 100
    return dict(rounds=rounds, rtp=x.mean(), error=x.std()/sqrt(rounds), std=x.std(), any=(x > 0).mean(), above=(x > 1).mean(),
                hunt_median=np.median(h), hunt_under_5=(h < 5).mean(), blank_free=blank/spun, highest=x.max(),
                **{f'over_{t}_1_in': 1/max((x >= t).mean(), 1e-12) for t in (100, 500, 1000)})


if __name__ == '__main__':
    rounds = int(sys.argv[1]) if len(sys.argv) > 1 else 20_000_000
    for item in PROFILES:
        out = dict(profile=item['name'], exact=exact(item), simulated=simulate(item, rounds) if rounds else None)
        print(json.dumps(out, indent=1, default=float))
