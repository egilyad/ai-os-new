import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from jcs import JcsError, canonical_json, sha256_canonical_json


class JcsGoldenVectorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        vector_path = ROOT / "src" / "kernel" / "utils" / "jcs-golden-vectors.json"
        cls.vectors = json.loads(vector_path.read_text(encoding="utf-8"))

    def test_shared_rfc8785_vectors(self):
        for vector in self.vectors:
            with self.subTest(vector=vector["name"]):
                self.assertEqual(canonical_json(vector["input"]).decode("utf-8"),
                                 vector["canonical"])
                self.assertEqual(sha256_canonical_json(vector["input"]),
                                 vector["sha256"])

    def test_rejects_non_json_and_unsafe_integer_values(self):
        for value in (float("nan"), float("inf"), 2**53):
            with self.subTest(value=value):
                with self.assertRaises(JcsError):
                    canonical_json(value)


if __name__ == "__main__":
    unittest.main()
