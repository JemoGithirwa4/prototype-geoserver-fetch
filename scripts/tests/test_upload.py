"""Upload flow against a scripted fake session. No request leaves the process.

covers: AC-9 (workspace create, PUT, CRS check, anonymous WFS count and bounds),
spec 0001 upload contract (timeouts, auth hint, no secrets in output)
"""

from __future__ import annotations

import pytest
import requests
import upload_layer
from conftest import (
    FAKE_PASSWORD,
    FAKE_URL,
    FAKE_USER,
    FAKE_WS,
    feature_collection,
)
from upload_layer import upload

N = 3
REST = f"{FAKE_URL}/rest"
CRS_OK = {"featureType": {"srs": "EPSG:4326"}}


@pytest.fixture
def zip_path(tmp_path):
    path = tmp_path / "health_facilities.zip"
    path.write_bytes(b"PK fake zip")
    return path


def script_happy(http, *, workspace_status=200, features=N):
    http.expect("GET", f"/rest/workspaces/{FAKE_WS}", workspace_status)
    if workspace_status == 404:
        http.expect("POST", "/rest/workspaces", 201)
    http.expect("PUT", "/file.shp?configure=all&update=overwrite&charset=UTF-8", 201)
    http.expect("GET", "/featuretypes/health_facilities.json", json_body=CRS_OK)
    http.expect("GET", "request=GetFeature", json_body=feature_collection(features))
    return http


def run_upload(config, settings, zip_path, accepted=N):
    upload(config, settings, zip_path, accepted)


def run_failing(config, settings, zip_path, capsys, accepted=N):
    with pytest.raises(SystemExit) as info:
        upload(config, settings, zip_path, accepted)
    assert info.value.code == 1
    return capsys.readouterr()


def test_missing_workspace_is_created_then_layer_uploaded(
    fake_http, config, settings, zip_path, capsys
):
    script_happy(fake_http, workspace_status=404)

    run_upload(config, settings, zip_path)

    out = capsys.readouterr().out
    assert fake_http.methods == ["GET", "POST", "PUT", "GET", "GET"]
    post = fake_http.calls[1]
    assert post["url"] == f"{REST}/workspaces"
    assert post["data"] == f"<workspace><name>{FAKE_WS}</name></workspace>".encode()
    assert post["headers"] == {"Content-type": "text/xml"}
    assert "CRS ok: EPSG:4326" in out
    assert f"WFS ok: {N} features, first point inside bounds" in out


def test_existing_workspace_skips_the_post(fake_http, config, settings, zip_path):
    script_happy(fake_http, workspace_status=200)

    run_upload(config, settings, zip_path)

    assert fake_http.methods == ["GET", "PUT", "GET", "GET"]


def test_put_sends_the_zip_to_the_layer_store_with_overwrite(
    fake_http, config, settings, zip_path
):
    script_happy(fake_http)

    run_upload(config, settings, zip_path)

    put = fake_http.calls[1]
    assert put["url"] == (
        f"{REST}/workspaces/{FAKE_WS}/datastores/health_facilities/file.shp"
        "?configure=all&update=overwrite&charset=UTF-8"
    )
    assert put["headers"] == {"Content-type": "application/zip"}
    assert put["data"].name == str(zip_path)


def test_rest_calls_use_credentials_and_wfs_read_is_anonymous(
    fake_http, config, settings, zip_path
):
    script_happy(fake_http)

    run_upload(config, settings, zip_path)

    assert [c["auth"] for c in fake_http.calls] == [
        (FAKE_USER, FAKE_PASSWORD),
        (FAKE_USER, FAKE_PASSWORD),
        (FAKE_USER, FAKE_PASSWORD),
        None,
    ]
    wfs = fake_http.calls[-1]["url"]
    assert wfs.startswith(f"{FAKE_URL}/{FAKE_WS}/ows?service=WFS&version=1.0.0")
    assert f"typeName={FAKE_WS}:health_facilities" in wfs
    assert "outputFormat=application/json" in wfs
    assert "/rest" not in wfs


def test_every_request_carries_the_connect_and_read_timeout(
    fake_http, config, settings, zip_path
):
    script_happy(fake_http, workspace_status=404)

    run_upload(config, settings, zip_path)

    assert len(fake_http.calls) == 5
    assert all(c["timeout"] == (10, 120) for c in fake_http.calls)


