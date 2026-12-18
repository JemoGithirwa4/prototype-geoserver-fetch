"""Upload one layer from config/layers/<layer>.json to GeoServer as a Shapefile.

Contract: spec 0001 (Upload script contract) and spec 0002 (How the Python
script reads the config, AC-7 to AC-9). Every field name, column, value and
bound comes from the layer config; nothing layer specific is written here.

Usage:
    python scripts/upload_layer.py [layer] [--source <csv>] [--dry-run]
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import re
import sys
import zipfile
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parents[1]
LAYERS_DIR = ROOT / "config" / "layers"
BUILD_DIR = ROOT / "scripts" / "build"
ROOT_ENV = ROOT / ".env"
SCRIPTS_ENV = ROOT / "scripts" / ".env"

LAYER_NAME = re.compile(r"^[a-z][a-z0-9_]{0,29}$")
FIELD_NAME = re.compile(r"^[a-z][a-z0-9_]{0,9}$")
HEX_COLOR = re.compile(r"^#[0-9A-Fa-f]{6}$")
MARKERS = ("divIcon", "circleMarker")
FIELD_TYPES = ("C",)
MAX_CHAR_WIDTH = 254

# ESRI WGS 84 WKT (spec 0001), so GeoServer matches the .prj to EPSG:4326.
PRJ_WKT = (
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",'
    'SPHEROID["WGS_1984",6378137.0,298.257223563]],'
    'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
)
CPG_TEXT = "UTF-8"
EXPECTED_SRS = "EPSG:4326"
SHAPE_EXTS = (".shp", ".shx", ".dbf", ".prj", ".cpg")

TIMEOUT = (10, 120)  # connect, read
AUTH_HINT = "check GEOSERVER_USER / GEOSERVER_PASSWORD in scripts/.env"


class ConfigError(Exception):
    pass


def die(message: str) -> None:
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(1)


# --------------------------------------------------------------------------
# Config (spec 0002, Key invariants, same checks as lib/layers/validate.ts)
# --------------------------------------------------------------------------


def parse_layer_config(raw: object, label: str) -> dict:
    """Validate a parsed layer config. Raises ConfigError naming the key path."""

    def fail(path: str, problem: str) -> None:
        raise ConfigError(f"layer config {label}: {path}: {problem}")

    def obj(v: object, path: str) -> dict:
        if v is None:
            fail(path, "missing")
        if not isinstance(v, dict):
            fail(path, "must be an object")
        return v

    def string(v: object, path: str) -> str:
        if v is None:
            fail(path, "missing")
        if not isinstance(v, str) or v == "":
            fail(path, "must be a non empty string")
        return v

    def number(v: object, path: str) -> float:
        if v is None:
            fail(path, "missing")
        if (
            isinstance(v, bool)
            or not isinstance(v, (int, float))
            or not math.isfinite(v)
        ):
            fail(path, "must be a finite number")
        return v

    def array(v: object, path: str) -> list:
        if v is None:
            fail(path, "missing")
        if not isinstance(v, list):
            fail(path, "must be an array")
        if len(v) == 0:
            fail(path, "must not be empty")
        return v

    root = obj(raw, "(root)")

    name = string(root.get("name"), "name")
    if not LAYER_NAME.match(name):
        fail("name", f"must match {LAYER_NAME.pattern}")
    string(root.get("title"), "title")
    string(root.get("description"), "description")
    string(root.get("source"), "source")

    geometry = obj(root.get("geometry"), "geometry")
    lon = string(geometry.get("lon"), "geometry.lon")
    lat = string(geometry.get("lat"), "geometry.lat")

    bounds = obj(root.get("bounds"), "bounds")
    south = number(bounds.get("south"), "bounds.south")
    north = number(bounds.get("north"), "bounds.north")
    west = number(bounds.get("west"), "bounds.west")
    east = number(bounds.get("east"), "bounds.east")
    for key, value, limit in (
        ("south", south, 90),
        ("north", north, 90),
        ("west", west, 180),
        ("east", east, 180),
    ):
        if not -limit <= value <= limit:
            fail(f"bounds.{key}", f"must be in [-{limit}, {limit}]")
    if south >= north:
        fail("bounds.south", "must be less than bounds.north")
    if west >= east:
        fail("bounds.west", "must be less than bounds.east")

    field_names: set[str] = set()
    for i, f in enumerate(array(root.get("fields"), "fields")):
        p = f"fields[{i}]"
        field = obj(f, p)
        column = string(field.get("column"), f"{p}.column")
        fname = string(field.get("name"), f"{p}.name")
        ftype = string(field.get("type"), f"{p}.type")
        string(field.get("label"), f"{p}.label")
        if not FIELD_NAME.match(fname):
            fail(f"{p}.name", f"must match {FIELD_NAME.pattern}")
        if fname in field_names:
            fail(f"{p}.name", f'duplicate field "{fname}"')
        field_names.add(fname)
        if ftype not in FIELD_TYPES:
            fail(f"{p}.type", 'must be "C"')
        if column in (lon, lat):
            fail(f"{p}.column", f'"{column}" is already a geometry column')

    for key in ("titleField", "typeField"):
        ref = string(root.get(key), key)
        if ref not in field_names:
            fail(key, f'"{ref}" is not a fields[].name')

    seen_values: set[str] = set()
    for i, v in enumerate(array(root.get("values"), "values")):
        p = f"values[{i}]"
        entry = obj(v, p)
        value = string(entry.get("value"), f"{p}.value")
        string(entry.get("label"), f"{p}.label")
        color = string(entry.get("color"), f"{p}.color")
        if value != value.strip():
            fail(f"{p}.value", "must be trimmed")
        if value in seen_values:
            fail(f"{p}.value", f'duplicate value "{value}"')
        seen_values.add(value)
        if not HEX_COLOR.match(color):
            fail(f"{p}.color", "must be #RRGGBB")

    marker = string(root.get("marker"), "marker")
    if marker not in MARKERS:
        fail("marker", f"must be one of {', '.join(MARKERS)}")

    return root


def pick_layer(requested: str | None) -> str:
    if requested:
        return requested
    stems = sorted(p.stem for p in LAYERS_DIR.glob("*.json"))
    if len(stems) == 1:
        return stems[0]
    if not stems:
        die(f"no layer configs in {LAYERS_DIR.relative_to(ROOT)}")
    die(f"several layer configs ({', '.join(stems)}): name one on the command line")
    return ""  # unreachable


def load_layer_config(layer: str) -> dict:
    """Read and validate config/layers/<layer>.json. Exits non zero on any error."""
    path = LAYERS_DIR / f"{layer}.json"
    label = f"{path.relative_to(ROOT)}"
    if not path.is_file():
        die(f"layer config {label}: file not found")
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        die(f"layer config {label}: (root): invalid JSON ({exc})")
    try:
        config = parse_layer_config(raw, label)
    except ConfigError as exc:
        die(str(exc))
    if path.stem != config["name"]:
        die(
            f'layer config {label}: name: "{config["name"]}" must equal the file stem "{path.stem}"'
        )
    return config


def check_source(config: dict, source_override: str | None) -> Path:
    """Resolve the CSV and check its header holds every column the config maps."""
    label = f"layer config {config['name']}"
    if source_override:
        source = Path(source_override).expanduser()
        source = source if source.is_absolute() else Path.cwd() / source
        key = "--source"
    else:
        source = ROOT / config["source"]
        key = "source"
    if not source.is_file():
        die(f"{label}: {key}: file not found: {source}")
    with source.open(encoding="utf-8-sig", newline="") as fh:
        header = next(csv.reader(fh), [])
    needed = [
        (f"fields[{i}].column", f["column"]) for i, f in enumerate(config["fields"])
    ]
    needed += [
        ("geometry.lon", config["geometry"]["lon"]),
        ("geometry.lat", config["geometry"]["lat"]),
    ]
    for path, column in needed:
        if column not in header:
            die(
                f'{label}: {path}: column "{column}" not in the CSV header of {source.name}'
            )
    return source


# --------------------------------------------------------------------------
# Rows and Shapefile
# --------------------------------------------------------------------------


def parse_coord(raw: str) -> float | None:
    try:
        value = float(raw)
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def read_rows(
    config: dict, source: Path
) -> tuple[list[tuple[float, float, list[str]]], list[str]]:
    """Return accepted (lon, lat, values) rows and the reject report lines."""
    fields = config["fields"]
    geometry = config["geometry"]
    bounds = config["bounds"]
    type_column = next(f["column"] for f in fields if f["name"] == config["typeField"])
    allowed = {v["value"] for v in config["values"]}

    accepted: list[tuple[float, float, list[str]]] = []
    rejects: list[str] = []
    with source.open(encoding="utf-8-sig", newline="") as fh:
        for n, row in enumerate(csv.DictReader(fh), start=1):
            reasons: list[str] = []
            values = [(row.get(f["column"]) or "").strip() for f in fields]
            for f, value in zip(fields, values):
                if value == "":
                    reasons.append(f"{f['column']} is empty")
            type_value = (row.get(type_column) or "").strip()
            if type_value != "" and type_value not in allowed:
                reasons.append(
                    f'{type_column} "{type_value}" is not one of the config values'
                )

            coords: dict[str, float] = {}
            for axis in ("lon", "lat"):
                column = geometry[axis]
                raw = (row.get(column) or "").strip()
                if raw == "":
                    reasons.append(f"{column} is empty")
                    continue
                value = parse_coord(raw)
                if value is None:
                    reasons.append(f'{column} "{raw}" is not a finite number')
                    continue
                coords[axis] = value
            if len(coords) == 2:
                lon, lat = coords["lon"], coords["lat"]
                inside = (
                    bounds["south"] <= lat <= bounds["north"]
                    and bounds["west"] <= lon <= bounds["east"]
                )
                if not inside:
                    reasons.append(f"point ({lat}, {lon}) is outside bounds")

            if reasons:
                rejects.append(f"row {n} (line {n + 1}): {'; '.join(reasons)}")
            else:
                accepted.append((coords["lon"], coords["lat"], values))
    return accepted, rejects


def write_shapefile(config: dict, rows: list[tuple[float, float, list[str]]]) -> Path:
    """Write <layer>.shp/.shx/.dbf/.prj/.cpg into scripts/build/<layer>/ and zip them."""
    import shapefile

    layer = config["name"]
    out_dir = BUILD_DIR / layer
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.iterdir():
        if old.is_file() and old.stem == layer:
            old.unlink()
    base = out_dir / layer

    writer = shapefile.Writer(str(base), shapeType=shapefile.POINT, encoding="utf-8")
    for i, f in enumerate(config["fields"]):
        width = max(
            (len(values[i].encode("utf-8")) for _, _, values in rows), default=1
        )
        writer.field(f["name"], f["type"], size=min(max(width, 1), MAX_CHAR_WIDTH))
    for lon, lat, values in rows:
        writer.point(lon, lat)
        writer.record(*values)
    writer.close()

    base.with_suffix(".prj").write_text(PRJ_WKT, encoding="ascii")
    base.with_suffix(".cpg").write_text(CPG_TEXT, encoding="ascii")

    zip_path = out_dir / f"{layer}.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for ext in SHAPE_EXTS:
            zf.write(base.with_suffix(ext), arcname=f"{layer}{ext}")
    return zip_path


# --------------------------------------------------------------------------
# GeoServer REST
# --------------------------------------------------------------------------


def load_settings() -> dict[str, str]:
    from dotenv import load_dotenv

    load_dotenv(ROOT_ENV)
    load_dotenv(SCRIPTS_ENV)
    homes = {
        "GEOSERVER_URL": ROOT_ENV,
        "GEOSERVER_WORKSPACE": ROOT_ENV,
        "GEOSERVER_USER": SCRIPTS_ENV,
        "GEOSERVER_PASSWORD": SCRIPTS_ENV,
    }
    settings: dict[str, str] = {}
    for key, home in homes.items():
        value = os.environ.get(key, "").strip()
        if not value:
            die(f"{key} is missing: set it in {home.relative_to(ROOT)}")
        settings[key] = value
    settings["GEOSERVER_URL"] = settings["GEOSERVER_URL"].rstrip("/")
    return settings


def redact(url: str) -> str:
    """Drop any user:password@ part so a URL is safe to print."""
    parts = urlsplit(url)
    netloc = parts.netloc.rsplit("@", 1)[-1]
    return urlunsplit(parts._replace(netloc=netloc))


def call(
    session,
    method: str,
    url: str,
    *,
    tolerate_404: bool = False,
    auth_hint: str = AUTH_HINT,
    **kw,
):
    import requests

    try:
        resp = session.request(method, url, timeout=TIMEOUT, **kw)
    except requests.RequestException as exc:
        die(f"{method} {redact(url)} failed: {type(exc).__name__}")
    print(f"{method} {redact(url)} -> {resp.status_code}")
    if resp.status_code in (401, 403):
        die(f"{method} {redact(url)} returned {resp.status_code}: {auth_hint}")
    if tolerate_404 and resp.status_code == 404:
        return resp
    try:
        resp.raise_for_status()
    except requests.HTTPError:
        die(f"{method} {redact(url)} returned {resp.status_code}")
    return resp


def upload(
    config: dict, settings: dict[str, str], zip_path: Path, accepted: int
) -> None:
    import requests

    base = settings["GEOSERVER_URL"]
    ws = settings["GEOSERVER_WORKSPACE"]
    layer = config["name"]
    rest = f"{base}/rest"

    with requests.Session() as session:
        session.auth = (settings["GEOSERVER_USER"], settings["GEOSERVER_PASSWORD"])

        # Workspace: create it when the GET says 404.
        resp = call(session, "GET", f"{rest}/workspaces/{ws}", tolerate_404=True)
        if resp.status_code == 404:
            resp = call(
                session,
                "POST",
                f"{rest}/workspaces",
                data=f"<workspace><name>{ws}</name></workspace>".encode(),
                headers={"Content-type": "text/xml"},
            )
            if resp.status_code != 201:
                die(
                    f"creating workspace {ws} returned {resp.status_code}, expected 201"
                )

        # Upload. configure=all publishes the layer; no featuretypes POST.
        put_url = (
            f"{rest}/workspaces/{ws}/datastores/{layer}/file.shp"
            "?configure=all&update=overwrite&charset=UTF-8"
        )
        with zip_path.open("rb") as body:
            call(
                session,
                "PUT",
                put_url,
                data=body,
                headers={"Content-type": "application/zip"},
            )

        # CRS check.
        ft_url = f"{rest}/workspaces/{ws}/datastores/{layer}/featuretypes/{layer}.json"
        srs = call(session, "GET", ft_url).json().get("featureType", {}).get("srs")
        if srs != EXPECTED_SRS:
            die(f"GeoServer did not match the .prj to {EXPECTED_SRS} (got {srs})")
        print(f"CRS ok: {srs}")

    # Anonymous read and count check (no auth).
    read_hint = f"check the data security rules for {ws}.*.r (anonymous read)"
    wfs_url = (
        f"{base}/{ws}/ows?service=WFS&version=1.0.0&request=GetFeature"
        f"&typeName={ws}:{layer}&outputFormat=application/json"
    )
    with requests.Session() as anon:
        resp = call(anon, "GET", wfs_url, auth_hint=read_hint)
    try:
        features = resp.json()["features"]
    except (ValueError, KeyError, TypeError):
        die(f"WFS answered without a GeoJSON body: {read_hint}")
    if len(features) != accepted:
        die(
            f"WFS returned {len(features)} features, expected {accepted}. "
            "Stale overwrite state: delete the store with recurse=true and run again (spec 0001)."
        )
    lon, lat = features[0]["geometry"]["coordinates"][:2]
    b = config["bounds"]
    if not (b["south"] <= lat <= b["north"] and b["west"] <= lon <= b["east"]):
        die(
            f"first WFS feature ({lon}, {lat}) is outside bounds: axis swap or wrong CRS"
        )
    print(f"WFS ok: {len(features)} features, first point inside bounds")


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Upload a layer from config/layers/ to GeoServer."
    )
    parser.add_argument(
        "layer", nargs="?", help="config name in config/layers/ (default: the only one)"
    )
    parser.add_argument(
        "--source", help="CSV to use instead of the config's source, for this run only"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="validate and build the zip, no REST call",
    )
    args = parser.parse_args(argv)

    layer = pick_layer(args.layer)
    # Credentials are needed only for the upload, but check them before any work.
    settings = None if args.dry_run else load_settings()

    config = load_layer_config(layer)
    source = check_source(config, args.source)

    if args.source and not args.dry_run:
        print(
            f"WARNING: --source without --dry-run: uploading {source} over the real layer "
            f"{settings['GEOSERVER_WORKSPACE']}:{layer} on {redact(settings['GEOSERVER_URL'])}"
        )

    accepted, rejects = read_rows(config, source)
    print(f"layer {layer}: source {source}")
    print(f"accepted {len(accepted)}, rejected {len(rejects)}")
    for line in rejects:
        print(f"  rejected {line}")
    if not accepted:
        die("no accepted rows, nothing to upload")

    zip_path = write_shapefile(config, accepted)
    print(f"wrote {zip_path.relative_to(ROOT)}")

    if args.dry_run:
        print("dry run: no REST call made")
        return 0

    upload(config, settings, zip_path, len(accepted))
    print(
        f"done: {layer} published with {len(accepted)} features, {len(rejects)} rejected"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
