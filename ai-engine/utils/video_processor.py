"""
video_processor.py
==================
Handles reading video files and extracting frames using OpenCV.

KEY CONCEPTS FOR BEGINNERS:
- OpenCV (cv2): A library that lets Python read, write, and process videos/images
- Frame: A single image from a video (like one page of a flipbook)
- FPS: Frames Per Second — how many images are shown each second in the video
- Timestamp: The time position in the video (in seconds)
"""

import cv2      # pip install opencv-python
import os
import numpy as np


class VideoProcessor:
    """
    Reads a video file and provides methods to extract frames.
    
    USAGE:
        processor = VideoProcessor("match.mp4")
        info = processor.get_video_info()
        frames = processor.extract_frames(sample_rate=2)
    """

    def __init__(self, video_path: str):
        """
        Initialize with a video file path.
        
        Args:
            video_path: Full path to the video file (e.g., "/uploads/match.mp4")
        """
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file not found: {video_path}")

        self.video_path = video_path

        # cv2.VideoCapture opens the video file so we can read it frame by frame
        self.cap = cv2.VideoCapture(video_path)

        if not self.cap.isOpened():
            raise ValueError(f"Cannot open video file: {video_path}")

        # Read basic video properties
        self.fps = self.cap.get(cv2.CAP_PROP_FPS)                    # Frames per second
        self.frame_count = int(self.cap.get(cv2.CAP_PROP_FRAME_COUNT))  # Total frames
        self.width = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))     # Video width in pixels
        self.height = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))   # Video height in pixels
        self.duration = self.frame_count / self.fps if self.fps > 0 else 0  # Total seconds

    def get_video_info(self) -> dict:
        """
        Returns basic information about the video.
        
        Returns:
            Dictionary with fps, duration, width, height, frame_count
        """
        return {
            "fps": round(self.fps, 2),
            "duration": round(self.duration, 2),
            "width": self.width,
            "height": self.height,
            "frame_count": self.frame_count,
            "path": self.video_path
        }

    def extract_frames(self, sample_rate: int = 1) -> list:
        """
        Extracts frames from the video at a given interval.
        
        Args:
            sample_rate: Extract 1 frame every N seconds (default: every 1 second)
                         e.g., sample_rate=2 means 1 frame every 2 seconds
        
        Returns:
            List of dicts: [{ "frame": numpy_array, "timestamp": float, "frame_number": int }]
        
        HOW IT WORKS:
        - We loop through the video
        - Every `sample_rate` seconds, we capture one frame
        - We store each frame as a NumPy array (grid of pixel values)
        """
        frames = []
        
        # How many video frames to skip between each sample
        frame_interval = int(self.fps * sample_rate)
        if frame_interval < 1:
            frame_interval = 1

        # Reset video to beginning
        self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

        frame_number = 0

        while True:
            # Read next frame from video
            # ret = True if frame was read successfully
            # frame = the actual image as a NumPy array (height x width x 3 colors)
            ret, frame = self.cap.read()

            if not ret:
                # End of video
                break

            # Only process every Nth frame
            if frame_number % frame_interval == 0:
                timestamp = frame_number / self.fps  # Convert frame number to seconds

                frames.append({
                    "frame": frame,             # The image data (NumPy array)
                    "timestamp": timestamp,     # Time in seconds
                    "frame_number": frame_number
                })

            frame_number += 1

        print(f"[VideoProcessor] Extracted {len(frames)} frames (1 per {sample_rate}s) from {self.duration:.1f}s video")
        return frames

    def get_frame_at(self, timestamp: float) -> np.ndarray:
        """
        Get a specific frame at a given timestamp (in seconds).
        
        Args:
            timestamp: Time in seconds (e.g., 45.5 = 45 seconds and 500ms)
        
        Returns:
            Frame as a NumPy array, or None if failed
        """
        # Jump to the specific position
        frame_number = int(timestamp * self.fps)
        self.cap.set(cv2.CAP_PROP_POS_FRAMES, frame_number)
        ret, frame = self.cap.read()
        return frame if ret else None

    def release(self):
        """Release the video file when done."""
        self.cap.release()

    def __del__(self):
        """Automatically release video when object is deleted."""
        if hasattr(self, 'cap') and self.cap:
            self.cap.release()
