"""Esporta i testi di app/i18n.py in web/src/i18n/base.json ({key: [en, it]})."""
import importlib.util, json, sys, types
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.modules['flask'] = types.SimpleNamespace(session={}, request=None)
spec = importlib.util.spec_from_file_location('i18n', ROOT / 'app/i18n.py'); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
(ROOT / 'web/src/i18n/base.json').write_text(json.dumps({k: list(v) for k, v in m.S.items()}, ensure_ascii=False, indent=0))
print(len(m.S), 'chiavi')