@pytest.mark.parametrize("status", [401, 403])
def test_rejected_credentials_exit_1_with_the_auth_hint(
    fake_http, config, settings, zip_path, capsys, status
):
    fake_http.expect("GET", f"/rest/workspaces/{FAKE_WS}", status)

    captured = run_failing(config, settings, zip_path, capsys)

    assert (
        f"returned {status}: check GEOSERVER_USER / GEOSERVER_PASSWORD in scripts/.env"
        in captured.err
    )
    assert fake_http.methods == ["GET"]


@pytest.mark.parametrize("status", [200, 202])
def test_workspace_post_that_is_not_201_fails(
    fake_http, config, settings, zip_path, capsys, status
):
    fake_http.expect("GET", "/rest/workspaces/", 404)
    fake_http.expect("POST", "/rest/workspaces", status)

    captured = run_failing(config, settings, zip_path, capsys)

    assert (
        f"creating workspace {FAKE_WS} returned {status}, expected 201" in captured.err
    )
    assert fake_http.methods == ["GET", "POST"]


def test_server_error_on_put_exits_1(fake_http, config, settings, zip_path, capsys):
    fake_http.expect("GET", "/rest/workspaces/", 200)
    fake_http.expect("PUT", "/file.shp", 500)

    captured = run_failing(config, settings, zip_path, capsys)

    assert "PUT" in captured.err and "returned 500" in captured.err


@pytest.mark.parametrize("srs", ["EPSG:3857", None])
def test_crs_mismatch_fails(fake_http, config, settings, zip_path, capsys, srs):
    fake_http.expect("GET", "/rest/workspaces/", 200)
    fake_http.expect("PUT", "/file.shp", 201)
    fake_http.expect("GET", "/featuretypes/", json_body={"featureType": {"srs": srs}})

    captured = run_failing(config, settings, zip_path, capsys)

    assert f"did not match the .prj to EPSG:4326 (got {srs})" in captured.err
    assert "WFS ok" not in captured.out


def test_wfs_count_mismatch_fails_with_the_stale_overwrite_hint(
    fake_http, config, settings, zip_path, capsys
):
    script_happy(fake_http, features=N - 1)

    captured = run_failing(config, settings, zip_path, capsys)

    assert f"WFS returned {N - 1} features, expected {N}" in captured.err
    assert "Stale overwrite state: delete the store with recurse=true" in captured.err


@pytest.mark.parametrize(
    "body",
    [
        b'<?xml version="1.0"?><ServiceExceptionReport/>',
        b'{"type": "FeatureCollection"}',
        b"[]",
    ],
    ids=["xml exception", "json without features", "json array"],
)
def test_wfs_body_that_is_not_geojson_fails_with_the_read_hint(
    fake_http, config, settings, zip_path, capsys, body
):
    fake_http.expect("GET", "/rest/workspaces/", 200)
    fake_http.expect("PUT", "/file.shp", 201)
    fake_http.expect("GET", "/featuretypes/", json_body=CRS_OK)
    fake_http.expect("GET", "request=GetFeature", body=body)

    captured = run_failing(config, settings, zip_path, capsys)

    assert "WFS answered without a GeoJSON body" in captured.err
    assert (
        f"check the data security rules for {FAKE_WS}.*.r (anonymous read)"
        in captured.err
    )


def test_wfs_401_uses_the_read_hint_not_the_credentials_hint(
    fake_http, config, settings, zip_path, capsys
):
    fake_http.expect("GET", "/rest/workspaces/", 200)
    fake_http.expect("PUT", "/file.shp", 201)
    fake_http.expect("GET", "/featuretypes/", json_body=CRS_OK)
    fake_http.expect("GET", "request=GetFeature", 401)

    captured = run_failing(config, settings, zip_path, capsys)

    assert "(anonymous read)" in captured.err
    assert "GEOSERVER_PASSWORD" not in captured.err


