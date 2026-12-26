import json
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parent
version = json.loads((root / 'package.json').read_bytes())['version']
packages = root / 'packages' / version
report = json.loads((root / f'docs/math-{version}.json').read_bytes())


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


expected = {
    f'Jadefang-engine-{version}.zip': {'index.html': digest(root / 'dist/engine/index.html')},
    f'Jadefang-math-{version}.zip': report['artifact']['hashes'],
    f'Jadefang-operator-{version}.zip': {
        p.name: digest(p) for p in (root / 'operator').iterdir() if p.suffix in {'.png', '.svg', '.webp'}
    },
}
rows = (packages / 'SHA256SUMS').read_text(encoding='ascii').splitlines()
if sorted(rows) != sorted(f'{digest(packages / name)}  {name}' for name in expected):
    raise ValueError('SHA256SUMS does not match the three release archives')
for name, members in expected.items():
    with ZipFile(packages / name) as archive:
        if sorted(archive.namelist()) != sorted(members):
            raise ValueError(f'{name}: missing, duplicate or unexpected files')
        for path, checksum in members.items():
            if sha256(archive.read(path)).hexdigest() != checksum:
                raise ValueError(f'{name}: stale or changed {path}')
    print(f'{name}: verified {len(members)} files')
