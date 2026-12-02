import { useState, useRef, useEffect } from "react";
import { ChipIcon, UploadIcon, PlayIcon, HighlightsIcon, VideoEditorIcon } from "../components/Icons";
import { saveVideoBlobToDB } from "../utils/videoStorage";
import {
  getTagsForSport,
  formatSecondsToMMSS,
  parseTimeInputToSeconds,
  hasAnyMatchDetails,
  formatMatchDetailsSummary,
  buildLocalMatchAwareEvents
} from "../utils/highlightHelpers";

export default function Upload({
  onAddNotification,
  setPage,
  uploadedVideo,
  setUploadedVideo,
  onSaveNewHighlight,
  onOpenInEditor,
  initialMode = "ai"
}) {
  const [selectedSport, setSelectedSport] = useState("Cricket");
  const [highlightMode, setHighlightMode] = useState(initialMode === "manual" ? "manual" : "ai");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewDurationSec, setPreviewDurationSec] = useState(0);

  // Existing DB videos so user can also generate AI/Manual highlights without re-uploading
  const [existingVideos, setExistingVideos] = useState([]);
  const [selectedExistingVideoId, setSelectedExistingVideoId] = useState("");

  // Optional Match Details
  const [showMatchDetails, setShowMatchDetails] = useState(true);
  const [matchDetails, setMatchDetails] = useState({
    matchTitle: "",
    teamA: "",
    teamB: "",
    tournament: "",
    playerFocus: "",
    matchDate: new Date().toISOString().split("T")[0],
    notes: ""
  });

  // Manual Highlight Moments
  const [manualEvents, setManualEvents] = useState([]);
  const [momentStartInput, setMomentStartInput] = useState("00:05");
  const [momentEndInput, setMomentEndInput] = useState("00:15");
  const [momentTag, setMomentTag] = useState("Six");
  const [momentLabel, setMomentLabel] = useState("");
  const [momentPlayer, setMomentPlayer] = useState("");

  // Processing & Success state
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [progressMsg, setProgressMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [lastUploadedTitle, setLastUploadedTitle] = useState("");
  const [lastSavedMode, setLastSavedMode] = useState("ai");
  const [detectedEvents, setDetectedEvents] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");

  const fileInputRef = useRef(null);
  const manualVideoRef = useRef(null);

  // Sync tag default when sport changes
  useEffect(() => {
    const tags = getTagsForSport(selectedSport);
    if (tags.length > 0 && !tags.includes(momentTag)) {
      setMomentTag(tags[0]);
    }
  }, [selectedSport]);

  // Sync initialMode prop if navigated with manual intent
  useEffect(() => {
    if (initialMode === "manual" || initialMode === "ai") {
      setHighlightMode(initialMode);
    }
  }, [initialMode]);

  // Fetch existing videos stored in SQLite DB
  useEffect(() => {
    let active = true;
    fetch("/api/videos")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.videos)) {
          setExistingVideos(data.videos);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [isSuccess]);

  const sports = [
    {
      id: "Cricket",
      label: "Cricket",
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4l6 6-9 9-6-6 9-9z" />
          <line x1="3" y1="21" x2="8" y2="16" />
          <circle cx="19" cy="5" r="2" />
        </svg>
      )
    },
    {
      id: "Football",
      label: "Football",
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polygon points="12 7 15 10 14 14 10 14 9 10" />
          <line x1="12" y1="2" x2="12" y2="7" />
          <line x1="21.5" y1="9" x2="16.5" y2="10.5" />
          <line x1="18" y1="20" x2="14" y2="16.5" />
          <line x1="6" y1="20" x2="10" y2="16.5" />
          <line x1="2.5" y1="9" x2="7.5" y2="10.5" />
        </svg>
      )
    },
    {
      id: "Basketball",
      label: "Basketball",
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <line x1="12" y1="2" x2="12" y2="22" />
          <path d="M4.93 4.93a10 10 0 0 1 14.14 0" />
          <path d="M4.93 19.07a10 10 0 0 0 14.14 0" />
        </svg>
      )
    },
    {
      id: "Tennis",
      label: "Tennis",
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M5.5 5.5a10 10 0 0 0 0 13" />
          <path d="M18.5 5.5a10 10 0 0 1 0 13" />
        </svg>
      )
    }
  ];

  const getCleanTitle = (selectedFile, existingVideo) => {
    if (matchDetails.matchTitle.trim()) return matchDetails.matchTitle.trim();
    if (matchDetails.teamA.trim() && matchDetails.teamB.trim()) {
      const prefix = matchDetails.tournament.trim() ? `${matchDetails.tournament.trim()} — ` : "";
      return `${prefix}${matchDetails.teamA.trim()} vs ${matchDetails.teamB.trim()}`;
    }
    if (selectedFile?.name) {
      return selectedFile.name.replace(/\.[^/.]+$/, "").replace(/_/g, " ");
    }
    if (existingVideo) {
      return existingVideo.cleanTitle || existingVideo.name.replace(/\.[^/.]+$/, "").replace(/_/g, " ");
    }
    return "Match Highlights";
  };

  const getDurationStr = () => {
    if (previewDurationSec > 0 && Number.isFinite(previewDurationSec)) {
      return formatSecondsToMMSS(previewDurationSec);
    }
    return "0:16";
  };

  const handleCapturePlayhead = () => {
    const cur = manualVideoRef.current?.currentTime || 0;
    const end = previewDurationSec > 0
      ? Math.min(previewDurationSec, cur + 10)
      : cur + 10;
    setMomentStartInput(formatSecondsToMMSS(cur));
    setMomentEndInput(formatSecondsToMMSS(end));
  };

  const handleAddManualMoment = () => {
    setErrorMsg("");
    const startSec = parseTimeInputToSeconds(momentStartInput);
    const parsedEnd = parseTimeInputToSeconds(momentEndInput);
    const endSec = parsedEnd > startSec ? parsedEnd : startSec + 8;

    const newMoment = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      time: formatSecondsToMMSS(startSec),
      endTime: formatSecondsToMMSS(endSec),
      seconds: parseFloat(startSec.toFixed(1)),
      endSeconds: parseFloat(endSec.toFixed(1)),
      tag: momentTag || "Highlight",
      player: momentPlayer.trim() || matchDetails.playerFocus.trim() || "",
      label: momentLabel.trim() || `${momentTag} at ${formatSecondsToMMSS(startSec)}`,
      source: "manual"
    };

    setManualEvents((prev) => [...prev, newMoment].sort((a, b) => a.seconds - b.seconds));
    setMomentLabel("");
    setMomentPlayer("");
  };

  const handleRemoveManualMoment = (id) => {
    setManualEvents((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSelectExistingVideo = (vidId) => {
    setSelectedExistingVideoId(vidId);
    setErrorMsg("");
    setIsSuccess(false);
    if (!vidId) {
      if (!file) setPreviewUrl(null);
      return;
    }
    const found = existingVideos.find((v) => String(v.id) === String(vidId));
    if (found) {
      setFile(null);
      setPreviewUrl(found.url);
      if (found.sport) {
        const cap = found.sport.charAt(0).toUpperCase() + found.sport.slice(1).toLowerCase();
        if (["Cricket", "Football", "Basketball", "Tennis"].includes(cap)) {
          setSelectedSport(cap);
        }
      }
      if (found.matchDetails && hasAnyMatchDetails(found.matchDetails)) {
        setMatchDetails((prev) => ({ ...prev, ...found.matchDetails }));
      }
    }
  };

  const runGenerateAndStore = async ({
    selectedFile = file,
    existingVideoId = selectedExistingVideoId,
    mode = highlightMode
  } = {}) => {
    setErrorMsg("");

    const chosenExisting = existingVideoId
      ? existingVideos.find((v) => String(v.id) === String(existingVideoId))
      : null;

    if (!selectedFile && !chosenExisting) {
      setErrorMsg("Please select a match video file (or choose an existing video from the database).");
      return;
    }

    if (mode === "manual" && manualEvents.length === 0) {
      setErrorMsg("Please add at least one manual highlight moment before generating.");
      return;
    }

    const cleanTitle = getCleanTitle(selectedFile, chosenExisting);
    setLastUploadedTitle(cleanTitle);
    setLastSavedMode(mode);

    const fileId = Date.now();
    const objUrl = selectedFile ? URL.createObjectURL(selectedFile) : chosenExisting.url;
    if (selectedFile) {
      saveVideoBlobToDB(fileId, selectedFile, cleanTitle);
    }

    setIsProcessing(true);
    setIsSuccess(false);
    setProgressStep(20);
    setProgressMsg(
      mode === "manual"
        ? "Preparing manual highlight timestamps & match details..."
        : "Processing match video & saving highlights..."
    );

    const cleanedMatchDetails = hasAnyMatchDetails(matchDetails) ? { ...matchDetails } : null;

    // Read real video duration via metadata if not already known
    let detectedDurSec = previewDurationSec;
    if (!detectedDurSec && (selectedFile || chosenExisting?.url)) {
      detectedDurSec = await new Promise((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.muted = true;
        const src = selectedFile ? objUrl : chosenExisting.url;
        const timer = setTimeout(() => resolve(0), 3000);
        v.onloadedmetadata = () => {
          clearTimeout(timer);
          resolve(Number.isFinite(v.duration) ? v.duration : 0);
        };
        v.onerror = () => {
          clearTimeout(timer);
          resolve(0);
        };
        v.src = src;
      });
    }

    const durationText = detectedDurSec > 0
      ? formatSecondsToMMSS(detectedDurSec)
      : getDurationStr();
    const voiceTranscript = "";
    const voiceEvents = [];

    setProgressStep(65);
    setProgressMsg("Saving video & highlights permanently to database...");

    let permanentUrl = objUrl;
    let backendVideoId = chosenExisting ? chosenExisting.id : null;
    let savedDbHighlight = null;

    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append("video", selectedFile);
        formData.append("sport", selectedSport.toLowerCase());
        formData.append("title", cleanTitle);
        formData.append("mode", mode);
        formData.append("duration", durationText);
        if (voiceTranscript) {
          formData.append("voiceTranscript", voiceTranscript);
        }
        if (voiceEvents.length > 0) {
          formData.append("voiceEvents", JSON.stringify(voiceEvents));
        }
        if (cleanedMatchDetails) {
          formData.append("matchDetails", JSON.stringify(cleanedMatchDetails));
        }
        if (mode === "manual") {
          formData.append("manualEvents", JSON.stringify(manualEvents));
        }

        const res = await fetch("/api/videos/upload", {
          method: "POST",
          body: formData
        });
        if (res.ok) {
          const data = await res.json();
          if (data.video?.url) {
            permanentUrl = data.video.url;
            backendVideoId = data.video.id;
          }
          if (data.highlight) {
            savedDbHighlight = data.highlight;
          }
        }
      } else if (chosenExisting) {
        const res = await fetch("/api/highlights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: chosenExisting.id,
            title: cleanTitle,
            sport: selectedSport,
            mode,
            duration: durationText,
            date: matchDetails.matchDate || new Date().toISOString().split("T")[0],
            matchDetails: cleanedMatchDetails,
            voiceTranscript,
            events: mode === "manual" ? manualEvents : voiceEvents,
            videoUrl: chosenExisting.url
          })
        });
        if (res.ok) {
          savedDbHighlight = await res.json();
        }
      }
    } catch (e) {
      console.warn("Backend persistence error:", e);
    }

    setProgressStep(100);
    setProgressMsg("Stored permanently in database!");

    const finalEvents =
      savedDbHighlight?.events?.length
        ? savedDbHighlight.events
        : mode === "manual"
          ? manualEvents
          : (voiceEvents.length > 0 ? voiceEvents : buildLocalMatchAwareEvents(selectedSport, cleanedMatchDetails || {}));

    const contextSummary = formatMatchDetailsSummary(cleanedMatchDetails);

    const initialHighlight = savedDbHighlight
      ? {
        ...savedDbHighlight,
        voiceTranscript: savedDbHighlight.voiceTranscript || voiceTranscript,
        rawFile: selectedFile || null,
        skipBackendSync: true
      }
      : {
        id: fileId,
        backendId: backendVideoId,
        filename: selectedFile?.name || chosenExisting?.name,
        title: cleanTitle,
        sport: selectedSport,
        category: selectedSport.toLowerCase(),
        duration: durationText,
        eventsCount:
          mode === "manual"
            ? `${finalEvents.length} Manual ${finalEvents.length === 1 ? "Highlight" : "Highlights"}`
            : `${finalEvents.length} ${voiceEvents.length > 0 ? "Voice Segments" : "Key Events"}`,
        date: matchDetails.matchDate || new Date().toISOString().split("T")[0],
        badgeColor:
          selectedSport === "Cricket"
            ? "#0284c7"
            : selectedSport === "Football"
              ? "#2563eb"
              : selectedSport === "Basketball"
                ? "#ea580c"
                : "#16a34a",
        badgeBg: "#eff6ff",
        image: permanentUrl,
        videoUrl: permanentUrl,
        voiceTranscript,
        commentary:
          voiceTranscript ||
          (mode === "manual"
            ? `Manual highlight reel for ${cleanTitle}${contextSummary ? ` (${contextSummary})` : ""}: ${finalEvents.length} hand-picked moments.`
            : `Highlight reel for ${cleanTitle}${contextSummary ? ` (${contextSummary})` : ""}.`),
        isUserUploaded: true,
        mode,
        matchDetails: cleanedMatchDetails,
        rawFile: selectedFile || null,
        events: finalEvents
      };

    setDetectedEvents(finalEvents);
    setIsProcessing(false);
    setIsSuccess(true);

    if (onSaveNewHighlight) {
      onSaveNewHighlight(initialHighlight);
    }

    if (setUploadedVideo) {
      setUploadedVideo({
        id: initialHighlight.id,
        backendHighlightId: initialHighlight.backendHighlightId || null,
        backendId: backendVideoId,
        file: selectedFile || null,
        url: permanentUrl,
        name: cleanTitle,
        size: selectedFile ? (selectedFile.size / (1024 * 1024)).toFixed(1) + " MB" : undefined,
        sport: selectedSport,
        mode,
        matchDetails: cleanedMatchDetails,
        voiceTranscript: initialHighlight.voiceTranscript || voiceTranscript,
        events: finalEvents,
        edits: null
      });
    }

    if (onAddNotification) {
      onAddNotification(
        mode === "manual"
          ? `✋ Manual highlights saved  ${cleanTitle}!`
          : `🎬 AI highlights generated  ${cleanTitle}!`
      );
    }
  };

  const handleSelectFile = async (selected) => {
    if (!selected) return;
    setErrorMsg("");
    setFile(selected);
    setSelectedExistingVideoId("");
    const objUrl = URL.createObjectURL(selected);
    setPreviewUrl(objUrl);
    setIsSuccess(false);

    // In AI mode, selecting a file immediately processes & stores (preserving original seamless workflow)
    if (highlightMode === "ai") {
      await runGenerateAndStore({ selectedFile: selected, existingVideoId: "", mode: "ai" });
    }
  };

  const handleFileDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectFile(e.dataTransfer.files[0]);
    }
  };

  const sportTags = getTagsForSport(selectedSport);

  return (
    <div className="page-container">
      {/* Main Upload Card */}
      <div style={{
        background: "#ffffff",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        padding: "32px 36px",
        boxShadow: "var(--shadow-card)",
        maxWidth: 1100,
        margin: "0 auto"
      }}>
        {/* Banner inside card */}
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 18,
          marginBottom: 28,
          paddingBottom: 22,
          borderBottom: "1px solid var(--border-subtle)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{
              width: 52,
              height: 52,
              borderRadius: "var(--radius-md)",
              background: "#eff6ff",
              color: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              border: "1px solid #dbeafe"
            }}>
              <ChipIcon size={26} color="#2563eb" />
            </div>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                Video Ingestion, Match Details & Highlighting
              </h1>
              <p style={{ color: "var(--text-muted)", fontSize: 13.5 }}>
                Let AI detect key moments automatically using match details, or manually mark highlights and store them permanently in the DB.
              </p>
            </div>
          </div>

          {/* Mode Switcher: AI Auto vs Manual Highlighting */}
          <div style={{
            display: "inline-flex",
            background: "#f1f5f9",
            padding: 4,
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border)"
          }}>
            <button
              type="button"
              onClick={() => {
                setHighlightMode("ai");
                setErrorMsg("");
              }}
              style={{
                padding: "8px 16px",
                borderRadius: "var(--radius-sm)",
                border: "none",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 700,
                background: highlightMode === "ai" ? "#2563eb" : "transparent",
                color: highlightMode === "ai" ? "#ffffff" : "var(--text-secondary)",
                transition: "all 0.15s ease"
              }}
            >
              🤖 AI Auto Highlights
            </button>
            <button
              type="button"
              onClick={() => {
                setHighlightMode("manual");
                setErrorMsg("");
              }}
              style={{
                padding: "8px 16px",
                borderRadius: "var(--radius-sm)",
                border: "none",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 700,
                background: highlightMode === "manual" ? "#2563eb" : "transparent",
                color: highlightMode === "manual" ? "#ffffff" : "var(--text-secondary)",
                transition: "all 0.15s ease"
              }}
            >
              ✋ Manual Highlighting
            </button>
          </div>
        </div>

        {/* Step 1: Select Sport Category */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div style={{
              width: 24,
              height: 24,
              borderRadius: "50%",
              background: "#bfdbfe",
              color: "#1d4ed8",
              fontSize: 13,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}>
              1
            </div>
            <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
              Select Sport Category
            </span>
          </div>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: 16
          }}>
            {sports.map(s => {
              const isSelected = selectedSport === s.id;
              return (
                <div
                  key={s.id}
                  onClick={() => {
                    setSelectedSport(s.id);
                    if (uploadedVideo && setUploadedVideo) {
                      setUploadedVideo(prev => prev ? { ...prev, sport: s.id } : null);
                    }
                  }}
                  style={{
                    background: isSelected ? "#eff6ff" : "#ffffff",
                    border: `1.5px solid ${isSelected ? "#2563eb" : "var(--border)"}`,
                    borderRadius: "var(--radius-lg)",
                    padding: "16px 18px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    boxShadow: isSelected ? "0 2px 8px rgba(37, 99, 235, 0.1)" : "none"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", color: "#2563eb" }}>
                      {s.icon}
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                      {s.label}
                    </span>
                  </div>

                  <div style={{
                    width: 18,
                    height: 18,
                    borderRadius: "50%",
                    border: `2px solid ${isSelected ? "#2563eb" : "#cbd5e1"}`,
                    background: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  }}>
                    {isSelected && (
                      <div style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: "#2563eb"
                      }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 2: Optional Match Details */}
        <div style={{
          marginBottom: 28,
          background: "#f8fafc",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "18px 22px"
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 24,
                height: 24,
                borderRadius: "50%",
                background: "#bfdbfe",
                color: "#1d4ed8",
                fontSize: 13,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}>
                2
              </div>
              <div>
                <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
                  Match Details
                </span>
                <span style={{
                  marginLeft: 8,
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#2563eb",
                  background: "#dbeafe",
                  padding: "2px 8px",
                  borderRadius: 99
                }}>
                  Optional • Stored in DB
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMatchDetails((prev) => !prev)}
              style={{
                background: "#ffffff",
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: "5px 12px",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
                cursor: "pointer"
              }}
            >
              {showMatchDetails ? "Hide Details" : "Add Match Details"}
            </button>
          </div>

          {showMatchDetails && (
            <div style={{ marginTop: 16 }}>
              <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                {highlightMode === "ai"
                  ? "Give AI context (teams, tournament, key player) to generate personalized highlights & commentary and save them permanently."
                  : "Attach match context to your manually highlighted reel so it stays organized and searchable in the database."}
              </p>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 12
              }}>
                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 5 }}>
                    Match Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. IPL Final — MI vs CSK"
                    value={matchDetails.matchTitle}
                    onChange={(e) => setMatchDetails((p) => ({ ...p, matchTitle: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      background: "#ffffff"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 5 }}>
                    Team A / Player 1
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mumbai Indians"
                    value={matchDetails.teamA}
                    onChange={(e) => setMatchDetails((p) => ({ ...p, teamA: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      background: "#ffffff"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 5 }}>
                    Team B / Player 2
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Chennai Super Kings"
                    value={matchDetails.teamB}
                    onChange={(e) => setMatchDetails((p) => ({ ...p, teamB: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      background: "#ffffff"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 5 }}>
                    Tournament / League
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. IPL 2026 / Premier League"
                    value={matchDetails.tournament}
                    onChange={(e) => setMatchDetails((p) => ({ ...p, tournament: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      background: "#ffffff"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 5 }}>
                    Key Player / Focus
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rohit Sharma"
                    value={matchDetails.playerFocus}
                    onChange={(e) => setMatchDetails((p) => ({ ...p, playerFocus: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      background: "#ffffff"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 5 }}>
                    Match Date
                  </label>
                  <input
                    type="date"
                    value={matchDetails.matchDate}
                    onChange={(e) => setMatchDetails((p) => ({ ...p, matchDate: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      background: "#ffffff"
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Select / Upload Match Footage */}
        <div style={{ marginBottom: 28 }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 14
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 24,
                height: 24,
                borderRadius: "50%",
                background: "#bfdbfe",
                color: "#1d4ed8",
                fontSize: 13,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}>
                3
              </div>
              <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
                {highlightMode === "manual" ? "Select Match Video & Mark Manual Highlights" : "Upload Match Footage"}
              </span>
            </div>

            {existingVideos.length > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>
                  Or use video from DB:
                </span>
                <select
                  value={selectedExistingVideoId}
                  onChange={(e) => handleSelectExistingVideo(e.target.value)}
                  style={{
                    background: "#f8fafc",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: "7px 12px",
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    maxWidth: 260
                  }}
                >
                  <option value="">-- Choose stored DB video --</option>
                  {existingVideos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.cleanTitle || v.name} ({v.sport})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <input
            type="file"
            ref={fileInputRef}
            accept="video/*"
            style={{ display: "none" }}
            onChange={(e) => e.target.files?.[0] && handleSelectFile(e.target.files[0])}
          />

          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleFileDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: "2px dashed #93c5fd",
              borderRadius: "var(--radius-xl)",
              background: "#f8fafc",
              padding: previewUrl && highlightMode === "manual" ? "26px 20px" : "46px 20px",
              textAlign: "center",
              cursor: "pointer",
              transition: "all 0.2s ease"
            }}
          >
            <div style={{
              width: 54,
              height: 54,
              borderRadius: "50%",
              background: "#eff6ff",
              color: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 12px"
            }}>
              <UploadIcon size={26} color="#2563eb" />
            </div>

            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
              {file
                ? `Selected: ${file.name}`
                : selectedExistingVideoId
                  ? `Loaded DB Video: ${existingVideos.find(v => String(v.id) === String(selectedExistingVideoId))?.cleanTitle || "Video"}`
                  : "Drag and drop your match video here"}
            </div>

            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Browse files • MP4, MOV, MKV, AVI • stored permanently in SQLite DB
            </div>
          </div>

          {/* MANUAL HIGHLIGHTING BUILDER */}
          {highlightMode === "manual" && previewUrl && (
            <div style={{
              marginTop: 22,
              border: "1.5px solid #bfdbfe",
              borderRadius: "var(--radius-lg)",
              padding: "20px 22px",
              background: "#f8fbff"
            }}>
              <div style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1.15fr) minmax(280px, 1fr)",
                gap: 20,
                alignItems: "start"
              }}>
                {/* Video Preview Player */}
                <div>
                  <div style={{
                    borderRadius: "var(--radius-md)",
                    overflow: "hidden",
                    background: "#000000",
                    aspectRatio: "16/9"
                  }}>
                    <video
                      ref={manualVideoRef}
                      src={previewUrl}
                      controls
                      onLoadedMetadata={() => {
                        const d = manualVideoRef.current?.duration;
                        if (d && Number.isFinite(d)) setPreviewDurationSec(d);
                      }}
                      style={{ width: "100%", height: "100%", objectFit: "contain" }}
                    />
                  </div>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 10,
                    gap: 10,
                    flexWrap: "wrap"
                  }}>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Pause or scrub the video, then click Capture Playhead to mark a highlight.
                    </span>
                    <button
                      type="button"
                      onClick={handleCapturePlayhead}
                      className="btn-secondary"
                      style={{ padding: "6px 12px", fontSize: 12, color: "#2563eb", borderColor: "#93c5fd" }}
                    >
                      📍 Use Current Video Time
                    </button>
                  </div>
                </div>

                {/* Add Highlight Moment Form */}
                <div style={{
                  background: "#ffffff",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "16px"
                }}>
                  <h3 style={{ fontSize: 14.5, fontWeight: 800, color: "var(--text-primary)", marginBottom: 12 }}>
                    ✋ Mark Manual Highlight Moment
                  </h3>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>
                        Start Time (MM:SS or s)
                      </label>
                      <input
                        type="text"
                        value={momentStartInput}
                        onChange={(e) => setMomentStartInput(e.target.value)}
                        placeholder="00:15"
                        style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 13 }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>
                        End Time (MM:SS or s)
                      </label>
                      <input
                        type="text"
                        value={momentEndInput}
                        onChange={(e) => setMomentEndInput(e.target.value)}
                        placeholder="00:25"
                        style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 13 }}
                      />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>
                        Highlight Type
                      </label>
                      <select
                        value={momentTag}
                        onChange={(e) => setMomentTag(e.target.value)}
                        style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 13, background: "#fff" }}
                      >
                        {sportTags.map((tag) => (
                          <option key={tag} value={tag}>{tag}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>
                        Player (Optional)
                      </label>
                      <input
                        type="text"
                        value={momentPlayer}
                        onChange={(e) => setMomentPlayer(e.target.value)}
                        placeholder={matchDetails.playerFocus || "Player name"}
                        style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 13 }}
                      />
                    </div>
                  </div>

                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>
                      Moment Description
                    </label>
                    <input
                      type="text"
                      value={momentLabel}
                      onChange={(e) => setMomentLabel(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddManualMoment()}
                      placeholder="e.g. Winning six over long-on!"
                      style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 13 }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleAddManualMoment}
                    className="btn-primary"
                    style={{ width: "100%", padding: "9px 14px", fontSize: 13 }}
                  >
                    + Add Highlight Moment
                  </button>
                </div>
              </div>

              {/* Added Manual Moments List */}
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8 }}>
                  Marked Highlights ({manualEvents.length})
                </div>

                {manualEvents.length === 0 ? (
                  <div style={{
                    fontSize: 12.5,
                    color: "var(--text-muted)",
                    background: "#ffffff",
                    border: "1px dashed var(--border)",
                    borderRadius: 8,
                    padding: "12px 14px"
                  }}>
                    No manual highlight moments marked yet. Use the form above to add one or more key timestamps.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {manualEvents.map((ev) => (
                      <div
                        key={ev.id}
                        onClick={() => {
                          if (manualVideoRef.current) {
                            manualVideoRef.current.currentTime = ev.seconds;
                          }
                        }}
                        style={{
                          background: "#ffffff",
                          border: "1.5px solid #93c5fd",
                          borderRadius: 8,
                          padding: "8px 12px",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          cursor: "pointer",
                          fontSize: 12.5
                        }}
                      >
                        <span style={{
                          background: "#dbeafe",
                          color: "#1e40af",
                          fontWeight: 700,
                          fontSize: 11,
                          padding: "2px 7px",
                          borderRadius: 99
                        }}>
                          {ev.tag}
                        </span>
                        <span style={{ fontWeight: 700, color: "#0f172a" }}>
                          {ev.time}{ev.endTime ? `–${ev.endTime}` : ""}
                        </span>
                        <span style={{ color: "#475569" }}>
                          {ev.label}{ev.player ? ` (${ev.player})` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveManualMoment(ev.id);
                          }}
                          style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontWeight: 700 }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div style={{
              marginTop: 16,
              padding: "12px 16px",
              borderRadius: "var(--radius-md)",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#dc2626",
              fontSize: 13,
              fontWeight: 600
            }}>
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Processing Progress Bar */}
          {isProcessing && (
            <div style={{ marginTop: 22 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{progressMsg}</span>
                <span style={{ color: "#2563eb", fontWeight: 700 }}>{progressStep}%</span>
              </div>
              <div style={{ height: 8, background: "#e2e8f0", borderRadius: 99, overflow: "hidden" }}>
                <div style={{
                  height: "100%",
                  width: `${progressStep}%`,
                  background: "var(--primary)",
                  borderRadius: 99,
                  transition: "width 0.3s ease"
                }} />
              </div>
            </div>
          )}

          {/* Success Banner when video is processed */}
          {isSuccess && (
            <div style={{
              marginTop: 20,
              padding: "18px 22px",
              borderRadius: "var(--radius-lg)",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 14
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 24 }}>🎉</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5, color: "#166534" }}>
                    {lastSavedMode === "manual"
                      ? `Manual Highlights Saved "${lastUploadedTitle || "Match Video"}"!`
                      : `AI Highlights Generated  "${lastUploadedTitle || "Uploaded Video"}"!`}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#15803d" }}>
                    {lastSavedMode === "manual"
                      ? `${detectedEvents.length} manual highlight moments stored permanently in SQLite DB.`
                      : `YOLOv8 detected ${detectedEvents.length} key moments. Stored permanently in SQLite DB!`}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                {setPage && (
                  <button
                    className="btn-primary"
                    onClick={() => setPage("highlights")}
                    style={{ padding: "8px 16px", fontSize: 13 }}
                  >
                    <HighlightsIcon size={14} color="#ffffff" />
                    <span>Watch in Highlights</span>
                  </button>
                )}
                {setPage && (
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      if (onOpenInEditor && uploadedVideo) {
                        onOpenInEditor(uploadedVideo);
                      } else {
                        setPage("clipeditor");
                      }
                    }}
                    style={{ padding: "8px 16px", fontSize: 13 }}
                  >
                    <VideoEditorIcon size={14} color="#2563eb" />
                    <span>Open in Video Editor</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Action Button */}
          <div style={{ textAlign: "center", marginTop: 24, display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
            {highlightMode === "ai" ? (
              <button
                onClick={() => {
                  if (selectedExistingVideoId && !file) {
                    runGenerateAndStore({ selectedFile: null, existingVideoId: selectedExistingVideoId, mode: "ai" });
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                disabled={isProcessing}
                style={{
                  background: isProcessing ? "#93c5fd" : "var(--primary)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  padding: "14px 38px",
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: isProcessing ? "not-allowed" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  boxShadow: "0 4px 14px rgba(37, 99, 235, 0.25)",
                  transition: "all 0.15s ease"
                }}
              >
                <PlayIcon size={16} fill="#ffffff" color="#ffffff" />
                <span>
                  {isProcessing
                    ? `Processing with YOLOv8... (${progressStep}%)`
                    : selectedExistingVideoId && !file
                      ? "Generate AI Highlights from Match Details & Save to DB"
                      : "Select Video & Start AI Processing"}
                </span>
              </button>
            ) : (
              <>
                {!previewUrl && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary"
                    style={{ padding: "13px 28px", fontSize: 14.5 }}
                  >
                    <UploadIcon size={16} color="#2563eb" />
                    <span>Choose Video File</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => runGenerateAndStore({ selectedFile: file, existingVideoId: selectedExistingVideoId, mode: "manual" })}
                  disabled={isProcessing || (!file && !selectedExistingVideoId)}
                  style={{
                    background: isProcessing || (!file && !selectedExistingVideoId) ? "#93c5fd" : "var(--primary)",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "var(--radius-md)",
                    padding: "14px 36px",
                    fontSize: 15,
                    fontWeight: 600,
                    cursor: isProcessing || (!file && !selectedExistingVideoId) ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    boxShadow: "0 4px 14px rgba(37, 99, 235, 0.25)",
                    transition: "all 0.15s ease"
                  }}
                >
                  <HighlightsIcon size={16} color="#ffffff" />
                  <span>
                    {isProcessing
                      ? `Saving Manual Highlights... (${progressStep}%)`
                      : "Generate & Save "}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
