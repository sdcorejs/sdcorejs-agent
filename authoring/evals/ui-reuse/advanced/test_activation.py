"""Exercise review delivery classification with no provider calls."""
import unittest
from activation import inline, summarize


class AttachmentTest(unittest.TestCase):
    body = "---\nname: sdcorejs-review\n---\nReview code.\n"
    prompt = "$sdcorejs-review\n\nReview my diff."
    envelope = ("<skill>\n<name>sdcorejs-review</name>\n"
                "<path>/home/test/.agents/skills/sdcorejs-review/SKILL.md</path>\n"
                + body + "\n</skill>")
    task = {"source": "user", "message": prompt}
    attachment = {"source": "user", "message": envelope}
    answer = {"source": "agent", "message": "Findings"}

    def test_exact_body_in_distinct_turn(self):
        self.assertTrue(inline([self.task, self.attachment, self.answer], self.prompt, self.body))

    def test_a_mention_paste_or_echo_is_not_an_attachment(self):
        echo = {**self.attachment, "source": "agent"}
        for steps in ([self.task], [self.attachment], [self.task, echo],
                      [self.task, self.answer, self.attachment],
                      [self.task, self.attachment, self.attachment],
                      [{**self.task, "message": self.prompt + self.envelope}]):
            with self.subTest(steps=steps):
                self.assertFalse(inline(steps, self.prompt, self.body))

    def test_different_revision_or_skill(self):
        for body in (self.body.rstrip(), self.body.replace("code", "artifacts")):
            self.assertFalse(inline([self.task, self.attachment], self.prompt, body))
        altered = {"source": "user", "message": self.envelope.replace("/sdcorejs-review/", "/other/")}
        self.assertFalse(inline([self.task, altered], self.prompt, self.body))

    def test_execution_does_not_prove_activation(self):
        for evidence in ({}, {"supported": False, "passed": True, "score": 1}):
            reward = {"skill_execution": 0.625, "details": {"skill_execution": {"activation": evidence}}}
            pairs = {("a", True): (False, reward, 1), ("a", False): (False, {}, 1)}
            with self.subTest(evidence=evidence), self.assertRaises(ValueError):
                summarize({"a": True}, pairs)

    def test_delivery_and_grading_are_independent(self):
        def reward(score):
            return {"skill_execution": score, "details": {"skill_execution": {
                "activation": {"passed": score > 0, "score": score}}}}

        pairs = {("a", True): (True, reward(0), 0), ("a", False): (False, {}, 1),
                 ("b", True): (False, reward(0.75), 1), ("b", False): (False, {}, 0),
                 ("control", True): (False, reward(1), 1), ("control", False): (False, {}, 1)}
        expected = {"a": True, "b": True, "control": False}
        result = summarize(expected, pairs)
        self.assertEqual(result["inline_positive"], 1)
        self.assertEqual(result["evaluator_positive"], 1)
        self.assertEqual(result["goals_with"], 2)
        self.assertEqual(result["goals_without"], 2)
        with self.assertRaises(ValueError):
            summarize(expected, {**pairs, ("a", False): (True, {}, 1)})
        pairs.pop(("control", True))
        with self.assertRaises(ValueError):
            summarize(expected, pairs)


if __name__ == "__main__":
    unittest.main()
