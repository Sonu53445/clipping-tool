import subprocess
import os
from backend.ffmpeg_utils import get_ffmpeg_binary

def test():
    ffmpeg_bin = get_ffmpeg_binary()

    # 1. Create a 2-second test video
    subprocess.run([
        ffmpeg_bin, '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=2',
        '-c:v', 'libx264', '-t', '2', 'data/test_sub_in.mp4'
    ], capture_output=True)

    # 2. Create ASS subtitle file
    ass_content = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,60,&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,2,2,40,40,200,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.20,0:00:01.80,Default,,0,0,0,,{\\k40}TESTING {\\k40}ANIMATED {\\k80}SUBTITLES
"""

    with open('data/test.ass', 'w', encoding='utf-8') as f:
        f.write(ass_content)

    ass_path = os.path.abspath('data/test.ass').replace('\\', '/').replace(':', '\\:')
    vf = f"subtitles='{ass_path}'"

    cmd = [
        ffmpeg_bin, '-y', '-i', 'data/test_sub_in.mp4',
        '-vf', vf,
        '-c:v', 'libx264', 'data/test_sub_out.mp4'
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, errors='ignore')
    print('Return code:', res.returncode)
    if res.returncode != 0:
        print('FFmpeg stderr tail:', res.stderr[-400:])
    else:
        print('SUCCESS! Subtitles burned into MP4.')
        print('Output file size:', os.path.getsize('data/test_sub_out.mp4'))

    # Clean up
    for p in ['data/test_sub_in.mp4', 'data/test.ass', 'data/test_sub_out.mp4']:
        if os.path.exists(p): os.remove(p)

if __name__ == '__main__':
    test()
