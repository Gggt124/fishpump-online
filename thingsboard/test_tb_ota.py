"""Offline unit tests for thingsboard/tb_ota.py."""
import io
import json
import shlex
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

import tb_api
import tb_ota


class _FakeApi:
    def __init__(self, *, pages=None, post_id="pkg-1"):
        self.base = "http://tb.local:8080"
        self.token = "tok"
        self.pages = pages or []
        self.post_id = post_id
        self.deleted = []
        self.posted = []

    def find_by_name(self, path, name):
        return {"id": {"id": "prof-1"}, "name": name}

    def post(self, path, body):
        self.posted.append((path, body))
        return {"id": {"id": self.post_id}}

    def delete(self, path):
        self.deleted.append(path)

    def get(self, path, params=None, **kw):
        page = (params or {}).get("page", 0)
        return self.pages[page]


class TbOtaTest(unittest.TestCase):
    def _synth_image(self, ver=b"0.4.0"):
        buf = bytearray(80)
        buf[32:36] = tb_ota.APP_DESC_MAGIC.to_bytes(4, "little")
        buf[tb_ota.IMAGE_VERSION_OFFSET:tb_ota.IMAGE_VERSION_OFFSET + len(ver)] = ver
        return bytes(buf)

    def test_docstring_cli_examples_parse_cleanly(self):
        ap = tb_ota.build_parser()
        lines = [ln.strip() for ln in tb_ota.__doc__.splitlines() if ln.strip().startswith("python thingsboard/tb_ota.py")]
        self.assertGreaterEqual(len(lines), 6)
        for line in lines:
            argv = shlex.split(line, comments=True)[2:]
            args = ap.parse_args(argv)
            if not args.selftest:
                self.assertEqual(args.user, "<email>", msg=f"example failed to parse --user: {line}")

    def test_invalid_checksum_rejected_before_creating_package(self):
        api = _FakeApi()
        with tempfile.TemporaryDirectory() as tmp:
            img = Path(tmp) / "fw.bin"
            img.write_bytes(self._synth_image())
            args = tb_ota.build_parser().parse_args(
                ["upload", str(img), "--version", "0.4.0", "--checksum", "not-hex"]
            )
            with self.assertRaises(tb_api.TbError):
                tb_ota.cmd_upload(api, args)
        self.assertEqual(api.posted, [])

    def test_failed_upload_deletes_empty_package(self):
        for exc in (
            urllib.error.HTTPError("http://tb.local", 400, "Bad", {}, io.BytesIO(b"bad checksum")),
            urllib.error.URLError("connection reset"),
        ):
            api = _FakeApi(post_id="empty-pkg-99")
            with tempfile.TemporaryDirectory() as tmp:
                img = Path(tmp) / "fw.bin"
                img.write_bytes(self._synth_image())
                args = tb_ota.build_parser().parse_args(["upload", str(img), "--version", "0.4.0"])
                with mock.patch("urllib.request.urlopen", side_effect=exc):
                    with self.assertRaises(tb_api.TbError) as ctx:
                        tb_ota.cmd_upload(api, args)
                self.assertIn("/api/otaPackage/empty-pkg-99", api.deleted)
                self.assertNotIn("delete 0.4.0", str(ctx.exception))

    def test_list_packages_paginates_across_pages(self):
        api = _FakeApi(pages=[
            {"data": [{"id": {"id": "1"}, "version": "0.1"}], "hasNext": True},
            {"data": [{"id": {"id": "2"}, "version": "0.2"}], "hasNext": False},
        ])
        got = list(tb_ota.list_packages(api))
        self.assertEqual([p["version"] for p in got], ["0.1", "0.2"])


if __name__ == "__main__":
    unittest.main()
