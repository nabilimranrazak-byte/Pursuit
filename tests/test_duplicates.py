import unittest
from backend.providers import same


class Matching(unittest.TestCase):
    def test_duplicate_metrics(self):
        base = dict(
            title="Data Analyst",
            company="Example",
            city="KL",
            url="https://example.test/1",
        )
        examples = [
            (dict(title="Data analyst", url=""), True),
            (dict(company="EXAMPLE", url="https://example.test/2"), True),
            (dict(city="Penang", url=""), False),
            (dict(company="Another", url=""), False),
            (dict(title="QA", url=""), False),
            (dict(title="Updated"), True),
        ]
        pairs = [
            (same(base, {**base, **patch}), expected) for patch, expected in examples
        ]
        true_pos = sum(pred and expected for pred, expected in pairs)
        precision = true_pos / max(1, sum(pred for pred, _ in pairs))
        recall = true_pos / sum(expected for _, expected in pairs)
        print(
            f"Duplicate precision={precision:.2f}, recall={recall:.2f}, n={len(pairs)}"
        )
        self.assertEqual((precision, recall), (1, 1))
