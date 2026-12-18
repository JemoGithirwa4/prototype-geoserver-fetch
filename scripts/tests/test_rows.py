"""Row rules: trimming, rejects with row and line numbers, inclusive bounds.

covers: AC-9 (rejects reported with data row number and reason, never fixed)
"""

from __future__ import annotations

import pytest
from upload_layer import read_rows

OK_TYPE = "Diagnosis and Treatment"


def row(name="Defence Hospital", vl_type=OK_TYPE, lat="11.5916", lon="37.32807"):
    """One CSV row in HEADER order; the old Latitude/Longitude are unused."""
    return [name, "0", "0", vl_type, lat, lon]


def test_good_row_is_accepted_with_lon_lat_and_values_in_field_order(config, write_csv):
    source = write_csv([row()])

    accepted, rejects = read_rows(config, source)

    assert rejects == []
    assert accepted == [(37.32807, 11.5916, ["Defence Hospital", OK_TYPE])]


def test_bom_header_does_not_hide_the_first_column(config, write_csv):
    source = write_csv([row(name="Mega Hospital")])
    assert source.read_bytes()[:3] == b"\xef\xbb\xbf"

    accepted, _ = read_rows(config, source)

    assert accepted[0][2][0] == "Mega Hospital"


def test_values_and_coordinates_are_trimmed(config, write_csv):
    source = write_csv(
        [
            row(
                name="  Defence Hospital ",
                vl_type=" Diagnosis Only\t",
                lat=" 4.5 ",
                lon=" 38 ",
            )
        ]
    )

    accepted, rejects = read_rows(config, source)

    assert rejects == []
    assert accepted == [(38.0, 4.5, ["Defence Hospital", "Diagnosis Only"])]


@pytest.mark.parametrize("blank", ["", "   "])
def test_empty_mapped_field_is_rejected(config, write_csv, blank):
    source = write_csv([row(name=blank)])

    accepted, rejects = read_rows(config, source)

    assert accepted == []
    assert rejects == ["row 1 (line 2): Hospital is empty"]


def test_empty_type_reports_only_that_it_is_empty(config, write_csv):
    source = write_csv([row(vl_type="")])

    _, rejects = read_rows(config, source)

    assert rejects == ["row 1 (line 2): VL_Facility_Type is empty"]


@pytest.mark.parametrize("bad_type", ["Clinic", "Diagnosis only", "DIAGNOSIS ONLY"])
def test_unknown_or_case_wrong_type_is_rejected(config, write_csv, bad_type):
    source = write_csv([row(vl_type=bad_type)])

    accepted, rejects = read_rows(config, source)

    assert accepted == []
    assert rejects == [
        f'row 1 (line 2): VL_Facility_Type "{bad_type}" is not one of the config values'
    ]


@pytest.mark.parametrize(
    "axis,column", [("lat", "New_Latitude"), ("lon", "New_Longitude")]
)
def test_empty_coordinate_is_rejected(config, write_csv, axis, column):
    source = write_csv([row(**{axis: " "})])

    _, rejects = read_rows(config, source)

    assert rejects == [f"row 1 (line 2): {column} is empty"]


@pytest.mark.parametrize(
    "raw", ["nan", "NaN", "inf", "-inf", "Infinity", "abc", "11,5"]
)
def test_non_finite_or_non_numeric_coordinate_is_rejected(config, write_csv, raw):
    source = write_csv([row(lat=raw)])

    accepted, rejects = read_rows(config, source)

    assert accepted == []
    assert rejects == [f'row 1 (line 2): New_Latitude "{raw}" is not a finite number']


@pytest.mark.parametrize(
    "lat,lon",
    [("2.5", "40"), ("15.0001", "40"), ("10", "32.9999"), ("10", "48.5")],
)
def test_point_outside_bounds_is_rejected(config, write_csv, lat, lon):
    source = write_csv([row(lat=lat, lon=lon)])

    accepted, rejects = read_rows(config, source)

    assert accepted == []
    assert rejects == [
        f"row 1 (line 2): point ({float(lat)}, {float(lon)}) is outside bounds"
    ]


@pytest.mark.parametrize(
    "lat,lon", [("3", "40"), ("15", "40"), ("10", "33"), ("10", "48"), ("3", "33")]
)
def test_points_on_the_bounds_edges_are_accepted(config, write_csv, lat, lon):
    source = write_csv([row(lat=lat, lon=lon)])

    accepted, rejects = read_rows(config, source)

    assert rejects == []
    assert accepted[0][:2] == (float(lon), float(lat))


def test_reject_names_the_data_row_and_csv_line(config, write_csv):
    source = write_csv([row(), row(), row(lat="nan"), row(), row(vl_type="X")])

    accepted, rejects = read_rows(config, source)

    assert len(accepted) == 3
    assert rejects == [
        'row 3 (line 4): New_Latitude "nan" is not a finite number',
        'row 5 (line 6): VL_Facility_Type "X" is not one of the config values',
    ]


def test_several_reasons_on_one_row_are_joined_fields_then_type_then_lon_lat(
    config, write_csv
):
    source = write_csv([row(name="", vl_type="Clinic", lat="nan", lon="")])

    _, rejects = read_rows(config, source)

    expected = (
        "row 1 (line 2): Hospital is empty; "
        'VL_Facility_Type "Clinic" is not one of the config values; '
        "New_Longitude is empty; "
        'New_Latitude "nan" is not a finite number'
    )
    assert rejects == [expected]


def test_bounds_check_is_skipped_when_a_coordinate_is_bad(config, write_csv):
    source = write_csv([row(lat="nan", lon="200")])

    _, rejects = read_rows(config, source)

    assert "outside bounds" not in rejects[0]


def test_type_column_comes_from_the_config_not_a_literal(config, write_csv):
    config["fields"][1]["column"] = "Kind"
    config["values"] = [{"value": "A", "label": "A", "color": "#000000"}]
    header = ["Hospital", "Kind", "New_Latitude", "New_Longitude"]
    source = write_csv(
        [["H1", "A", "10", "40"], ["H2", "B", "10", "40"]], header=header
    )

    accepted, rejects = read_rows(config, source)

    assert accepted == [(40.0, 10.0, ["H1", "A"])]
    assert rejects == ['row 2 (line 3): Kind "B" is not one of the config values']
