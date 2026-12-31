"""Shared client for optional live runs against the selected text model."""
import json
import os
import time
import urllib.request


class Model:
    def __init__(self):
        self.calls = []

    def run(self, instruction, payload):
        key = os.environ.get("DEEPSEEK_API_KEY")
        if not key:
            raise SystemExit("DEEPSEEK_API_KEY is required for --live")
        request = urllib.request.Request(
            "https://api.deepseek.com/chat/completions",
            data=json.dumps({
                "model": "deepseek-flash",
                "temperature": 0,
                "thinking": {"type": "disabled"},
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": instruction},
                    {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
                ],
            }).encode(),
            headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"},
        )
        started = time.perf_counter()
        call = {"status": "failed"}
        self.calls.append(call)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                result = json.load(response)
            message = json.loads(result["choices"][0]["message"]["content"])
            call.update(status="ok", usage=result.get("usage", {}))
            return message
        finally:
            call["elapsedMs"] = round((time.perf_counter() - started) * 1000, 2)
