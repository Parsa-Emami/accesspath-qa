import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from engine import evaluate

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "examples"


def cli(fixture):
    return subprocess.run([sys.executable, str(ROOT / "check.py"), str(fixture)],
                          capture_output=True, text=True, timeout=10, check=False)


class EngineTests(unittest.TestCase):
    def test_pass_fixture(self):
        fixture = FIXTURES / "pass.json"
        self.assertEqual(evaluate(json.loads(fixture.read_text()), fixture), [])

    def test_finding_fixture(self):
        fixture = FIXTURES / "finding.json"
        codes = {item["code"] for item in evaluate(json.loads(fixture.read_text()), fixture)}
        self.assertIn("image_alt_missing", codes)

    def test_alt_presence_distinguishes_decorative_and_missing(self):
        html = '<html lang="en"><img alt><img alt=""><img alt="Map"><img></html>'
        self.assertEqual(evaluate({"steps": [{"id": "map", "html": html}]}, None),
                         [{"code": "image_alt_missing", "step": "map", "count": 1}])

    def test_template_contents_do_not_override_language_or_count_as_images(self):
        html = ('<html lang="en"><template><template><img></template><img></template>'
                '<img src="current.png"></html>')
        self.assertEqual(evaluate({"steps": [{"id": "photo", "html": html}]}, None),
                         [{"code": "image_alt_missing", "step": "photo", "count": 1}])


class CliTests(unittest.TestCase):
    def test_reports_pass(self):
        result = cli(FIXTURES / "pass.json")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {"status": "ok", "findings": []})

    def test_reports_findings(self):
        result = cli(FIXTURES / "finding.json")
        self.assertEqual(result.returncode, 1, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(report["status"], "findings")
        self.assertIn("image_alt_missing", {item["code"] for item in report["findings"]})

    def test_rejects_invalid_json(self):
        with tempfile.TemporaryDirectory() as directory:
            fixture = Path(directory) / "invalid.json"
            fixture.write_text('{"duplicate": 1, "duplicate": 2}')
            result = cli(fixture)
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertEqual(json.loads(result.stdout), {"status": "invalid_input", "findings": []})

    def test_inert_template_and_decorative_image_do_not_trigger_cli_finding(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "template.json"
            path.write_text(json.dumps({"steps": [{"id": "card", "html":
                '<html lang="en"><template><img></template><img alt></html>'}]}))
            result = cli(path)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {"status": "ok", "findings": []})
