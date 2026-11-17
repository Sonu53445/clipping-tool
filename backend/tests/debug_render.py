import subprocess
from backend.ffmpeg_utils import render_clip_mp4, extract_thumbnail

segments = [
    {
        'id': 'seg_2',
        'start': 12.88,
        'end': 13.68,
        'text': "And that's cool.",
        'words': [
            {'word': ' And', 'start': 12.88, 'end': 12.98},
            {'word': " that's", 'start': 12.98, 'end': 13.54},
            {'word': ' cool.', 'start': 13.54, 'end': 13.68}
        ]
    },
    {
        'id': 'seg_3',
        'start': 16.68,
        'end': 18.4,
        'text': "And that's pretty much all there is to say.",
        'words': [
            {'word': ' And', 'start': 16.68, 'end': 17.08},
            {'word': " that's", 'start': 17.08, 'end': 17.32},
            {'word': ' pretty', 'start': 17.32, 'end': 17.46},
            {'word': ' much', 'start': 17.46, 'end': 17.58},
            {'word': ' all', 'start': 17.58, 'end': 17.74},
            {'word': ' there', 'start': 17.74, 'end': 17.92},
            {'word': ' is', 'start': 17.92, 'end': 18.06},
            {'word': ' to', 'start': 18.06, 'end': 18.2},
            {'word': ' say.', 'start': 18.2, 'end': 18.4}
        ]
    }
]

out_mp4 = 'data/test_debug_render.mp4'
ok = render_clip_mp4(
    source_video_path='data/uploads/jNQXAC9IVRw.mp4',
    output_mp4_path=out_mp4,
    start_sec=12.88,
    end_sec=19.06,
    aspect_ratio='9:16',
    resolution='1080p',
    subtitles_enabled=True,
    segments=segments,
    caption_style='animated',
    caption_position='bottom'
)
print('Render OK:', ok)

# Extract a frame at 0.5s into the clip (dialogue: "THAT'S COOL.")
extract_thumbnail(out_mp4, 'data/debug_frame_05.jpg', 0.5)
print('Frame at 0.5s extracted!')
