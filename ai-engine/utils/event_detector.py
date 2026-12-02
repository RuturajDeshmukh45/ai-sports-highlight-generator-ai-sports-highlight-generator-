"""
event_detector.py
=================
Uses YOLO (object detection) + motion analysis to detect sports events
like wickets, goals, sixes, crowd reactions, etc.

KEY CONCEPTS FOR BEGINNERS:
- YOLO: "You Only Look Once" - a fast AI model that can find objects in images
  It draws boxes around objects and says "this is a ball (95% sure)"
- Confidence Score: How sure the AI is (0.0 = not sure, 1.0 = 100% sure)
- Bounding Box: A rectangle drawn around a detected object [x, y, width, height]
- Motion Detection: Comparing two frames to see what moved (fast movement = exciting event)
"""

import cv2
import numpy as np
import os
from typing import List, Dict


# -----------------------------------------------------------------------
# YOLO MODEL SETUP
# -----------------------------------------------------------------------
# YOLO needs two files:
#   1. yolov4.weights — the actual AI model weights (downloaded separately)
#   2. yolov4.cfg    — the model configuration
#   3. coco.names    — list of objects YOLO can detect (80 objects like "person", "ball")
#
# Download links (add to docs/SETUP.md):
#   weights: https://github.com/AlexeyAB/darknet/releases/download/darknet_yolo_v3_optimal/yolov4.weights
#   cfg:     https://raw.githubusercontent.com/AlexeyAB/darknet/master/cfg/yolov4.cfg
#   names:   https://raw.githubusercontent.com/AlexeyAB/darknet/master/data/coco.names
# -----------------------------------------------------------------------

MODELS_DIR = os.path.join(os.path.dirname(__file__), '..', 'models')
YOLO_WEIGHTS = os.path.join(MODELS_DIR, 'yolov4.weights')
YOLO_CONFIG  = os.path.join(MODELS_DIR, 'yolov4.cfg')
YOLO_NAMES   = os.path.join(MODELS_DIR, 'coco.names')

# Sports events we want to detect (per sport)
SPORT_EVENTS = {
    'cricket':    ['six', 'four', 'wicket', 'catch', 'run_out', 'no_ball', 'wide'],
    'football':   ['goal', 'save', 'red_card', 'yellow_card', 'penalty', 'header'],
    'basketball': ['dunk', 'three_pointer', 'block', 'steal', 'buzzer_beater'],
    'tennis':     ['ace', 'double_fault', 'winner', 'break_point'],
}

# Objects that YOLO (COCO dataset) can identify that are sports-relevant
SPORTS_OBJECTS = {
    'person': 0,       # COCO class ID for person
    'sports ball': 32, # COCO class ID for ball
    'baseball bat': 34,
    'baseball glove': 35,
    'tennis racket': 38,
}


