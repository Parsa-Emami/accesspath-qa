import copy
import json
import unittest
from pathlib import Path

from scripts.check_dependencies import journey_lock_verified


class JourneyPolicyTests(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1] / "journeys"
        self.manifest = json.loads((root / "package.json").read_text())
        self.lock = json.loads((root / "package-lock.json").read_text())

    def test_only_reviewed_dev_tools(self):
        self.assertTrue(journey_lock_verified(self.manifest, self.lock))
        for key in ("dependencies", "optionalDependencies", "workspaces"):
            with self.subTest(key=key):
                self.assertFalse(journey_lock_verified({**self.manifest, key: {"extra": "1"}}, self.lock))
        self.manifest["devDependencies"]["axe-core"] = "latest"
        self.assertFalse(journey_lock_verified(self.manifest, self.lock))

    def test_reject_extra_package_and_altered_origin_or_integrity(self):
        for key in ("version", "resolved", "license", "integrity", "dev", "dependencies", "bin"):
            lock = copy.deepcopy(self.lock)
            lock["packages"]["node_modules/axe-core"][key] = "changed"
            with self.subTest(key=key):
                self.assertFalse(journey_lock_verified(self.manifest, lock))
        self.lock["packages"]["node_modules/extra"] = {}
        self.assertFalse(journey_lock_verified(self.manifest, self.lock))
