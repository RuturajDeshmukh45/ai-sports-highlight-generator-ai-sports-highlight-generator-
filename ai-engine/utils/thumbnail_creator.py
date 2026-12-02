"""
thumbnail_creator.py
====================
Creates thumbnail images for highlight clips using OpenCV.

KEY CONCEPTS FOR BEGINNERS:
- Thumbnail: A small preview image shown before playing a video
- We extract a frame from the clip and add text overlay on it
- cv2.putText(): Draws text on an image at given coordinates
- cv2.rectangle(): Draws a filled colored rectangle (used for text background)
"""

import cv2
import os
import numpy as np
from typing import Optional


class ThumbnailCreator:
    """
    Creates thumbnail images from video clips.
    
    USAGE:
        creator = ThumbnailCreator(output_dir='./highlights')
        thumb_path = creator.create(clip_path='clip1.mp4', timestamp=5.0)
    """

    def __init__(self, output_dir: str = './highlights', size: tuple = (640, 360)):
        """
        Args:
            output_dir: Where to save thumbnail images
            size: Thumbnail dimensions (width, height). Default: 640x360 (16:9)
        """
        self.output_dir = output_dir
        self.thumb_width, self.thumb_height = size
        os.makedirs(output_dir, exist_ok=True)

    def create(self, clip_path: str, timestamp: float = 2.0,
               label: str = 'HIGHLIGHT', event_type: str = '') -> Optional[str]:
        """
        Extract a frame from a video clip and save it as a thumbnail.
        
        HOW IT WORKS:
        1. Open the clip with OpenCV
        2. Jump to the given timestamp
        3. Read that frame
        4. Resize to thumbnail size
        5. Add text overlay (event type, "HIGHLIGHT" badge)
        6. Save as .jpg
        
        Args:
            clip_path: Path to the video clip file
            timestamp: Time in seconds to grab frame from
            label: Text to overlay on thumbnail
            event_type: Type of event (e.g., "Six", "Goal")
        
        Returns:
            Path to saved thumbnail, or None if failed
        """
        # Generate thumbnail filename from clip filename
        base_name = os.path.splitext(os.path.basename(clip_path))[0]
        thumb_path = os.path.join(self.output_dir, f"{base_name}_thumb.jpg")

        # Try to open the clip
        if not os.path.exists(clip_path) or clip_path.endswith('.txt'):
            # Clip doesn't exist or is a placeholder — create a colored placeholder thumbnail
            return self._create_placeholder(thumb_path, label, event_type)

        cap = cv2.VideoCapture(clip_path)
        if not cap.isOpened():
            return self._create_placeholder(thumb_path, label, event_type)

        # Jump to the desired timestamp
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        frame_number = int(timestamp * fps)
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_number)

        ret, frame = cap.read()
        cap.release()

        if not ret:
            return self._create_placeholder(thumb_path, label, event_type)

        # Resize frame to thumbnail dimensions
        frame = cv2.resize(frame, (self.thumb_width, self.thumb_height))

        # Add visual overlays
        frame = self._add_overlay(frame, label, event_type)

        # Save thumbnail
        cv2.imwrite(thumb_path, frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
        print(f"[ThumbnailCreator] ✅ Thumbnail saved: {thumb_path}")
        return thumb_path

    def _add_overlay(self, frame: np.ndarray, label: str, event_type: str) -> np.ndarray:
        """
        Add text overlay and badges to a frame.
        
        Overlay elements:
        - Top-left: "HIGHLIGHT" badge (red background)
        - Bottom: Semi-transparent dark bar with event type text
        
        Args:
            frame: Image as NumPy array
            label: Main label (e.g., "HIGHLIGHT")
            event_type: Event type (e.g., "Six", "Goal")
        
        Returns:
            Frame with overlays added
        """
        h, w = frame.shape[:2]

        # ── Top-left "HIGHLIGHT" badge ──────────────────────────────
        badge_text = label.upper()
        badge_font = cv2.FONT_HERSHEY_DUPLEX
        badge_scale = 0.6
        badge_thickness = 1

        (text_w, text_h), _ = cv2.getTextSize(badge_text, badge_font, badge_scale, badge_thickness)
        padding = 8

        # Draw red background rectangle
        cv2.rectangle(frame,
                      (10, 10),
                      (10 + text_w + 2 * padding, 10 + text_h + 2 * padding),
                      (0, 0, 200),   # BGR color: Red
                      -1)            # -1 = filled

        # Draw badge text
        cv2.putText(frame, badge_text,
                    (10 + padding, 10 + text_h + padding - 2),
                    badge_font, badge_scale,
                    (255, 255, 255),  # White text
                    badge_thickness, cv2.LINE_AA)

        # ── Bottom event type bar ────────────────────────────────────
        if event_type:
            # Create semi-transparent dark overlay on bottom 15% of image
            overlay = frame.copy()
            bar_height = int(h * 0.15)
            cv2.rectangle(overlay, (0, h - bar_height), (w, h), (0, 0, 0), -1)

            # Blend: 60% original + 40% dark overlay
            cv2.addWeighted(overlay, 0.6, frame, 0.4, 0, frame)

            # Draw event type text centered on the bar
            event_font = cv2.FONT_HERSHEY_DUPLEX
            event_scale = 0.8
            event_thickness = 2
            event_text = event_type.upper()

            (et_w, et_h), _ = cv2.getTextSize(event_text, event_font, event_scale, event_thickness)
            text_x = (w - et_w) // 2
            text_y = h - bar_height + (bar_height + et_h) // 2

            cv2.putText(frame, event_text,
                        (text_x, text_y),
                        event_font, event_scale,
                        (255, 220, 0),  # Golden yellow text
                        event_thickness, cv2.LINE_AA)

        return frame

    def _create_placeholder(self, thumb_path: str, label: str, event_type: str) -> str:
        """
        Create a colored placeholder image when the video clip doesn't exist yet.
        Used when FFmpeg isn't installed or clips are simulated.
        """
        # Create a dark blue gradient-like background
        frame = np.zeros((self.thumb_height, self.thumb_width, 3), dtype=np.uint8)
        frame[:] = (30, 20, 50)  # Dark purple background (BGR)

        # Add a subtle pattern
        for y in range(0, self.thumb_height, 30):
            cv2.line(frame, (0, y), (self.thumb_width, y), (40, 30, 60), 1)

        # Add sports icon emoji text (OpenCV doesn't support emoji, so use text)
        cv2.putText(frame, "AI SPORTS HIGHLIGHTS",
                    (self.thumb_width // 2 - 180, self.thumb_height // 2 - 20),
                    cv2.FONT_HERSHEY_DUPLEX, 0.7,
                    (150, 100, 255), 2, cv2.LINE_AA)

        if event_type:
            cv2.putText(frame, event_type.upper(),
                        (self.thumb_width // 2 - 60, self.thumb_height // 2 + 30),
                        cv2.FONT_HERSHEY_DUPLEX, 1.0,
                        (255, 220, 0), 2, cv2.LINE_AA)

        cv2.imwrite(thumb_path, frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
        return thumb_path