class EventDetector:
    """
    Detects sports events in video frames using:
    1. YOLO object detection (finds ball, players)
    2. Motion analysis (fast movement = potential highlight)
    3. Rule-based logic (ball trajectory = six/goal)
    
    USAGE:
        detector = EventDetector(sport='cricket', sensitivity=0.7)
        events = detector.detect_frame(frame, timestamp=45.5)
        top_events = detector.filter_and_rank(events, max_events=10)
    """

    def __init__(self, sport: str = 'cricket', sensitivity: float = 0.7):
        """
        Initialize detector.
        
        Args:
            sport: One of 'cricket', 'football', 'basketball', 'tennis'
            sensitivity: Detection threshold (higher = fewer but more confident events)
        """
        self.sport = sport.lower()
        self.sensitivity = sensitivity
        self.confidence_threshold = 1.0 - sensitivity  # 0.7 sensitivity → 0.3 threshold
        self.previous_frame = None   # For motion detection

        # Try to load YOLO model
        self.yolo_loaded = False
        self._load_yolo()

        print(f"[EventDetector] Sport: {self.sport}, Sensitivity: {self.sensitivity}")
        print(f"[EventDetector] YOLO loaded: {self.yolo_loaded}")

    def _load_yolo(self):
        """Load YOLO model weights. Falls back to motion-only detection if not available."""
        if not all(os.path.exists(p) for p in [YOLO_WEIGHTS, YOLO_CONFIG, YOLO_NAMES]):
            print("[EventDetector] ⚠️  YOLO model files not found in ai-engine/models/")
            print("[EventDetector] ⚠️  Download them as described in docs/SETUP.md")
            print("[EventDetector] ℹ️  Falling back to motion-analysis only mode")
            return

        try:
            # Load the YOLO neural network
            self.net = cv2.dnn.readNet(YOLO_WEIGHTS, YOLO_CONFIG)
            self.net.setPreferableBackend(cv2.dnn.DNN_BACKEND_OPENCV)
            self.net.setPreferableTarget(cv2.dnn.DNN_TARGET_CPU)  # Use GPU if available: DNN_TARGET_CUDA

            # Load class names (what objects YOLO can detect)
            with open(YOLO_NAMES, 'r') as f:
                self.class_names = [line.strip() for line in f.readlines()]

            # Get output layer names
            layer_names = self.net.getLayerNames()
            self.output_layers = [layer_names[i - 1] for i in self.net.getUnconnectedOutLayers()]

            self.yolo_loaded = True
            print("[EventDetector] ✅ YOLO model loaded successfully")

        except Exception as e:
            print(f"[EventDetector] ❌ Failed to load YOLO: {e}")

    def detect_frame(self, frame: np.ndarray, timestamp: float) -> List[Dict]:
        """
        Analyze a single video frame and return any detected events.
        
        Args:
            frame: Video frame as NumPy array (from OpenCV)
            timestamp: Time in the video (seconds)
        
        Returns:
            List of detected events: [{ "type": "six", "confidence": 0.87, "timestamp": 45.5 }]
        """
        events = []

        # Method 1: Motion detection (works even without YOLO)
        motion_score = self._detect_motion(frame)
        if motion_score > 0.5:
            event = self._classify_event_by_motion(motion_score, timestamp)
            if event:
                events.append(event)

        # Method 2: YOLO object detection (only if model is loaded)
        if self.yolo_loaded:
            yolo_events = self._detect_with_yolo(frame, timestamp)
            events.extend(yolo_events)

        # Update previous frame for next comparison
        self.previous_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

        return events

    def _detect_motion(self, frame: np.ndarray) -> float:
        """
        Compare current frame to previous frame to measure how much moved.
        High motion = potentially exciting moment.
        
        Returns:
            Float from 0.0 (no motion) to 1.0 (extreme motion)
        """
        if self.previous_frame is None:
            return 0.0

        # Convert to grayscale (black & white) for easier comparison
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

        # Calculate the difference between frames
        # Pixels that changed a lot = moving objects
        diff = cv2.absdiff(self.previous_frame, gray)

        # Threshold: only count pixels that changed by more than 25 (out of 255)
        _, thresh = cv2.threshold(diff, 25, 255, cv2.THRESH_BINARY)

        # Score = percentage of pixels that changed
        changed_pixels = np.count_nonzero(thresh)
        total_pixels = frame.shape[0] * frame.shape[1]
        motion_score = changed_pixels / total_pixels

        return min(motion_score * 5, 1.0)  # Scale up (most changes are < 20%)

    def _classify_event_by_motion(self, motion_score: float, timestamp: float) -> Dict:
        """
        Use motion score to guess what kind of event happened.
        
        HOW IT WORKS:
        - Very high motion (>0.8): Likely a major event (six, goal, wicket)
        - Medium motion (0.5-0.8): Possibly a boundary, crowd reaction
        - This is simplified — real detection uses trajectory analysis + YOLO
        """
        if motion_score < self.confidence_threshold:
            return None

        sport_events = SPORT_EVENTS.get(self.sport, ['highlight'])
        
        # Select event type based on motion intensity
        if motion_score > 0.85:
            event_type = sport_events[0]   # Most exciting (six/goal/dunk)
            confidence = round(0.85 + (motion_score - 0.85) * 0.5, 2)
        elif motion_score > 0.65:
            event_type = sport_events[1] if len(sport_events) > 1 else sport_events[0]
            confidence = round(0.70 + motion_score * 0.1, 2)
        else:
            event_type = sport_events[-1]  # Less exciting
            confidence = round(0.60 + motion_score * 0.1, 2)

        return {
            "type": event_type,
            "confidence": min(confidence, 0.99),
            "timestamp": round(timestamp, 2),
            "detection_method": "motion_analysis",
            "sport": self.sport
        }

    def _detect_with_yolo(self, frame: np.ndarray, timestamp: float) -> List[Dict]:
        """
        Use YOLO neural network to detect objects in the frame.
        
        HOW YOLO WORKS:
        1. Resize frame to 416x416 pixels (YOLO input size)
        2. Convert to "blob" format that neural networks understand
        3. Pass through the network → get boxes + labels + confidence scores
        4. Apply NMS (Non-Maximum Suppression) to remove duplicate boxes
        
        Returns:
            List of events detected via object recognition
        """
        height, width = frame.shape[:2]

        # Create a blob (pre-processed image) for YOLO
        # Parameters: image, scale, size, mean subtraction, swap RB channels, crop
        blob = cv2.dnn.blobFromImage(frame, 1/255.0, (416, 416), swapRB=True, crop=False)

        # Feed blob to network
        self.net.setInput(blob)
        
        # Get predictions from all output layers
        outputs = self.net.forward(self.output_layers)

        # Parse detections
        boxes, confidences, class_ids = [], [], []

        for output in outputs:
            for detection in output:
                scores = detection[5:]          # Confidence scores for each class
                class_id = np.argmax(scores)    # Pick the class with highest score
                confidence = scores[class_id]   # How confident is YOLO?

                if confidence > self.confidence_threshold:
                    # YOLO gives center coordinates + size (normalized 0-1)
                    cx = int(detection[0] * width)
                    cy = int(detection[1] * height)
                    w  = int(detection[2] * width)
                    h  = int(detection[3] * height)
                    x  = cx - w // 2
                    y  = cy - h // 2

                    boxes.append([x, y, w, h])
                    confidences.append(float(confidence))
                    class_ids.append(class_id)

        # Non-Maximum Suppression: remove duplicate overlapping boxes
        indices = cv2.dnn.NMSBoxes(boxes, confidences, self.confidence_threshold, 0.4)

        events = []
        if len(indices) > 0:
            for i in indices.flatten():
                class_name = self.class_names[class_ids[i]] if class_ids[i] < len(self.class_names) else "unknown"
                
                # Only care about sports-relevant detections
                if class_name in ['sports ball', 'person']:
                    event = self._object_to_event(class_name, confidences[i], boxes[i], timestamp, width, height)
                    if event:
                        events.append(event)

        return events

    def _object_to_event(self, object_name: str, confidence: float, box: list,
                          timestamp: float, frame_width: int, frame_height: int) -> Dict:
        """
        Convert a detected object into a sports event.
        
        Example: Ball detected in top 20% of frame → could be a 'six' in cricket
                 Ball detected in goal area → 'goal' in football
        """
        x, y, w, h = box
        center_y = y + h // 2
        center_x = x + w // 2

        # Normalize position (0.0 = left/top, 1.0 = right/bottom)
        norm_y = center_y / frame_height
        norm_x = center_x / frame_width

        if object_name == 'sports ball':
            if self.sport == 'cricket' and norm_y < 0.2:
                # Ball in top 20% of frame = likely a six
                return {"type": "six", "confidence": round(confidence, 2),
                        "timestamp": timestamp, "detection_method": "yolo", "sport": self.sport}
            elif self.sport == 'football' and (norm_x < 0.1 or norm_x > 0.9):
                # Ball near left or right edge = goal area
                return {"type": "goal", "confidence": round(confidence, 2),
                        "timestamp": timestamp, "detection_method": "yolo", "sport": self.sport}

        return None

    def filter_and_rank(self, events: List[Dict], max_events: int = 10) -> List[Dict]:
        """
        From all detected events, pick the best ones.
        
        STRATEGY:
        1. Remove low-confidence detections
        2. Remove duplicate events (same time, same type)
        3. Sort by confidence score (highest first)
        4. Return top N events
        
        Args:
            events: All detected events
            max_events: Maximum number to return
        
        Returns:
            Filtered and ranked list of top events
        """
        if not events:
            return []

        # Remove duplicates: keep only one event per 3-second window
        filtered = []
        last_timestamp = -5  # Start before video begins

        # Sort by timestamp first
        sorted_events = sorted(events, key=lambda e: e['timestamp'])

        for event in sorted_events:
            time_gap = event['timestamp'] - last_timestamp
            if time_gap >= 3.0:  # At least 3 seconds between events
                filtered.append(event)
                last_timestamp = event['timestamp']

        # Sort by confidence (best detections first)
        ranked = sorted(filtered, key=lambda e: e['confidence'], reverse=True)

        # Return top N
        return ranked[:max_events]
