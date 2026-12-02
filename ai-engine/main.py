"""
AI Sports Highlight Generator - Python AI Engine
================================================
This is the main entry point for the AI/Computer Vision engine.
It uses OpenCV, YOLO, and TensorFlow to detect sports events.

HOW IT WORKS:
1. Receives a video file path from the Node.js backend
2. Extracts frames using OpenCV
3. Detects objects using YOLO (ball, players, goalpost, stumps)
4. Classifies actions (six, wicket, goal, etc.)
5. Cuts highlight clips using FFmpeg
6. Generates AI commentary using a text model
7. Creates thumbnails for each clip
"""

import argparse
import json
import sys
import os

# Import our custom modules
from utils.video_processor import VideoProcessor
from utils.event_detector import EventDetector
from utils.clip_generator import ClipGenerator
from utils.commentary_generator import CommentaryGenerator
from utils.thumbnail_creator import ThumbnailCreator


def main():
    # ----------------------------------------------------------------
    # STEP 1: Read command-line arguments
    # ----------------------------------------------------------------
    parser = argparse.ArgumentParser(description='AI Sports Highlight Generator')
    parser.add_argument('--video', required=True, help='Path to input video file')
    parser.add_argument('--sport', default='cricket', help='Sport type: cricket, football, basketball, tennis')
    parser.add_argument('--output', default='./highlights', help='Output folder for highlight clips')
    parser.add_argument('--sensitivity', type=float, default=0.7, help='Detection sensitivity (0.0 - 1.0)')
    args = parser.parse_args()

    print(f"[AI Engine] Starting processing for: {args.video}")
    print(f"[AI Engine] Sport: {args.sport}")
    print(f"[AI Engine] Output folder: {args.output}")

    # Create output folder if it doesn't exist
    os.makedirs(args.output, exist_ok=True)

    # ----------------------------------------------------------------
    # STEP 2: Initialize all modules
    # ----------------------------------------------------------------
    processor   = VideoProcessor(args.video)
    detector    = EventDetector(sport=args.sport, sensitivity=args.sensitivity)
    clip_gen    = ClipGenerator(input_video=args.video, output_dir=args.output)
    commentator = CommentaryGenerator(sport=args.sport)
    thumbnailer = ThumbnailCreator(output_dir=args.output)

    # ----------------------------------------------------------------
    # STEP 3: Extract video information
    # ----------------------------------------------------------------
    print("PROGRESS:5")
    video_info = processor.get_video_info()
    print(f"[AI Engine] Video Info: {video_info['width']}x{video_info['height']} @ {video_info['fps']} FPS, Duration: {video_info['duration']:.1f}s")

    # ----------------------------------------------------------------
    # STEP 4: Extract frames from the video
    # ----------------------------------------------------------------
    print("PROGRESS:10")
    print("[AI Engine] Extracting frames...")
    frames = processor.extract_frames(sample_rate=2)  # 1 frame every 2 seconds
    print(f"[AI Engine] Extracted {len(frames)} frames for analysis")

    # ----------------------------------------------------------------
    # STEP 5: Run event detection on each frame
    # ----------------------------------------------------------------
    print("PROGRESS:20")
    print("[AI Engine] Running YOLO object detection...")
    detected_events = []

    for i, frame_data in enumerate(frames):
        # Update progress (20% to 70%)
        progress = 20 + int((i / len(frames)) * 50)
        if i % 10 == 0:
            print(f"PROGRESS:{progress}")

        # Detect events in this frame
        events = detector.detect_frame(frame_data['frame'], frame_data['timestamp'])
        detected_events.extend(events)

    print(f"[AI Engine] Detected {len(detected_events)} potential events")

    # ----------------------------------------------------------------
    # STEP 6: Filter and rank events by importance
    # ----------------------------------------------------------------
    print("PROGRESS:70")
    print("[AI Engine] Filtering and ranking events...")
    top_events = detector.filter_and_rank(detected_events, max_events=10)
    print(f"[AI Engine] Top {len(top_events)} highlight-worthy events selected")

    # Output each event for the Node.js backend to read
    for event in top_events:
        print(f"EVENT:{json.dumps(event)}")

    # ----------------------------------------------------------------
    # STEP 7: Generate highlight clips using FFmpeg
    # ----------------------------------------------------------------
    print("PROGRESS:80")
    print("[AI Engine] Cutting highlight clips with FFmpeg...")
    clips = clip_gen.generate_clips(top_events, clip_duration=15)
    print(f"[AI Engine] Generated {len(clips)} highlight clips")

    # ----------------------------------------------------------------
    # STEP 8: Generate AI commentary for each event
    # ----------------------------------------------------------------
    print("PROGRESS:88")
    print("[AI Engine] Generating AI commentary...")
    for event in top_events:
        commentary = commentator.generate(event)
        event['commentary'] = commentary
        print(f"[AI Engine] Commentary: {commentary[:60]}...")

    # ----------------------------------------------------------------
    # STEP 9: Create thumbnails for each clip
    # ----------------------------------------------------------------
    print("PROGRESS:94")
    print("[AI Engine] Creating thumbnails...")
    for clip in clips:
        thumb_path = thumbnailer.create(clip['path'], clip['timestamp'])
        clip['thumbnail'] = thumb_path

    # ----------------------------------------------------------------
    # STEP 10: Save final results to JSON
    # ----------------------------------------------------------------
    print("PROGRESS:98")
    results = {
        "video": args.video,
        "sport": args.sport,
        "total_events": len(top_events),
        "clips_generated": len(clips),
        "events": top_events,
        "clips": clips,
    }

    results_path = os.path.join(args.output, "results.json")
    with open(results_path, 'w') as f:
        json.dump(results, f, indent=2)

    print("PROGRESS:100")
    print(f"[AI Engine] ✅ Done! Results saved to: {results_path}")
    print(f"[AI Engine] Total highlight clips: {len(clips)}")

    # Return success exit code
    sys.exit(0)


if __name__ == "__main__":
    main()