@pytest.mark.parametrize(
    "lon,lat",
    [(11.5, 37.3), (37.3, 2.0), (49.0, 10.0)],
    ids=["axis swap", "south", "east"],
)
def test_first_wfs_point_outside_bounds_fails(
    fake_http, config, settings, zip_path, capsys, lon, lat
):
    fake_http.expect("GET", "/rest/workspaces/", 200)
    fake_http.expect("PUT", "/file.shp", 201)
    fake_http.expect("GET", "/featuretypes/", json_body=CRS_OK)
    fake_http.expect(
        "GET", "request=GetFeature", json_body=feature_collection(N, lon=lon, lat=lat)
    )

    captured = run_failing(config, settings, zip_path, capsys)

    assert f"first WFS feature ({lon}, {lat}) is outside bounds" in captured.err


def test_network_error_exits_1_naming_only_the_error_type(
    fake_http, config, settings, zip_path, capsys
):
    fake_http.fail_next(
        "GET",
        "/rest/workspaces/",
        requests.ConnectionError(f"refused for {FAKE_USER}:{FAKE_PASSWORD}"),
    )

    captured = run_failing(config, settings, zip_path, capsys)

    assert f"GET {REST}/workspaces/{FAKE_WS} failed: ConnectionError" in captured.err
    assert FAKE_PASSWORD not in captured.err + captured.out


# --------------------------------------------------------------------------
# Secrets never printed
# --------------------------------------------------------------------------


def test_credentials_never_appear_in_output_on_success_or_failure(
    fake_http, config, settings, zip_path, capsys
):
    script_happy(fake_http, workspace_status=404)
    run_upload(config, settings, zip_path)
    fake_http.expect("GET", "/rest/workspaces/", 401)
    with pytest.raises(SystemExit):
        run_upload(config, settings, zip_path)

    captured = capsys.readouterr()

    for secret in (FAKE_USER, FAKE_PASSWORD):
        assert secret not in captured.out
        assert secret not in captured.err


def test_credentials_embedded_in_the_url_are_redacted(
    fake_http, config, settings, zip_path, capsys
):
    settings["GEOSERVER_URL"] = (
        f"https://{FAKE_USER}:{FAKE_PASSWORD}@geoserver.example.test/geoserver"
    )
    fake_http.expect("GET", "/rest/workspaces/", 401)

    captured = run_failing(config, settings, zip_path, capsys)

    printed = captured.out + captured.err
    assert "https://geoserver.example.test/geoserver/rest/workspaces/" in printed
    assert FAKE_USER not in printed and FAKE_PASSWORD not in printed


# --------------------------------------------------------------------------
# main(): the whole run with fake env and a fake session
# --------------------------------------------------------------------------


def test_source_without_dry_run_prints_the_warning_then_uploads(
    real_layer, fake_env, fake_http, tmp_path, capsys
):
    from conftest import REAL_CSV

    override = tmp_path / "override.csv"
    override.write_bytes(REAL_CSV.read_bytes())
    script_happy(fake_http, features=59)

    code = upload_layer.main(["health_facilities", "--source", str(override)])

    out = capsys.readouterr().out
    assert code == 0
    assert (
        f"WARNING: --source without --dry-run: uploading {override} over the real layer "
        f"{FAKE_WS}:health_facilities on {FAKE_URL}"
    ) in out
    assert "done: health_facilities published with 59 features, 0 rejected" in out
    assert FAKE_PASSWORD not in out


def test_upload_without_source_prints_no_warning(
    real_layer, fake_env, fake_http, capsys
):
    script_happy(fake_http, features=59)

    code = upload_layer.main(["health_facilities"])

    assert code == 0
    assert "WARNING" not in capsys.readouterr().out


@pytest.mark.parametrize(
    "missing,home",
    [
        ("GEOSERVER_URL", ".env"),
        ("GEOSERVER_WORKSPACE", ".env"),
        ("GEOSERVER_USER", "scripts/.env"),
        ("GEOSERVER_PASSWORD", "scripts/.env"),
    ],
)
def test_missing_setting_exits_1_before_any_request(
    real_layer, fake_env, fake_http, monkeypatch, capsys, missing, home
):
    monkeypatch.delenv(missing)

    with pytest.raises(SystemExit) as info:
        upload_layer.main(["health_facilities"])

    assert info.value.code == 1
    assert f"{missing} is missing: set it in {home}" in capsys.readouterr().err
    assert fake_http.calls == []


def test_dry_run_needs_no_settings_and_opens_no_session(real_layer, capsys):
    # requests.Session is blocked by the sandbox, and no GEOSERVER_* env is set.
    assert upload_layer.main(["health_facilities", "--dry-run"]) == 0
