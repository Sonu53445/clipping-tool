from backend.ffmpeg_utils import generate_ass_content

segments = [
    {'id': 'seg_2', 'start': 12.88, 'end': 13.68, 'text': "And that's cool.", 'words': [{'word': ' And', 'start': 12.88, 'end': 12.98}, {'word': " that's", 'start': 12.98, 'end': 13.54}, {'word': ' cool.', 'start': 13.54, 'end': 13.68}]},
    {'id': 'seg_3', 'start': 16.68, 'end': 18.4, 'text': "And that's pretty much all there is to say.", 'words': [{'word': ' And', 'start': 16.68, 'end': 17.08}, {'word': " that's", 'start': 17.08, 'end': 17.32}, {'word': ' pretty', 'start': 17.32, 'end': 17.46}, {'word': ' much', 'start': 17.46, 'end': 17.58}, {'word': ' all', 'start': 17.58, 'end': 17.74}, {'word': ' there', 'start': 17.74, 'end': 17.92}, {'word': ' is', 'start': 17.92, 'end': 18.06}, {'word': ' to', 'start': 18.06, 'end': 18.2}, {'word': ' say.', 'start': 18.2, 'end': 18.4}]}
]

content = generate_ass_content(
    segments=segments,
    clip_start_sec=12.88,
    clip_duration_sec=6.18,
    caption_style='animated',
    caption_position='bottom',
    video_width=1080,
    video_height=1920
)
print('GENERATED ASS CONTENT:')
print(content)
