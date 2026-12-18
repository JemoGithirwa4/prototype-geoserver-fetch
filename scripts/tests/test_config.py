"""Config validation: spec 0002 Key invariants plus the script's own checks.

covers: AC-3 (same invariants as parseLayerConfig), AC-7 (exits 1 naming the key)
"""

from __future__ import annotations

import copy
import json

import pytest
import upload_layer
from conftest import HEADER, VALID_CONFIG
from upload_layer import ConfigError, parse_layer_config


def mutate(change):
    cfg = copy.deepcopy(VALID_CONFIG)
    change(cfg)
    return cfg


def _set(path, value):
    def change(cfg):
        target = cfg
        keys = path.split(".")
        for key in keys[:-1]:
            target = target[int(key)] if isinstance(target, list) else target[key]
        last = keys[-1]
        if isinstance(target, list):
            target[int(last)] = value
        else:
            target[last] = value

    return change


def _delete(path):
    def change(cfg):
        *parents, last = path.split(".")
        target = cfg
        for key in parents:
            target = target[key]
        del target[last]

    return change


def _append_field(field):
    return lambda cfg: cfg["fields"].append(field)


def _append_value(value):
    return lambda cfg: cfg["values"].append(value)


# One case per Key invariant (mirrors the AC-3 fixture list), plus a few type
# checks. Each pair is (change, key path the error must name).
INVALID = {
    "bad layer name": (_set("name", "Health-Facilities"), "name"),
    "layer name over 30 chars": (_set("name", "a" * 31), "name"),
    "field name over 10 chars": (
        _set("fields.0.name", "facilityname"),
        "fields[0].name",
    ),
    "uppercase field name": (_set("fields.1.name", "VL_type"), "fields[1].name"),
    "duplicate field name": (
        _append_field(
            {"column": "Latitude", "name": "name", "type": "C", "label": "x"}
        ),
        "fields[2].name",
    ),
    "typeField not a field": (_set("typeField", "kind"), "typeField"),
    "titleField not a field": (_set("titleField", "title"), "titleField"),
    "empty values": (_set("values", []), "values"),
    "duplicate value": (
        _append_value(
            {"value": "Diagnosis Only", "label": "Again", "color": "#000000"}
        ),
        "values[2].value",
    ),
    "untrimmed value": (_set("values.0.value", " Diagnosis Only"), "values[0].value"),
    "colour not #RRGGBB": (_set("values.1.color", "#4DAF4"), "values[1].color"),
    "colour name": (_set("values.0.color", "purple"), "values[0].color"),
    "south >= north": (_set("bounds.south", 15), "bounds.south"),
    "west >= east": (_set("bounds.west", 48), "bounds.west"),
    "latitude out of range": (_set("bounds.north", 91), "bounds.north"),
    "longitude out of range": (_set("bounds.west", -181), "bounds.west"),
    "bound is not a number": (_set("bounds.east", "48"), "bounds.east"),
    "bound is a boolean": (_set("bounds.south", True), "bounds.south"),
    "bound is NaN": (_set("bounds.north", float("nan")), "bounds.north"),
    "unknown marker": (_set("marker", "pin"), "marker"),
    "field type other than C": (_set("fields.0.type", "N"), "fields[0].type"),
    "geometry column also mapped": (
        _set("fields.0.column", "New_Longitude"),
        "fields[0].column",
    ),
    "missing geometry.lat": (_delete("geometry.lat"), "geometry.lat"),
    "missing source": (_delete("source"), "source"),
    "empty title": (_set("title", ""), "title"),
    "missing bounds object": (_delete("bounds"), "bounds"),
    "fields not an array": (_set("fields", {"column": "Hospital"}), "fields"),
    "field entry not an object": (_set("fields.0", "Hospital"), "fields[0]"),
    "missing field label": (
        lambda cfg: cfg["fields"][0].pop("label"),
        "fields[0].label",
    ),
}


@pytest.mark.parametrize("change,key_path", INVALID.values(), ids=INVALID.keys())
def test_invalid_config_error_names_the_key_path(change, key_path):
    cfg = mutate(change)

    with pytest.raises(ConfigError) as info:
        parse_layer_config(cfg, "test.json")

    assert str(info.value).startswith(f"layer config test.json: {key_path}: ")


def test_root_that_is_not_an_object_is_rejected_at_root():
    with pytest.raises(
        ConfigError, match=r"layer config x: \(root\): must be an object"
    ):
        parse_layer_config(["not", "an", "object"], "x")


def test_valid_config_is_returned_unchanged():
    cfg = copy.deepcopy(VALID_CONFIG)

    result = parse_layer_config(cfg, "test.json")

    assert result == VALID_CONFIG


