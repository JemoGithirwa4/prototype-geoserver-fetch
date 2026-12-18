"""Shapefile output: field order and widths, .cpg/.prj, the zip, the real CSV.

covers: AC-8 (DBF fields name C 44 / vl_type C 23, .cpg, .prj), AC-9 (dry run 59/0,
the 5 bad row fixture rejected with no REST call)
"""

from __future__ import annotations

import csv
import zipfile

import pytest
import shapefile
import upload_layer
from conftest import REAL_CSV
from upload_layer import write_shapefile

ESRI_WGS84 = (
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",'
    'SPHEROID["WGS_1984",6378137.0,298.257223563]],'
    'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
)
ACCENTED = "Tefera Hailu Mémorial Hospital"  # 30 characters, 31 UTF-8 bytes
OK_TYPE = "Diagnosis and Treatment"


def dbf_fields(path):
    with shapefile.Reader(str(path), encoding="utf-8") as reader:
        return [[f[0], f[1], f[2], f[3]] for f in reader.fields[1:]]


def build(config, rows):
    zip_path = write_shapefile(config, rows)
    return zip_path, zip_path.with_suffix("")


def test_writes_into_the_build_dir_named_after_the_layer(config, sandbox):
    zip_path, _ = build(config, [(40.0, 10.0, ["A", OK_TYPE])])

    assert (
        zip_path
        == sandbox / "scripts" / "build" / "health_facilities" / "health_facilities.zip"
    )


def test_fields_follow_config_order_with_widths_in_utf8_bytes(config):
    rows = [
        (40.0, 10.0, [ACCENTED, "Diagnosis Only"]),
        (41.0, 11.0, ["Short", OK_TYPE]),
    ]

    _, base = build(config, rows)

    assert len(ACCENTED) == 30
    assert dbf_fields(base) == [["name", "C", 31, 0], ["vl_type", "C", 23, 0]]


def test_accented_value_reads_back_byte_for_byte(config):
    _, base = build(config, [(40.0, 10.0, [ACCENTED, OK_TYPE])])

    with shapefile.Reader(str(base), encoding="utf-8") as reader:
        record = reader.record(0)
        dbf_bytes = base.with_suffix(".dbf").read_bytes()

    assert record["name"] == ACCENTED
    assert "é".encode() in dbf_bytes  # C3 A9


def test_points_are_lon_lat_with_one_record_each(config):
    _, base = build(
        config, [(40.5, 10.25, ["A", OK_TYPE]), (41.0, 11.0, ["B", OK_TYPE])]
    )

    with shapefile.Reader(str(base), encoding="utf-8") as reader:
        points = [s.points[0] for s in reader.shapes()]
        names = [r["name"] for r in reader.records()]

    assert [tuple(pt) for pt in points] == [(40.5, 10.25), (41.0, 11.0)]
    assert names == ["A", "B"]


@pytest.mark.filterwarnings("ignore::shapefile.PossibleDataLoss")
def test_width_is_capped_at_254(config):
    _, base = build(config, [(40.0, 10.0, ["x" * 300, OK_TYPE])])

    assert dbf_fields(base)[0] == ["name", "C", 254, 0]


def test_cpg_is_utf8_and_prj_is_the_esri_wgs84_wkt(config):
    _, base = build(config, [(40.0, 10.0, ["A", OK_TYPE])])

    assert base.with_suffix(".cpg").read_bytes() == b"UTF-8"
    assert base.with_suffix(".prj").read_text(encoding="ascii") == ESRI_WGS84


def test_zip_holds_exactly_the_five_shapefile_parts(config):
    zip_path, _ = build(config, [(40.0, 10.0, ["A", OK_TYPE])])

    with zipfile.ZipFile(zip_path) as zf:
        names = sorted(zf.namelist())

    assert names == sorted(
        f"health_facilities{ext}" for ext in (".shp", ".shx", ".dbf", ".prj", ".cpg")
    )


def test_rebuild_replaces_the_previous_output(config):
    build(config, [(40.0, 10.0, ["Old name that is long", OK_TYPE])])

    _, base = build(config, [(40.0, 10.0, ["New", OK_TYPE])])

    assert dbf_fields(base)[0] == ["name", "C", 3, 0]


# --------------------------------------------------------------------------
# The real CSV, end to end in dry run (no network: requests.Session is blocked)
# --------------------------------------------------------------------------


def test_dry_run_on_the_real_csv_accepts_59_and_writes_44_23_widths(
    real_layer, sandbox, capsys
):
    code = upload_layer.main(["health_facilities", "--dry-run"])

    out = capsys.readouterr().out
    base = sandbox / "scripts" / "build" / "health_facilities" / "health_facilities"
    assert code == 0
    assert "accepted 59, rejected 0" in out
    assert "dry run: no REST call made" in out
    assert dbf_fields(base) == [["name", "C", 44, 0], ["vl_type", "C", 23, 0]]
    assert base.with_suffix(".cpg").read_text() == "UTF-8"
    assert base.with_suffix(".prj").read_text() == ESRI_WGS84


def test_dry_run_with_the_ac9_fixture_rejects_exactly_the_five_bad_rows(
    real_layer, tmp_path, capsys
):
    with REAL_CSV.open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        header = reader.fieldnames
        rows = list(reader)
    rows[2]["VL_Facility_Type"] = "Diagnosis only"
    rows[4]["New_Latitude"] = ""
    rows[6]["New_Latitude"] = "nan"
    rows[8]["New_Latitude"] = "2.5"
    rows[10]["Hospital"] = ""
    fixture = tmp_path / "fixture.csv"
    with fixture.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=header)
        writer.writeheader()
        writer.writerows(rows)

    code = upload_layer.main(
        ["health_facilities", "--dry-run", "--source", str(fixture)]
    )

    out = capsys.readouterr().out
    rejected = [
        line.strip() for line in out.splitlines() if line.startswith("  rejected")
    ]
    assert code == 0
    assert "accepted 54, rejected 5" in out
    assert [line.split(":")[0] for line in rejected] == [
        f"rejected row {n} (line {n + 1})" for n in (3, 5, 7, 9, 11)
    ]
    assert (
        'VL_Facility_Type "Diagnosis only" is not one of the config values'
        in rejected[0]
    )
    assert "New_Latitude is empty" in rejected[1]
    assert 'New_Latitude "nan" is not a finite number' in rejected[2]
    assert "is outside bounds" in rejected[3]
    assert "Hospital is empty" in rejected[4]
    assert "WARNING" not in out
