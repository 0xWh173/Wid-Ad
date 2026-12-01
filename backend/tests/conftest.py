import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_wifiguard.db"
    from app.config import settings
    from app.database import init_db
    from app.monitor_service import engine

    monkeypatch.setattr(settings, "database_path", str(db_file))
    settings.ensure_dirs()
    init_db(str(db_file))
    engine.attack_detector = engine.attack_detector.__class__()
    yield tmp_path
