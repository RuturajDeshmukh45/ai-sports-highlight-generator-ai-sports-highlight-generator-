"""
clip_generator.py
=================
Uses FFmpeg to cut highlight clips from the original video.

KEY CONCEPTS FOR BEGINNERS:
- FFmpeg: A free command-line tool that can cut/merge/convert any video
- It's installed separately (not a Python library)
- We call it from Python using subprocess.run()
- We tell it: "Cut from timestamp X to X+15 seconds"
"""

import subprocess
import os
from typing import List, Dict


class ClipGenerator:
    """
    Generates highlight clips by cutting segments from the original video using FFmpeg.
    
    USAGE:
        gen = ClipGenerator(input_video="match.mp4", output_dir="./highlights")
        clips = gen.generate_clips(events, clip_duration=15)
    """

    def __init__(self, input_video: str, output_dir: str = './highlights'):
        """
        Args:
            input_video: Path to the full match video
            output_dir: Folder where highlight clips will be saved
        """
        self.input_video = input_video
        self.output_dir = output_dir
        os.makedirs(output_dir, exist_ok=True)

        # Check if FFmpeg is installed
        self.ffmpeg_available = self._check_ffmpeg()
        if not self.ffmpeg_available:
            print("[ClipGenerator] ⚠️  FFmpeg not found! Install it from https://ffmpeg.org/download.html")
            print("[ClipGenerator] ℹ️  Simulating clip generation without actual cutting")

    def _check_ffmpeg(self) -> bool:
        """Check if FFmpeg is installed on the system."""
        try:
            result = subprocess.run(['ffmpeg', '-version'], capture_output=True, text=True, timeout=5)
            return result.returncode == 0
        except (FileNotFoundError, subprocess.TimeoutExpired):
            return False

    def generate_clips(self, events: List[Dict], clip_duration: int = 15) -> List[Dict]:
        """
        For each detected event, cut a clip from the video.
        
        HOW IT WORKS:
        - Event at timestamp 45s → cut from 40s to 55s (5s before + 10s after)
        - FFmpeg command: ffmpeg -i input.mp4 -ss 40 -t 15 -c copy output_clip.mp4
        
        Args:
            events: List of detected events with timestamps
            clip_duration: Length of each highlight clip in seconds (default: 15)
        
        Returns:
            List of clip info: [{ "path": "...", "timestamp": 45.0, "event": {...} }]
        """
        clips = []
        buffer_before = 5   # Seconds before the event
        buffer_after = clip_duration - buffer_before  # Remaining seconds after

        for i, event in enumerate(events):
            timestamp = event.get('timestamp', 0)

            # Calculate clip start and end
            start = max(0, timestamp - buffer_before)  # Don't go before video start
            duration = clip_duration

            # Create output filename
            event_type = event.get('type', 'highlight').replace(' ', '_')
            clip_filename = f"highlight_{i+1:02d}_{event_type}_{int(timestamp)}s.mp4"
            clip_path = os.path.join(self.output_dir, clip_filename)

            if self.ffmpeg_available:
                success = self._cut_clip_ffmpeg(start, duration, clip_path)
            else:
                # Simulate clip creation (create empty file as placeholder)
                success = self._simulate_clip(clip_path)

            if success:
                clips.append({
                    "path": clip_path,
                    "filename": clip_filename,
                    "timestamp": timestamp,
                    "start_time": start,
                    "duration": duration,
                    "event": event
                })
                print(f"[ClipGenerator] ✅ Clip {i+1}: {clip_filename}")

        print(f"[ClipGenerator] Generated {len(clips)} clips in {self.output_dir}")
        return clips

    def _cut_clip_ffmpeg(self, start: float, duration: int, output_path: str) -> bool:
        """
        Cut a clip using FFmpeg.
        
        FFmpeg command breakdown:
        ffmpeg
          -i input.mp4          ← Input file
          -ss 40                ← Start at 40 seconds
          -t 15                 ← Duration: 15 seconds
          -c copy               ← Copy streams without re-encoding (FAST!)
          -avoid_negative_ts 1  ← Fix timestamp issues
          output_clip.mp4       ← Output file
        
        Args:
            start: Start time in seconds
            duration: Duration of clip in seconds
            output_path: Where to save the clip
        
        Returns:
            True if successful, False otherwise
        """
        cmd = [
            'ffmpeg',
            '-i', self.input_video,
            '-ss', str(start),          # Seek to start time
            '-t', str(duration),        # Duration
            '-c', 'copy',               # Copy codec (no re-encoding = fast)
            '-avoid_negative_ts', '1',
            '-y',                       # Overwrite if file exists
            output_path
        ]

        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=120  # Max 2 minutes per clip
            )
            if result.returncode == 0:
                return True
            else:
                print(f"[ClipGenerator] FFmpeg error: {result.stderr[-200:]}")
                return False
        except subprocess.TimeoutExpired:
            print("[ClipGenerator] FFmpeg timed out")
            return False
        except Exception as e:
            print(f"[ClipGenerator] Error: {e}")
            return False

    def _simulate_clip(self, output_path: str) -> bool:
        """Create a placeholder file when FFmpeg isn't available."""
        with open(output_path, 'w') as f:
            f.write("# Placeholder clip - install FFmpeg to generate real clips\n")
        return True

    def merge_clips(self, clips: List[Dict], output_name: str = "full_highlights.mp4") -> str:
        """
        Merge multiple highlight clips into one full highlight reel.
        
        HOW IT WORKS:
        1. Write list of clips to a text file (FFmpeg concat format)
        2. FFmpeg reads the list and merges them in order
        
        Args:
            clips: List of clip info dicts
            output_name: Name for the merged output file
        
        Returns:
            Path to the merged highlights file
        """
        if not clips:
            return None

        # Create concat file (FFmpeg requires this format)
        concat_file = os.path.join(self.output_dir, "concat_list.txt")
        with open(concat_file, 'w') as f:
            for clip in clips:
                # FFmpeg concat format: each line is "file 'path/to/clip.mp4'"
                f.write(f"file '{clip['path']}'\n")

        output_path = os.path.join(self.output_dir, output_name)

        if self.ffmpeg_available:
            cmd = [
                'ffmpeg',
                '-f', 'concat',         # Use concat demuxer
                '-safe', '0',           # Allow absolute paths
                '-i', concat_file,      # Input: list of clips
                '-c', 'copy',           # Copy without re-encoding
                '-y',
                output_path
            ]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
            if result.returncode == 0:
                print(f"[ClipGenerator] ✅ Merged reel saved: {output_path}")
                return output_path

        return None
