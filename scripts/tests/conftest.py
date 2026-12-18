"""Shared fixtures for the upload script tests.

Every test runs in a sandbox: the script's ROOT, config, build and env paths
point into pytest's tmp_path, GEOSERVER_* env vars are cleared, and both raw
sockets and requests.Session are blocked. A test that wants HTTP installs a
FakeSession through the `fake_http` fixture; nothing ever reaches a real server.
"""

from __future__ import annotations

import copy
import csv
import json
import shutil
import socket
import sys
from pathlib import Path

import pytest
import requests

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = SCRIPTS_DIR.parent
sys.path.insert(0, str(SCRIPTS_DIR))

import upload_layer

REAL_CONFIG = REPO_ROOT / "config" / "layers" / "health_facilities.json"
REAL_CSV = REPO_ROOT / "data" / "Ethiopia_healthfacilities.csv"

FAKE_URL = "https://geoserver.example.test/geoserver"
FAKE_WS = "ws_test"
FAKE_USER = "fake_user_9f3a"
FAKE_PASSWORD = "fake_password_7c21"

HEADER = [
    "Hospital",
    "Latitude",
    "Longitude",
    "VL_Facility_Type",
    "New_Latitude",
    "New_Longitude",
]

VALID_CONFIG = {
    "name": "health_facilities",
    "title": "Test layer",
    "description": "A layer used by the tests.",
    "source": "data/facilities.csv",
    "geometry": {"lon": "New_Longitude", "lat": "New_Latitude"},
    "bounds": {"south": 3, "north": 15, "west": 33, "east": 48},
    "fields": [
        {"column": "Hospital", "name": "name", "type": "C", "label": "Facility"},
        {
            "column": "VL_Facility_Type",
            "name": "vl_type",
            "type": "C",
            "label": "VL facility type",
        },
    ],
    "titleField": "name",
    "typeField": "vl_type",
    "values": [
        {"value": "Diagnosis Only", "label": "Diagnosis Only", "color": "#984EA3"},
        {
            "value": "Diagnosis and Treatment",
            "label": "Diagnosis and Treatment",
            "color": "#4DAF4A",
        },
    ],
    "marker": "divIcon",
}


def _blocked(*_args, **_kwargs):
    raise AssertionError("network access attempted in a test")


@pytest.fixture(autouse=True)
def sandbox(tmp_path, monkeypatch):
    """Point every path the script touches at tmp_path and block the network."""
    root = tmp_path / "repo"
    (root / "config" / "layers").mkdir(parents=True)
    (root / "data").mkdir()
    (root / "scripts").mkdir()
    root_env = root / ".env"
    scripts_env = root / "scripts" / ".env"
    root_env.write_text("", encoding="utf-8")
    scripts_env.write_text("", encoding="utf-8")

    monkeypatch.setattr(upload_layer, "ROOT", root)
    monkeypatch.setattr(upload_layer, "LAYERS_DIR", root / "config" / "layers")
    monkeypatch.setattr(upload_layer, "BUILD_DIR", root / "scripts" / "build")
    monkeypatch.setattr(upload_layer, "ROOT_ENV", root_env)
    monkeypatch.setattr(upload_layer, "SCRIPTS_ENV", scripts_env)
    for key in (
        "GEOSERVER_URL",
        "GEOSERVER_WORKSPACE",
        "GEOSERVER_USER",
        "GEOSERVER_PASSWORD",
    ):
        monkeypatch.delenv(key, raising=False)

    monkeypatch.setattr(socket.socket, "connect", _blocked)
    monkeypatch.setattr(socket, "create_connection", _blocked)
    monkeypatch.setattr(requests, "Session", _blocked)
    return root


@pytest.fixture
def config():
    """A fresh, valid layer config dict (deep copy, safe to mutate)."""
    return copy.deepcopy(VALID_CONFIG)


@pytest.fixture
def write_csv(tmp_path):
    """Write rows (lists of cells) under HEADER as UTF-8 with BOM; return the path."""

    def _write(rows, name="facilities.csv", header=HEADER, directory=None):
        path = (directory or tmp_path) / name
        with path.open("w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow(header)
            writer.writerows(rows)
        return path

    return _write


@pytest.fixture
def install_layer(sandbox):
    """Write a config (and optionally a CSV at its source) into the sandbox."""

    def _install(cfg, stem=None, csv_from=None):
        path = sandbox / "config" / "layers" / f"{stem or cfg['name']}.json"
        path.write_text(json.dumps(cfg), encoding="utf-8")
        if csv_from is not None:
            target = sandbox / cfg["source"]
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(csv_from, target)
        return path

    return _install


@pytest.fixture
def real_layer(install_layer):
    """The committed health_facilities config and CSV, copied into the sandbox."""
    cfg = json.loads(REAL_CONFIG.read_text(encoding="utf-8"))
    install_layer(cfg, csv_from=REAL_CSV)
    return cfg


# --------------------------------------------------------------------------
# Fake HTTP
# --------------------------------------------------------------------------


def make_response(status, body=b"", url="", json_body=None):
    """A real requests.Response, so raise_for_status and json behave for real."""
    resp = requests.Response()
    resp.status_code = status
    resp.url = url
    resp.reason = "fake"
    if json_body is not None:
        body = json.dumps(json_body).encode("utf-8")
    resp._content = body
    resp.encoding = "utf-8"
    return resp


class FakeHTTP:
    """Scripted responses shared by every FakeSession the code opens."""

    def __init__(self):
        self.script: list[tuple[str, str, object]] = []
        self.calls: list[dict] = []

    def expect(self, method, url_part, status=200, json_body=None, body=b""):
        self.script.append((method, url_part, (status, json_body, body)))
        return self

    def session_factory(self):
        http = self

        class FakeSession:
            def __init__(self):
                self.auth = None

            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def request(self, method, url, **kw):
                http.calls.append(
                    {"method": method, "url": url, "auth": self.auth, **kw}
                )
                if not http.script:
                    raise AssertionError(f"unexpected request {method} {url}")
                want_method, want_part, outcome = http.script.pop(0)
                assert method == want_method, (method, url)
                assert want_part in url, (want_part, url)
                if isinstance(outcome, BaseException):
                    raise outcome
                status, json_body, body = outcome
                return make_response(status, body, url, json_body)

        return FakeSession

    def fail_next(self, method, url_part, exc):
        self.script.append((method, url_part, exc))
        return self

    @property
    def methods(self):
        return [c["method"] for c in self.calls]


@pytest.fixture
def fake_http(monkeypatch):
    http = FakeHTTP()
    monkeypatch.setattr(requests, "Session", http.session_factory())
    return http


@pytest.fixture
def settings():
    return {
        "GEOSERVER_URL": FAKE_URL,
        "GEOSERVER_WORKSPACE": FAKE_WS,
        "GEOSERVER_USER": FAKE_USER,
        "GEOSERVER_PASSWORD": FAKE_PASSWORD,
    }


@pytest.fixture
def fake_env(monkeypatch, settings):
    """Fake GeoServer settings in the environment (never the real .env files)."""
    for key, value in settings.items():
        monkeypatch.setenv(key, value)
    return settings


def feature_collection(n, lon=37.3, lat=11.5):
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {"name": f"F{i}", "vl_type": "Diagnosis Only"},
            }
            for i in range(n)
        ],
    }
