# 转写、评审与追问实验

使用 Python 3 运行。默认只处理脚本内的虚构样例。生成的文件写入 `experiments/output/`。

| 任务 | 命令 | 2026-12-31 实测 |
|---|---|---|
| EXP-01 | `python experiments/transcription.py` | Windows 合成两种语速的四句对白。FFmpeg 7.1 分别读入 15.40575 秒 WAV 和含 PCM 音轨的 MKV。每种输入切 6 段，重新拼接与源 PCM 一致。按标注计算的最大时标偏差为 0 ms，保留 1 个角色不明片段，第 2 段注入超时后仅该段重试。回听文件与标注时间区间的 PCM 一致。 |
| EXP-02 | `python experiments/review.py` | 相同标注原答下，固定的仅评估模式输入 3 个候选，核验保留 1 个。固定的三角色模式输入 1 个候选，保留 1 个。拦住错题引用和被完整原答推翻的判断，缺岗位时岗位匹配度为空。脚本记录候选分母、有效数、耗时和角色阶段。 |
| EXP-03 | `python experiments/follow_up.py` | 固定样例覆盖完整回答提高难度、遗漏数字追问、偏题改问。查看提示时已答数为 0，重发同一答复后仍为 1。 |

EXP-01 使用 Windows System.Speech。FFmpeg 可从 PATH 获取，也可安装 `imageio-ffmpeg==0.6.0` 使用其本地二进制。时间偏差以已生成的人工标注为基准，ASR 字错率和说话人识别质量需使用 Paraformer 的实际返回再测。

EXP-02 和 EXP-03 增加 `--live` 后使用 `DEEPSEEK_API_KEY` 调用已选模型，记录真实调用耗时和用量。固定样例的角色阶段数和通过率用于验证实验脚本。模型质量与实际计费需实测，本轮真实模型调用数为 0。
