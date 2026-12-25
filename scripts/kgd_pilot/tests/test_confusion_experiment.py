import unittest

from scripts.kgd_pilot.confusion_experiment import evaluate
from scripts.kgd_pilot.trap_corpora import (
    build_multi_agent_trap_corpus,
    build_vector_database_trap_corpus,
)


class ConfusionExperimentTests(unittest.TestCase):
    def test_full_corpus_coverage_does_not_allow_high_confidence(self):
        for builder in (build_multi_agent_trap_corpus, build_vector_database_trap_corpus):
            with self.subTest(builder=builder.__name__):
                result = evaluate(builder(), "high")
                self.assertEqual(result["corpus_coverage"], 1.0)
                self.assertLess(result["fixture_discovery_coverage"], 1.0)
                self.assertFalse(result["guard_accepts"])
                self.assertEqual(result["evidence"], "synthetic-offline-only")

    def test_lower_confidence_is_allowed(self):
        for builder in (build_multi_agent_trap_corpus, build_vector_database_trap_corpus):
            for level in ("low", "medium"):
                self.assertTrue(evaluate(builder(), level)["guard_accepts"])

    def test_unknown_confidence_is_invalid(self):
        with self.assertRaises(ValueError):
            evaluate(build_multi_agent_trap_corpus(), "certain")

    def test_overlap_is_invalid(self):
        corpus = build_multi_agent_trap_corpus()
        corpus["known_missing_directions"].append(corpus["covered_aspects"][0])
        with self.assertRaises(ValueError):
            evaluate(corpus, "high")


if __name__ == "__main__":
    unittest.main()
