# Study for a 0.7.0 math profile

Not released. The game, the demo and `packages/0.6.0` keep the 0.6.0 rules. This page compares two candidates so that the next math version can be chosen on numbers.

```sh
python games/giltmaw/math/study.py            # 20,000,000 rounds per profile, about one minute
python games/giltmaw/math/study.py 0          # exact figures only
```

The script reads `game.yaml`, uses seed 7007 and writes no files. Its exact 0.6.0 return, 96.283386%, matches the model in `docs/math-0.6.0.json`.

## Candidates

Both keep the base game, the symbol values, seven free spins and the 1× · 2× · 3× · 5× strengths. They change three things:

- Chest and Crownfire awards multiply by the line strength during free spins.
- Free spin weights become S 320, C 140, E 180, T 140, K 160, O 60.
- The vault gains higher prizes. **A** adds 500× and 2,500×. **B** adds 500×, 1,500× and 5,000×.

## Results

| Measure | 0.6.0 | A · 2,500× | B · 5,000× |
| --- | ---: | ---: | ---: |
| Return, exact | 96.283% | 96.382% | 96.271% |
| Relic share of return in free spins, exact | 0.138% | 0.877% | 0.877% |
| Vault frequency, exact | 1 in 230 | 1 in 199 | 1 in 199 |
| Top vault prize, exact | 1 in 153,078 | 1 in 331,307 | 1 in 993,922 |
| Standard deviation | 6.08× | 7.31× | 7.93× |
| Any return | 25.69% | 25.68% | 25.68% |
| Median hunt | 12.4× | 11.5× | 11.5× |
| Hunts under 5× | 0.95% | 2.68% | 2.68% |
| Free spins that return zero | 19.57% | 20.80% | 20.80% |
| Round of 100× or more | 1 in 1,874 | 1 in 1,711 | 1 in 1,745 |
| Highest round seen | 1,284.1× | 2,700.9× | 5,200.9× |

Rows without *exact* come from the simulation. Its standard error on the return is 0.14 to 0.18 points, so use the exact return. Rows that depend on rare prizes, such as the deviation and the highest round, move between seeds.

## Trade-offs

- The higher ceiling costs little return because it is rare. The typical hunt pays slightly less: the median drops from 12.4× to 11.5×.
- Relics become 6.3 times more present in free spins, but still under 1% of the return.
- An earlier trial cut emeralds to 120 and raised keys to 200. Relics reached 1.5%, but zero-return free spins rose from 20% to 43%. It was rejected.
- The top prize of B falls about once per million rounds. A plain table of one million rows could miss it. B needs weighted rows or more rounds, and its declared maximum must be the highest row in the final table.

**Recommendation: B**, if a 5,000× maximum matters commercially. It keeps the feel of 0.6.0 and its maximum is ten times more frequent than one in ten million, the reference Engine gives for an obtainable maximum. Choose A if the table must stay at one million natural rows.

## Before release

Approve the profile, add the boosted relic rule to `game_calculations.py` and the journal, extend `audit.py` and the RGS checks to the new prizes, calibrate the return, and publish as 0.7.0 with new hashes.
