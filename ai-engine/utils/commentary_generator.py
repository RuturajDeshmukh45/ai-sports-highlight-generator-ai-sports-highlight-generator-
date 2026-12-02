"""
commentary_generator.py
=======================
Generates AI commentary text for detected sports events.
Uses template-based generation (no external API needed).
Can be extended to use OpenAI GPT or Google Gemini for richer commentary.

KEY CONCEPTS FOR BEGINNERS:
- Template: A pre-written sentence with blank spots to fill in
- Random choice: Pick one sentence randomly from a list so it sounds varied
- In production: Replace templates with an API call to GPT-4 or Gemini
"""

import random
from typing import Dict


# Commentary templates per sport and event type
# {player} and {sport} are placeholders filled in at runtime
COMMENTARY_TEMPLATES = {
    'cricket': {
        'six': [
            "What a magnificent six! The ball sails high over the boundary rope!",
            "Incredible shot! That's gone a long way into the stands!",
            "He's launched it into orbit! Maximum! Six runs!",
            "Pure timing and power — that's what cricket is all about!",
            "The crowd erupts as the ball clears the boundary with ease!",
        ],
        'wicket': [
            "Bowled him! The stumps are shattered! What a delivery!",
            "OUT! The fielder takes a stunning catch — the crowd goes absolutely wild!",
            "He's done it! The batsman has to walk back to the pavilion!",
            "Gone! That's a crucial wicket at a crucial time in this match!",
            "The bowler strikes! Another wicket falls — the game has turned!",
        ],
        'four': [
            "Four runs! Beautifully placed through the covers!",
            "That races to the boundary! Excellent placement by the batsman!",
            "Driven to the fence — textbook cricket shot!",
        ],
        'boundary': [
            "To the boundary! The fielder had no chance!",
            "Four more runs! The batsman is in magnificent form today!",
        ],
        'default': [
            "What an incredible moment in this match!",
            "The crowd is on their feet! Absolutely sensational!",
        ],
    },
    'football': {
        'goal': [
            "GOAL! The net bulges and the crowd goes absolutely berserk!",
            "He's done it! An incredible finish and the ball is in the back of the net!",
            "GOOOAL! What a strike! The goalkeeper had absolutely no chance!",
            "Sensational! A moment of pure class from a world-class player!",
        ],
        'save': [
            "What a save! The goalkeeper defies logic with that stop!",
            "Unbelievable reflexes! How did he keep that out?",
            "The goalkeeper is the hero! A save of the highest quality!",
        ],
        'default': [
            "Breathtaking football from start to finish!",
            "This is why we love the beautiful game!",
        ],
    },
    'basketball': {
        'dunk': [
            "SLAM DUNK! He threw it down with incredible authority!",
            "Posterized! An absolute monster jam!",
            "The building is shaking! What an electrifying dunk!",
        ],
        'three_pointer': [
            "Splash! From downtown — that's a three-pointer!",
            "From way beyond the arc — and it's GOOD! Three points!",
        ],
        'default': [
            "Incredible basketball! A play for the highlight reel!",
            "This crowd is going absolutely crazy!",
        ],
    },
    'tennis': {
        'ace': [
            "ACE! The returner couldn't even get a racket on that!",
            "Unreturnable serve! That's a clean ace!",
        ],
        'winner': [
            "Winner! Impossible to reach! Stunning shot!",
            "What precision! That landed right on the line for a clean winner!",
        ],
        'default': [
            "Extraordinary tennis on display here today!",
            "A moment of pure brilliance from this champion!",
        ],
    }
}


class CommentaryGenerator:
    """
    Generates commentary text for sports events.
    
    USAGE:
        gen = CommentaryGenerator(sport='cricket')
        text = gen.generate(event)
    """

    def __init__(self, sport: str = 'cricket'):
        self.sport = sport.lower()

    def generate(self, event: Dict) -> str:
        """
        Generate commentary for a detected event.
        
        Args:
            event: Event dict with 'type', 'timestamp', 'confidence', etc.
        
        Returns:
            Commentary string
        """
        event_type = event.get('type', 'default').lower().replace(' ', '_')
        sport_templates = COMMENTARY_TEMPLATES.get(self.sport, {})

        # Try to get specific event templates, fall back to default
        templates = sport_templates.get(event_type, sport_templates.get('default', [
            "An amazing moment in this match!",
            "The crowd is on their feet! What a highlight!",
        ]))

        # Pick a random template
        commentary = random.choice(templates)

        return commentary

    def generate_full_intro(self, video_title: str, sport: str, event_count: int) -> str:
        """Generate an intro commentary for the full highlights reel."""
        return (
            f"Welcome to the highlights of {video_title}! "
            f"We've got {event_count} incredible moments from today's {sport} action. "
            f"Sit back and enjoy the very best of the game!"
        )
