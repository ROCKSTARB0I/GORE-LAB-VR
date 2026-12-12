#!/usr/bin/env python3
# Makes tutorial/SCRIPT.md from the LINES table in src/tutorial.js, so the recording script and the
# in-game subtitles are always the same words. Run it after changing any line:
#   python3 tutorial/make_script.py
import re, os, json
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '..', 'src', 'tutorial.js'), encoding='utf-8').read()
body = src[src.index('export const LINES = ['):]
body = body[:body.index('\n];')]
STR = r'"((?:[^"\\]|\\.)*)"'
lines = []
for block in re.split(r"\n  \{ id: ", body)[1:]:
    lid = re.match(r"'(\w+)'", block).group(1)
    f = {k: json.loads('"' + m.group(1) + '"') for k in ('text', 'note', 'task', 'vr', 'desk') for m in [re.search(r'\b' + k + r': ' + STR, block)] if m}
    if re.search(r'\bsilent: true', block): continue   # text-box steps (e.g. skinning): nothing to record
    f['added'] = bool(re.search(r'\badded: true', block))   # new in the rooms version: Atlas hasn't recorded it yet
    lines.append((lid, f))

out = ['# Gore Lab tutorial: the voice-over script', '',
       'Made from `src/tutorial.js` by `tutorial/make_script.py`. The words here are exactly the subtitles the game shows,',
       'so if you change a line, change it in `src/tutorial.js` (the `LINES` table) and run the script again.', '',
       '## Recording tips', '',
       '- One file per line, named exactly as the **File** below plus `.mp3`, e.g. `t01_welcome.mp3`.',
       '- Put them in `gore-lab/audio/tutorial/` (that folder is already there). Upload that folder with the rest of the game.',
       '- MP3, mono is fine, 44.1 or 48 kHz, about 128 kbps. Leave roughly a quarter second of silence at the start and the end.',
       '- Say the words as written. Small changes are OK, but then update the line in `src/tutorial.js` so the subtitle matches.',
       '- Keep the same distance from the mic and the same loudness for every line; aim for peaks around -3 dB.',
       '- Missing files are fine: the game shows the subtitle and waits as long as it takes to read it, so you can add lines one at a time.',
       '- A line that waits for the player (it has a **Task**) is played once; the panel then shows the task, and a hint if they take a while.',
       '- The **Task** and **Hints** are on-screen only. You do not record them.',
       '- **(NEW)** marks a line added when the tutorial became seven rooms: it has never been recorded.', '',
       f'## The lines ({len(lines)})', '']
for i, (lid, f) in enumerate(lines, 1):
    out.append(f'### {i}. `{lid}`' + ('  (NEW)' if f.get('added') else ''))
    out.append('')
    out.append(f'**File:** `audio/tutorial/{lid}.mp3`  ')
    out.append(f'**Say:** "{f["text"]}"  ')
    out.append(f'**What\'s happening:** {f.get("note", "")}' + ('  ' if f.get('task') else ''))
    if f.get('task'):
        out.append(f'**Task (on screen):** {f["task"]}  ')
        out.append(f'**Hints (on screen, if they get stuck):** headset: {f.get("vr", "")} / keyboard: {f.get("desk", "")}')
    out.append('')
open(os.path.join(here, 'SCRIPT.md'), 'w', encoding='utf-8').write('\n'.join(out))
print('wrote SCRIPT.md:', len(lines), 'lines')
