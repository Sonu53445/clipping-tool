import urllib.request
import urllib.parse
import json
import time
import sys

def main():
    url = 'http://127.0.0.1:8000/api/projects'
    form_data = urllib.parse.urlencode({
        'name': 'E2E YouTube Test Project',
        'source_type': 'youtube',
        'youtube_url': 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
        'clip_count': 1,
        'duration_min': 10,
        'duration_max': 20,
        'aspect_ratio': '9:16',
        'category': 'General',
        'caption_style': 'animated'
    }).encode()

    req = urllib.request.Request(url, data=form_data, method='POST')
    try:
        with urllib.request.urlopen(req) as resp:
            proj = json.loads(resp.read().decode())
            proj_id = proj['id']
            print(f"Created test project: {proj_id}")
    except Exception as e:
        print(f"Failed to create project: {e}")
        sys.exit(1)

    max_polls = 60
    for i in range(max_polls):
        time.sleep(2)
        poll_url = f"http://127.0.0.1:8000/api/projects/{proj_id}"
        try:
            with urllib.request.urlopen(poll_url) as resp:
                curr = json.loads(resp.read().decode())
                status = curr.get('status')
                progress = curr.get('progress')
                stages = curr.get('stages', [])
                active_stages = [f"{s['stage_key']}:{s['status']}({s['progress']}%)" for s in stages if s['status'] != 'pending']
                print(f"[{i+1}] Status: {status} | Overall: {progress}% | Active: {', '.join(active_stages)}")

                if status in ('completed', 'failed', 'cancelled'):
                    print(f"Final pipeline result: {status}")
                    if status == 'completed':
                        clips = curr.get('clips', [])
                        print(f"Generated clips count: {len(clips)}")
                        for c in clips:
                            print(f"  Clip: {c['title']} -> {c.get('video_url')}")
                        sys.exit(0)
                    else:
                        print(f"Pipeline error: {curr.get('error_message')}")
                        sys.exit(1)
        except Exception as e:
            print(f"Polling error: {e}")

    print("Pipeline timed out polling.")
    sys.exit(1)

if __name__ == '__main__':
    main()