def test_unknown_extra_keys_are_ignored():
    cfg = mutate(lambda c: c.update(extra={"anything": 1}))

    assert parse_layer_config(cfg, "test.json")["extra"] == {"anything": 1}


def test_inclusive_world_bounds_are_valid():
    cfg = mutate(_set("bounds", {"south": -90, "north": 90, "west": -180, "east": 180}))

    assert parse_layer_config(cfg, "test.json")["bounds"]["north"] == 90


# --------------------------------------------------------------------------
# File level checks (AC-7): load_layer_config, pick_layer, check_source
# --------------------------------------------------------------------------


def expect_exit(capsys, fn, *args):
    with pytest.raises(SystemExit) as info:
        fn(*args)
    assert info.value.code == 1
    return capsys.readouterr().err


def test_load_valid_config_from_the_layers_dir(install_layer, config):
    install_layer(config)

    assert upload_layer.load_layer_config("health_facilities") == config


def test_load_invalid_config_exits_1_naming_the_key(install_layer, config, capsys):
    config["marker"] = "pin"
    install_layer(config)

    err = expect_exit(capsys, upload_layer.load_layer_config, "health_facilities")

    assert "layer config config/layers/health_facilities.json: marker: " in err


def test_stem_not_equal_to_name_exits_1(install_layer, config, capsys):
    install_layer(config, stem="facilities")

    err = expect_exit(capsys, upload_layer.load_layer_config, "facilities")

    assert 'name: "health_facilities" must equal the file stem "facilities"' in err


def test_missing_config_file_exits_1(capsys):
    err = expect_exit(capsys, upload_layer.load_layer_config, "nope")

    assert "layer config config/layers/nope.json: file not found" in err


def test_invalid_json_exits_1_at_root(sandbox, capsys):
    (sandbox / "config" / "layers" / "broken.json").write_text("{", encoding="utf-8")

    err = expect_exit(capsys, upload_layer.load_layer_config, "broken")

    assert "layer config config/layers/broken.json: (root): invalid JSON" in err


def test_pick_layer_uses_the_only_config(install_layer, config):
    install_layer(config)

    assert upload_layer.pick_layer(None) == "health_facilities"


def test_pick_layer_with_several_configs_and_no_name_exits_1(
    install_layer, config, capsys
):
    install_layer(config)
    install_layer({**config, "name": "other_layer"})

    err = expect_exit(capsys, upload_layer.pick_layer, None)

    assert "several layer configs (health_facilities, other_layer)" in err


def test_pick_layer_with_no_configs_exits_1(capsys):
    err = expect_exit(capsys, upload_layer.pick_layer, None)

    assert "no layer configs in config/layers" in err


def test_pick_layer_prefers_the_named_layer(install_layer, config):
    install_layer(config)
    install_layer({**config, "name": "other_layer"})

    assert upload_layer.pick_layer("other_layer") == "other_layer"


def test_missing_source_file_exits_1_naming_source(config, capsys):
    err = expect_exit(capsys, upload_layer.check_source, config, None)

    assert "layer config health_facilities: source: file not found" in err


def test_missing_override_source_exits_1_naming_the_flag(config, tmp_path, capsys):
    err = expect_exit(
        capsys, upload_layer.check_source, config, str(tmp_path / "missing.csv")
    )

    assert "layer config health_facilities: --source: file not found" in err


def test_source_resolves_relative_to_the_repo_root(sandbox, config, write_csv):
    write_csv([], name="facilities.csv", directory=sandbox / "data")

    assert (
        upload_layer.check_source(config, None) == sandbox / "data" / "facilities.csv"
    )


@pytest.mark.parametrize(
    "dropped,key_path",
    [
        ("Hospital", "fields[0].column"),
        ("VL_Facility_Type", "fields[1].column"),
        ("New_Longitude", "geometry.lon"),
        ("New_Latitude", "geometry.lat"),
    ],
)
def test_column_missing_from_csv_header_exits_1_naming_the_key(
    config, write_csv, capsys, dropped, key_path
):
    header = [h for h in HEADER if h != dropped]
    source = write_csv([], header=header)

    err = expect_exit(capsys, upload_layer.check_source, config, str(source))

    assert f'{key_path}: column "{dropped}" not in the CSV header of' in err


def test_bom_on_the_first_header_column_still_matches(config, write_csv):
    source = write_csv([])  # written with utf-8-sig, so "Hospital" carries a BOM

    assert source.read_bytes().startswith(b"\xef\xbb\xbfHospital")
    assert upload_layer.check_source(config, str(source)) == source


def test_real_config_is_valid():
    from conftest import REAL_CONFIG

    raw = json.loads(REAL_CONFIG.read_text(encoding="utf-8"))

    assert parse_layer_config(raw, "real")["name"] == "health_facilities"
