"""EXP-02 use the same annotated answers for both review modes."""
import argparse
import json
import time

from model import Model

QUESTIONS = [
    {"id": "Q1", "question": "如何验证优化效果？", "answer": "最初看起来快了很多。后来在同样负载下测得 200ms 降至 110ms。"},
    {"id": "Q2", "question": "如何恢复失败的写入？", "answer": "写入失败后记录错误并重试。"},
    {"id": "Q3", "question": "如何证明优化有效？", "answer": "上线后快了不少。"},
]
ANSWERS = {row["id"]: row["answer"] for row in QUESTIONS}
ISSUE = "NO_MEASUREMENT"
GOLD = {("Q3", ISSUE)}


def candidate(qa, evidence_qa, quote):
    return {"qaId": qa, "code": ISSUE, "evidenceQaId": evidence_qa, "quote": quote}


def fixture(roles):
    baseline = [
        candidate("Q1", "Q1", "最初看起来快了很多。"),
        candidate("Q2", "Q3", "上线后快了不少。"),
        candidate("Q3", "Q3", "上线后快了不少。"),
    ]
    if len(roles) == 1:
        return baseline, [{"role": "evaluate"}]
    return [baseline[-1]], [
        {"role": "evaluate"}, {"role": "challenge"}, {"role": "reconcile"},
    ]


def live(model, roles):
    payload = {"questions": QUESTIONS, "job": None}
    roles_log = []
    for role in roles:
        if role == "evaluate":
            payload["evaluation"] = model.run(
                "评估每个完整原答是否缺量化数据，岗位为空时不判断岗位。"
                "仅输出 JSON 对象，issues 数组成员字段为 qaId、code（NO_MEASUREMENT）、"
                "evidenceQaId 与 quote（原文连续引文）。",
                payload,
            )
        elif role == "challenge":
            payload["challenge"] = model.run(
                "核查初评，重点查错题引用和上下文对初评的反例。输出 JSON 对象。",
                payload,
            )
        else:
            payload["evaluation"] = model.run(
                "复核初评和质疑。仅输出 JSON 对象，issues 数组成员字段为 qaId、"
                "code（NO_MEASUREMENT）、evidenceQaId 与 quote（同题原文连续引文）。",
                payload,
            )
        roles_log.append({"role": role, **model.calls[-1]})
    return payload["evaluation"]["issues"], roles_log


def score(candidates, calls, started, mode):
    valid = []
    rejected = []
    for item in candidates:
        qa, quote = item.get("qaId"), item.get("quote")
        key = (qa, item.get("code"))
        if qa != item.get("evidenceQaId") or not quote or quote not in ANSWERS.get(qa, ""):
            rejected.append({"candidate": item, "reason": "INVALID_SOURCE"})
        elif key not in GOLD:
            rejected.append({"candidate": item, "reason": "UNSUPPORTED_BY_FULL_ANSWER"})
        else:
            valid.append(item)
    hits = {(item["qaId"], item["code"]) for item in valid}
    return {
        "mode": mode, "candidateCount": len(candidates), "validCount": len(valid),
        "validRatio": len(valid) / len(candidates) if candidates else None,
        "matchedGold": len(hits), "goldCount": len(GOLD), "jobFit": None,
        "elapsedMs": round((time.perf_counter() - started) * 1000, 2),
        "roleStages": len(calls), "calls": calls, "rejected": rejected,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    results = []
    for roles in (["evaluate"], ["evaluate", "challenge", "reconcile"]):
        started = time.perf_counter()
        candidates, calls = live(Model(), roles) if args.live else fixture(roles)
        results.append(score(candidates, calls, started, "+".join(roles)))
    if not args.live:
        assert [(r["candidateCount"], r["validCount"]) for r in results] == [(3, 1), (1, 1)]
    print(json.dumps({"source": "deepseek" if args.live else "fixture", "results": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
