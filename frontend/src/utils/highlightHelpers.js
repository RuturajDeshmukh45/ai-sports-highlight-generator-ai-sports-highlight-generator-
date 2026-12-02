export const SPORT_EVENT_TAGS = {
  Cricket: ["Six", "Four", "Wicket", "Catch", "Run Out", "Century", "Key Moment"],
  Football: ["Goal", "Save", "Assist", "Free Kick", "Penalty", "Header", "Key Moment"],
  Basketball: ["Dunk", "3-Pt", "Block", "Steal", "Buzzer Beater", "Alley-oop", "Key Moment"],
  Tennis: ["Ace", "Winner", "Break Point", "Rally", "Match Point", "Key Moment"]
};

export function getTagsForSport(sport = "Cricket") {
  const key = Object.keys(SPORT_EVENT_TAGS).find(
    (k) => k.toLowerCase() === String(sport || "").toLowerCase()
  );
  return SPORT_EVENT_TAGS[key || "Cricket"];
}

export function formatSecondsToMMSS(seconds) {
  const safe = Math.max(0, Number.isFinite(Number(seconds)) ? Number(seconds) : 0);
  const mins = Math.floor(safe / 60).toString().padStart(2, "0");
  const secs = Math.floor(safe % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export function parseTimeInputToSeconds(value) {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : 0;
  const raw = String(value || "").trim();
  if (!raw) return 0;
  if (raw.includes(":")) {
    const parts = raw.split(":").map((p) => Number(p.trim()));
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return Math.max(0, parts[0] * 60 + parts[1]);
    }
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
  }
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function hasAnyMatchDetails(matchDetails) {
  if (!matchDetails || typeof matchDetails !== "object") return false;
  return Boolean(
    matchDetails.matchTitle?.trim() ||
    matchDetails.teamA?.trim() ||
    matchDetails.teamB?.trim() ||
    matchDetails.tournament?.trim() ||
    matchDetails.playerFocus?.trim() ||
    matchDetails.venue?.trim() ||
    matchDetails.notes?.trim()
  );
}

export function formatMatchDetailsSummary(matchDetails) {
  if (!matchDetails || typeof matchDetails !== "object") return "";
  const parts = [];
  if (matchDetails.teamA && matchDetails.teamB) {
    parts.push(`${matchDetails.teamA} vs ${matchDetails.teamB}`);
  } else if (matchDetails.teamA || matchDetails.teamB) {
    parts.push(matchDetails.teamA || matchDetails.teamB);
  }
  if (matchDetails.tournament) parts.push(matchDetails.tournament);
  if (matchDetails.playerFocus) parts.push(`Key: ${matchDetails.playerFocus}`);
  if (matchDetails.venue) parts.push(matchDetails.venue);
  return parts.join(" • ");
}

export function buildLocalMatchAwareEvents(sport = "Cricket", matchDetails = {}) {
  const normalized = String(sport || "Cricket").toLowerCase();
  const player = matchDetails?.playerFocus ? matchDetails.playerFocus.trim() : "";
  const teams = matchDetails?.teamA && matchDetails?.teamB
    ? `${matchDetails.teamA} vs ${matchDetails.teamB}`
    : (matchDetails?.teamA || matchDetails?.teamB || "");
  const tourney = matchDetails?.tournament ? ` (${matchDetails.tournament})` : "";

  if (normalized === "cricket") {
    return [
      { time: "00:25", label: `${player ? `${player} — ` : ""}Massive Six over Long-on${tourney}`, tag: "Six", seconds: 25, source: "ai" },
      { time: "01:14", label: `Clean Bowled - Yorker${teams ? ` in ${teams}` : ""}`, tag: "Wicket", seconds: 74, source: "ai" },
      { time: "02:40", label: `${player ? `${player} ` : ""}Boundary through Covers`, tag: "Four", seconds: 160, source: "ai" }
    ];
  }
  if (normalized === "football") {
    return [
      { time: "00:32", label: `${player ? `${player} ` : ""}Goal from Outside Box${tourney}`, tag: "Goal", seconds: 32, source: "ai" },
      { time: "01:45", label: `Crucial Diving Save${teams ? ` (${teams})` : ""}`, tag: "Save", seconds: 105, source: "ai" },
      { time: "03:10", label: `${player ? `${player} ` : ""}Counter-attack Breakaway`, tag: "Play", seconds: 190, source: "ai" }
    ];
  }
  if (normalized === "basketball") {
    return [
      { time: "00:18", label: `${player ? `${player} — ` : ""}Two-handed Fastbreak Dunk${tourney}`, tag: "Dunk", seconds: 18, source: "ai" },
      { time: "01:05", label: `Stepback 3-Pointer${teams ? ` (${teams})` : ""}`, tag: "3-Pt", seconds: 65, source: "ai" },
      { time: "02:15", label: `${player ? `${player} ` : ""}Chase-down Block`, tag: "Block", seconds: 135, source: "ai" }
    ];
  }
  return [
    { time: "00:20", label: `${player ? `${player} — ` : ""}130mph Ace on T-line${tourney}`, tag: "Ace", seconds: 20, source: "ai" },
    { time: "01:15", label: `Cross-court Winner${teams ? ` (${teams})` : ""}`, tag: "Winner", seconds: 75, source: "ai" },
    { time: "02:50", label: `${player ? `${player} ` : ""}Match Point Rally`, tag: "Point", seconds: 170, source: "ai" }
  ];
}
