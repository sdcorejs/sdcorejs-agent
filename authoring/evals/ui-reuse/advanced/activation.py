"""Inspect a trusted, retained Codex Review run without changing NVIDIA's verdict."""
import argparse
import hashlib
import json
from pathlib import Path
import re

from skillevaluator.tier3.harbor.activation import summarize_skill_activation


def inline(steps, prompt, body):
    """Look for an exact extra attachment after the recorded task, before the agent."""
    messages = []
    for step in steps:
        if step["source"] == "agent":
            break
        if step["source"] == "user":
            messages.append(step["message"].removesuffix("\n"))
    if len(messages) < 2 or messages[-2] != prompt or messages.count(prompt) != 1:
        return False
    template = (r"<skill>\n<name>sdcorejs-review</name>\n"
                r"<path>/[^<>\n]*/sdcorejs-review/SKILL\.md</path>\n"
                + re.escape(body) + r"\n</skill>")
    return bool(re.fullmatch(template, messages[-1]))


def summarize(expected, pairs):
    if not expected or set(pairs) != {(key, arm) for key in expected for arm in (True, False)}:
        raise ValueError("Require one scored trial per case and arm")
    if any(attached and not (arm and expected[key])
           for (key, arm), (attached, _, _) in pairs.items()):
        raise ValueError("Unexpected attachment in the control or baseline")
    positive = [pairs[key, True] for key, trigger in expected.items() if trigger]
    activation = summarize_skill_activation(reward for _, reward, _ in positive)
    if activation["unknown_trials"] or activation["positive_trials"] != len(positive):
        raise ValueError("Incomplete activation evidence for positive trials")
    if any(goal is None for _, _, goal in pairs.values()):
        raise ValueError("Missing goal accuracy")
    return dict(positive_cases=len(positive),
                inline_positive=sum(item[0] for item in positive),
                evaluator_positive=activation["activated_trials"],
                evaluator_status=activation["status"],
                goals_with=sum(pairs[key, True][2] == 1 for key in expected),
                goals_without=sum(pairs[key, False][2] == 1 for key in expected))


def inspect(run, manifest):
    meta = json.loads((run / "result.json").read_bytes())
    dataset = json.loads((run / "dataset_snapshot.json").read_bytes())
    rows = dataset["dataset"]
    if (meta["dataset_digest"] != dataset["dataset_digest"] or
            meta["execution_status"] != "succeeded" or
            meta["expected_attempts"] != meta["scored_attempts"] or
            meta["scored_attempts"] != 2 * len(rows)):
        raise ValueError("Expected a complete paired run with matching dataset")
    expected = {}
    prompts = {}
    for case in rows:
        key = case["id"]
        if (key in expected or case["evaluated_skill"] != "sdcorejs-review" or
                case["expected_skill"] not in (None, "sdcorejs-review")):
            raise ValueError("Require unique labeled Review cases")
        expected[key] = case["expected_skill"] is not None
        prompts[key] = case["prompt"]
    body = manifest.read_bytes()
    pairs = {}
    for f in (run / "_harbor-jobs").glob("*-codex-*-attempt*/*/verifier/skill_evaluator_reward.json"):
        reward = json.loads(f.read_bytes())
        key, arm = reward["entry_id"], reward["has_skill"]
        if key not in prompts or type(arm) is not bool or (key, arm) in pairs:
            raise ValueError("Duplicate or unknown trial")
        steps = json.loads((f.parents[1] / "agent/trajectory.json").read_bytes())["steps"]
        if not any(s["source"] == "user" and s["message"].removesuffix("\n") == prompts[key] for s in steps):
            raise ValueError("Trajectory does not contain the recorded task")
        attached = inline(steps, prompts[key], body.decode())
        pairs[key, arm] = (attached, reward, reward["goal_accuracy"])
    return dict(scope="delivery diagnostic only", run=meta["run_id"],
                dataset_sha256=meta["dataset_digest"], manifest_sha256=hashlib.sha256(body).hexdigest(),
                **summarize(expected, pairs))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    print(json.dumps(inspect(args.run, args.manifest)))
