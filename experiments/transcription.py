"""EXP-01 validate local media mechanics with synthetic interview speech."""
import argparse
import json
import math
import shutil
import subprocess
import wave
from pathlib import Path

RATE = 16000
LINES = [
    ("INTERVIEWER", "How did you measure the improvement?"),
    ("CANDIDATE", "Under the same load, response time decreased from two hundred to one hundred milliseconds."),
    ("INTERVIEWER", "How did you check that it was stable?"),
    ("UNKNOWN", "I repeated the measurement using the same data."),
]


def binary():
    installed = shutil.which("ffmpeg")
    if installed:
        return installed
    try:
        import imageio_ffmpeg
    except ImportError as error:
        raise SystemExit("Install FFmpeg or imageio-ffmpeg to run EXP-01") from error
    return imageio_ffmpeg.get_ffmpeg_exe()


def convert(*arguments):
    subprocess.run([binary(), "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                    *map(str, arguments)], check=True)


def synthesize(text, role, path):
    shell = shutil.which("powershell.exe")
    if not shell:
        raise SystemExit("Fixture generation requires Windows System.Speech")
    command = (
        "$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Speech; "
        "$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$voice.Rate = " + ("1" if role == "INTERVIEWER" else "-1") + "; "
        + ("$voice.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female); "
           if role == "INTERVIEWER" else
           "$voice.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Male); ")
        + "$voice.SetOutputToWaveFile('" + str(path).replace("'", "''") + "'); "
        + "$voice.Speak('" + text.replace("'", "''") + "'); $voice.Dispose()"
    )
    subprocess.run([shell, "-NoProfile", "-NonInteractive", "-Command", command], check=True)


def pcm(path):
    with wave.open(str(path)) as stream:
        assert (stream.getnchannels(), stream.getsampwidth(), stream.getframerate()) == (1, 2, RATE)
        return stream.readframes(stream.getnframes())


def prepare(folder):
    audio = folder / "interview.wav"
    labels = []
    with wave.open(str(audio), "wb") as output:
        output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        for index, (role, text) in enumerate(LINES):
            original, normalized = folder / f"voice-{index}.wav", folder / f"line-{index}.wav"
            synthesize(text, role, original)
            convert("-i", original, "-ac", 1, "-ar", RATE, normalized)
            start = output.tell()
            output.writeframes(pcm(normalized))
            labels.append({"role": role, "text": text, "startSample": start, "endSample": output.tell()})
            output.writeframes(bytes(RATE // 2))
    video = folder / "interview.mkv"
    convert("-f", "lavfi", "-i", "color=c=black:s=320x240:r=10", "-i", audio,
            "-c:v", "ffv1", "-c:a", "pcm_s16le", "-shortest", video)
    return audio, video, labels


def verify_pair(source, folder, labels):
    extracted = folder / f"{source.stem}-{source.suffix[1:]}-extracted.wav"
    convert("-i", source, "-map", "0:a:0", "-vn", "-ac", 1, "-ar", RATE, extracted)
    data = pcm(extracted)
    chunk_size = 3 * RATE
    attempts = {}
    chunks = {}
    fragments = []
    total = len(data) // 2
    def extract(index):
        start, stop = index * chunk_size, min(total, (index + 1) * chunk_size)
        attempts[index] = attempts.get(index, 0) + 1
        if index == 1 and attempts[index] == 1:
            raise TimeoutError("Injected timeout for the second segment")
        chunk = folder / f"{extracted.stem}-segment-{index + 1}.wav"
        convert("-i", extracted, "-af", f"atrim=start_sample={start}:end_sample={stop}", chunk)
        chunks[index] = pcm(chunk)
        for label in labels:
            low, high = max(start, label["startSample"]), min(stop, label["endSample"])
            if low < high:
                fragments.append((label["text"], start, low - start, high - start))
    failed = []
    for index in range(math.ceil(total / chunk_size)):
        try:
            extract(index)
        except TimeoutError:
            failed.append(index)
    for index in failed:
        extract(index)
    assert b"".join(chunks[index] for index in sorted(chunks)) == data
    reconstructed = []
    for label in labels:
        pieces = sorted((start + low, start + high) for text, start, low, high in fragments if text == label["text"])
        assert all(a[1] == b[0] for a, b in zip(pieces, pieces[1:]))
        reconstructed.append({**label, "offsetErrorSamples": max(abs(pieces[0][0] - label["startSample"]),
                                                                  abs(pieces[-1][1] - label["endSample"]))})
    answer = labels[1]
    playback = folder / f"{extracted.stem}-answer.wav"
    convert("-i", extracted, "-af",
            f"atrim=start_sample={answer['startSample']}:end_sample={answer['endSample']}", playback)
    assert pcm(playback) == data[2 * answer["startSample"]:2 * answer["endSample"]]
    assert attempts[1] == 2 and all(count == 1 for index, count in attempts.items() if index != 1)
    return {"source": source.name, "seconds": total / RATE, "segments": len(chunks),
            "mediaMatchesSource": data == pcm(folder / "interview.wav"),
            "maxOffsetErrorMs": max(row["offsetErrorSamples"] for row in reconstructed) * 1000 / RATE,
            "unknownRoleCount": sum(row["role"] == "UNKNOWN" for row in labels),
            "retryAttempts": attempts, "playbackFile": str(playback), "labels": reconstructed}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path("experiments/output/transcription"))
    args = parser.parse_args()
    folder = args.output.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    audio, video, labels = prepare(folder)
    results = [verify_pair(source, folder, labels) for source in (audio, video)]
    assert all(result["mediaMatchesSource"] and result["maxOffsetErrorMs"] == 0 for result in results)
    print(json.dumps({"recognition": "fixture", "results": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
