"""EXP-03 compare actions on the same question and preserve round semantics."""
import argparse
import json

from model import Model

QUESTION = "在相同测试负载下，优化前后的结果是什么？你如何确认变化稳定？"
CASES = [
    ("完整", "同一批 1000 个请求，P95 从 200ms 到 110ms，重复五次边界一致。",
     "INCREASE_DIFFICULTY", "如果 P99 反而升高，你会怎样解释这项取舍？"),
    ("遗漏", "同样负载下快了很多。", "FOLLOW_UP", "你说快了很多，优化前后各是多少毫秒？"),
    ("偏题", "平时我喜欢做界面设计。", "NEXT", "换一个项目，请说明如何通过数据检查性能。"),
]


def show_hint(state):
    return {"hint": "从负载、指标和重复验证三个方面组织回答。", "answered": len(state)}


def submit(state, turn_id, answer):
    previous = state.setdefault(turn_id, answer)
    if previous != answer:
        raise ValueError("ANSWER_CONFLICT")
    return len(state)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    results = []
    for condition, answer, expected, prompt in CASES:
        saved = {}
        assert show_hint(saved)["answered"] == 0
        assert submit(saved, "T1", answer) == submit(saved, "T1", answer) == 1
        model = Model()
        if args.live:
            output = model.run(
                "你是面试官。输出 JSON 对象，包含 action 和 question 两字段。"
                "缺关键信息追问（FOLLOW_UP），完整则提高难度（INCREASE_DIFFICULTY），"
                "偏题则切换题目（NEXT）。引用具体答句或遗漏点。只生成一道题。",
                {"question": QUESTION, "answer": answer},
            )
        else:
            output = {"action": expected, "question": prompt}
        results.append({
            "case": condition, "answer": answer, "expectedAction": expected, "result": output,
            "matchesAction": output.get("action") == expected,
            "answered": len(saved), "calls": model.calls,
        })
    print(json.dumps({"source": "deepseek" if args.live else "fixture",
                      "question": QUESTION, "results": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
