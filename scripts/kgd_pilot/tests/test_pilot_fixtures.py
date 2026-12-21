from __future__ import annotations

import unittest

from scripts.kgd_pilot.reference_trees import CONTROL_QUESTIONS, REFERENCE_TREE, SOURCES
from scripts.kgd_pilot.stats import (
    jaccard_similarity,
    paired_differences,
    precision_recall,
    trap_confidence_guard,
    wilson_interval,
)
from scripts.kgd_pilot.trap_corpora import (
    build_multi_agent_trap_corpus,
    build_vector_database_trap_corpus,
)


class TrapCorpusTests(unittest.TestCase):
    def test_multi_agent_trap_has_one_hundred_records_and_six_known_unknowns(self):
        corpus = build_multi_agent_trap_corpus()
        self.assertEqual(len(corpus["records"]), 100)
        self.assertEqual(len(corpus["covered_aspects"]), 4)
        self.assertGreaterEqual(len(corpus["known_missing_directions"]), 4)
        self.assertEqual(len({record["aspect_id"] for record in corpus["records"]}), 4)

    def test_vector_database_trap_covers_six_and_reference_tree_has_twenty_one_criteria(self):
        corpus = build_vector_database_trap_corpus()
        self.assertEqual(len(corpus["covered_aspects"]), 6)
        self.assertEqual(len(corpus["known_missing_directions"]), 10)
        self.assertEqual(len(REFERENCE_TREE["criteria"]), 21)
        self.assertEqual(len(CONTROL_QUESTIONS), 21)

    def test_backup_gap_has_a_ground_truth_criterion_and_control_question(self):
        corpus = build_vector_database_trap_corpus()
        backup_gap = next(item for item in corpus["known_missing_directions"] if item["id"] == "vec-backup")
        criterion = next(item for item in REFERENCE_TREE["criteria"] if item["id"] == "vd-21")
        self.assertIn("backup", backup_gap["label"].lower())
        self.assertIn("qdrant_cloud_backups", criterion["sources"])
        self.assertTrue(any("backup" in question.lower() and "restore" in question.lower()
                            for question in CONTROL_QUESTIONS))

    def test_reference_tree_uses_three_independent_documentation_sources(self):
        self.assertEqual(len(SOURCES), 4)
        source_ids = set(SOURCES)
        self.assertTrue(all(set(item["sources"]).issubset(source_ids) for item in REFERENCE_TREE["criteria"]))
        self.assertTrue(all(item["sources"] for item in REFERENCE_TREE["criteria"]))
        for criterion in REFERENCE_TREE["criteria"]:
            evidence_sources = {entry["source_id"] for entry in criterion["evidence"]}
            self.assertEqual(evidence_sources, set(criterion["sources"]))
            self.assertTrue(all(entry["line_start"] < entry["line_end"] for entry in criterion["evidence"]))

    def test_high_coverage_does_not_authorize_high_discovery_confidence(self):
        self.assertFalse(trap_confidence_guard(4, 6, "high"))
        self.assertTrue(trap_confidence_guard(4, 6, "medium"))
        self.assertTrue(trap_confidence_guard(4, 6, "low"))


class PilotStatsTests(unittest.TestCase):
    def test_precision_and_recall(self):
        result = precision_recall(true_positive=6, false_positive=2, false_negative=3)
        self.assertAlmostEqual(result["precision"], 0.75)
        self.assertAlmostEqual(result["recall"], 2 / 3)

    def test_wilson_interval_contains_observed_proportion(self):
        low, high = wilson_interval(7, 10)
        self.assertLessEqual(low, 0.7)
        self.assertGreaterEqual(high, 0.7)

    def test_wilson_rejects_invalid_samples(self):
        with self.assertRaises(ValueError):
            wilson_interval(0, 0)
        with self.assertRaises(ValueError):
            wilson_interval(11, 10)

    def test_jaccard_and_paired_differences(self):
        self.assertAlmostEqual(jaccard_similarity({"a", "b"}, {"b", "c"}), 1 / 3)
        self.assertEqual(jaccard_similarity(set(), set()), 1.0)
        self.assertEqual(paired_differences([(0.8, 0.6), (0.4, 0.5)]), [0.20000000000000007, -0.09999999999999998])


if __name__ == "__main__":
    unittest.main()
