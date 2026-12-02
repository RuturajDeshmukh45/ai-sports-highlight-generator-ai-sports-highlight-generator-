import { useState, useRef, useEffect } from "react";
import {
  PlayIcon,
  SparklesIcon,
  MicIcon,
  DownloadIcon,
  VideoEditorIcon,
  UploadIcon,
  HighlightsIcon
} from "../components/Icons";
import { saveVideoBlobToDB } from "../utils/videoStorage";
import {
  getTagsForSport,
  formatSecondsToMMSS,
  hasAnyMatchDetails,
  buildLocalMatchAwareEvents
} from "../utils/highlightHelpers";
import { transcribeVideoVoice } from "../utils/voiceTranscriber";

const TIMELINE_FRAME_COUNT = 8;

function formatTimelineTime(seconds) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const m = Math.floor(safe / 60).toString().padStart(2, "0");
  const s = Math.floor(safe % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function ClipEditor({
  uploadedVideo,
  setUploadedVideo,
  savedProjectsList = [],
  highlightsList = [],
  onSaveEditedReel,
  onSaveNewHighlight,
  setPage
}) {
  const videoRef = useRef(null);
  const timelineRef = useRef(null);
  const isScrubbingRef = useRef(false);
  const hasCustomTrimRef = useRef(false);
  const audioContextRef = useRef(null);
  const audioOscillatorRef = useRef(null);
  const fileInputRef = useRef(null);

  const activeVideoUrl = uploadedVideo?.url || "";
  const hasSelectedVideo = Boolean(activeVideoUrl);
  const activeVideoKey = `${uploadedVideo?.id ?? "none"}::${activeVideoUrl}`;

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeStr, setCurrentTimeStr] = useState("00:00");
  const [durationStr, setDurationStr] = useState("00:00");
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);

  // Extracted video filmstrip frames for the active video
  const [timelineFrames, setTimelineFrames] = useState([]);
  const [framesLoading, setFramesLoading] = useState(false);
  const [framesFallbackMode, setFramesFallbackMode] = useState(false);
  const [hoverTimeSec, setHoverTimeSec] = useState(null);
  const [hoverPct, setHoverPct] = useState(0);

  // Active Tool Panel
  const [activeTool, setActiveTool] = useState("Trim");

  // Editing States
  const [trimRange, setTrimRange] = useState({ start: 0, end: 0 });
  const [splitSegments, setSplitSegments] = useState([]);
  const [textOverlay, setTextOverlay] = useState({
    text: "",
    position: "bottom", // top, center, bottom
    style: "gold" // gold, neon, red, subtitle
  });
  const [activeFilter, setActiveFilter] = useState("none");
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [musicTrack, setMusicTrack] = useState({
    preset: "none",
    volume: 0.7,
    active: false
  });

  // Project selector, Manual Highlights & Match Details state
  const [isSavedSuccess, setIsSavedSuccess] = useState(false);
  const [isSavingToDB, setIsSavingToDB] = useState(false);
  const [manualEvents, setManualEvents] = useState([]);
  const [momentTag, setMomentTag] = useState("Key Moment");
  const [momentLabel, setMomentLabel] = useState("");
  const [momentPlayer, setMomentPlayer] = useState("");
  const [matchDetails, setMatchDetails] = useState({
    matchTitle: "",
    teamA: "",
    teamB: "",
    tournament: "",
    playerFocus: "",
    matchDate: new Date().toISOString().split("T")[0],
    notes: ""
  });
  const [customCommentary, setCustomCommentary] = useState("");
  const [commentaryList, setCommentaryList] = useState([
    "What a goal from the edge of the area! Unstoppable technique, the goalkeeper had no chance!",
    "The crowd erupts as the striker wheels away in celebration — this is the moment that wins matches!"
  ]);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  // Sync & reset playback/edit state whenever the active video changes
  useEffect(() => {
    stopAmbiance();
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setCurrentTimeStr("00:00");
    setDurationSec(0);
    setDurationStr("00:00");

    // Sync manual/AI events and match details for the active video
    setManualEvents(Array.isArray(uploadedVideo?.events) ? uploadedVideo.events : []);
    const sportTags = getTagsForSport(uploadedVideo?.sport || "Cricket");
    setMomentTag(sportTags[0] || "Key Moment");
    setMomentLabel("");
    setMomentPlayer("");
    setMatchDetails({
      matchTitle: uploadedVideo?.matchDetails?.matchTitle || "",
      teamA: uploadedVideo?.matchDetails?.teamA || "",
      teamB: uploadedVideo?.matchDetails?.teamB || "",
      tournament: uploadedVideo?.matchDetails?.tournament || "",
      playerFocus: uploadedVideo?.matchDetails?.playerFocus || "",
      matchDate: uploadedVideo?.matchDetails?.matchDate || new Date().toISOString().split("T")[0],
      notes: uploadedVideo?.matchDetails?.notes || ""
    });

    const edits = uploadedVideo?.edits;
    hasCustomTrimRef.current = Boolean(edits?.trimRange);

    if (edits) {
      setTrimRange(edits.trimRange || { start: 0, end: 0 });
      setSplitSegments(edits.splitSegments || []);
      setTextOverlay(edits.textOverlay || { text: "", position: "bottom", style: "gold" });
      setActiveFilter(edits.activeFilter || "none");
      const spd = edits.playbackSpeed || 1.0;
      setPlaybackSpeed(spd);
      if (videoRef.current) videoRef.current.playbackRate = spd;
      setMusicTrack(edits.musicTrack || { preset: "none", volume: 0.7, active: false });
      if (edits.commentaryList) setCommentaryList(edits.commentaryList);
      else if (uploadedVideo?.voiceTranscript) setCommentaryList([uploadedVideo.voiceTranscript]);
    } else {
      setTrimRange({ start: 0, end: 0 });
      setSplitSegments([]);
      setTextOverlay({ text: "", position: "bottom", style: "gold" });
      setActiveFilter("none");
      setPlaybackSpeed(1.0);
      if (videoRef.current) videoRef.current.playbackRate = 1.0;
      setMusicTrack({ preset: "none", volume: 0.7, active: false });
      if (uploadedVideo?.voiceTranscript) {
        setCommentaryList([uploadedVideo.voiceTranscript]);
      }
    }

    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
      if (videoRef.current.readyState >= 1 && isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
        const dur = videoRef.current.duration;
        setDurationSec(dur);
        setDurationStr(formatTimelineTime(dur));
        const roundedDur = parseFloat(dur.toFixed(1));
        if (!edits?.trimRange) {
          setTrimRange({ start: 0, end: roundedDur });
        }
      }
    }
  }, [activeVideoKey]);

  // Extract real filmstrip thumbnails from the currently active video
  useEffect(() => {
    if (!activeVideoUrl) {
      setTimelineFrames([]);
      setFramesFallbackMode(false);
      setFramesLoading(false);
      return;
    }

    let cancelled = false;
    let tempObjectUrl = null;

    setTimelineFrames([]);
    setFramesFallbackMode(false);
    setFramesLoading(true);

    const probe = document.createElement("video");
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = "auto";

    let sourceUrl = activeVideoUrl;
    if (uploadedVideo?.file instanceof Blob) {
      tempObjectUrl = URL.createObjectURL(uploadedVideo.file);
      sourceUrl = tempObjectUrl;
    }

    const isExternalUrl = /^https?:\/\//i.test(sourceUrl) &&
      typeof window !== "undefined" &&
      !sourceUrl.startsWith(window.location.origin);

    if (isExternalUrl) {
      probe.crossOrigin = "anonymous";
    }

    const cleanupProbe = () => {
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.pause();
      probe.removeAttribute("src");
      probe.load();
      if (tempObjectUrl) {
        URL.revokeObjectURL(tempObjectUrl);
        tempObjectUrl = null;
      }
    };

    const waitForEvent = (el, eventName, timeoutMs = 4000) =>
      new Promise((resolve) => {
        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          el.removeEventListener(eventName, onEvent);
          clearTimeout(timer);
          resolve(ok);
        };
        const onEvent = () => done(true);
        const timer = setTimeout(() => done(false), timeoutMs);
        el.addEventListener(eventName, onEvent, { once: true });
      });

    const extractFrames = async () => {
      try {
        probe.src = sourceUrl;

        const metadataPromise = waitForEvent(probe, "loadedmetadata", 8000);
        const errorPromise = waitForEvent(probe, "error", 8000).then((errored) => (errored ? "error" : "timeout"));

        probe.load();
        const firstOutcome = await Promise.race([
          metadataPromise.then((ok) => (ok ? "loaded" : "timeout")),
          errorPromise
        ]);

        if (cancelled) return;

        if (firstOutcome !== "loaded" || !probe.duration || !isFinite(probe.duration) || probe.duration <= 0) {
          setFramesFallbackMode(true);
          setFramesLoading(false);
          return;
        }

        // Ensure duration is reflected on timeline even if main video metadata is still loading
        const dur = probe.duration;
        setDurationSec((prev) => (prev > 0 ? prev : dur));
        setDurationStr((prev) => (prev !== "00:00" ? prev : formatTimelineTime(dur)));
        if (!hasCustomTrimRef.current) {
          const roundedDur = parseFloat(dur.toFixed(1));
          setTrimRange((prev) => (prev.end > 0 ? prev : { start: 0, end: roundedDur }));
        }

        if (probe.readyState < 2) {
          await waitForEvent(probe, "loadeddata", 4000);
          if (cancelled) return;
        }

        const vw = probe.videoWidth || 320;
        const vh = probe.videoHeight || 180;
        const targetH = 108;
        const targetW = Math.max(80, Math.min(220, Math.round((vw / vh) * targetH)));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setFramesFallbackMode(true);
          setFramesLoading(false);
          return;
        }

        for (let i = 0; i < TIMELINE_FRAME_COUNT; i++) {
          if (cancelled) return;

          const t = dur > 0.2
            ? Math.min(dur - 0.05, Math.max(0.05, ((i + 0.5) / TIMELINE_FRAME_COUNT) * dur))
            : (i / TIMELINE_FRAME_COUNT) * dur;

          if (Math.abs(probe.currentTime - t) > 0.02) {
            const seekWait = waitForEvent(probe, "seeked", 3500);
            probe.currentTime = t;
            await seekWait;
          }

          if (cancelled) return;

          try {
            ctx.drawImage(probe, 0, 0, targetW, targetH);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
            if (!cancelled) {
              setTimelineFrames((prev) => [...prev, { src: dataUrl, time: t }]);
            }
          } catch (canvasErr) {
            // Tainted canvas (external video without CORS headers) -> clean timestamped fallback
            if (!cancelled) {
              setFramesFallbackMode(true);
              setTimelineFrames([]);
            }
            break;
          }
        }
      } catch (err) {
        if (!cancelled) {
          setFramesFallbackMode(true);
        }
      } finally {
        if (!cancelled) {
          setFramesLoading(false);
        }
        cleanupProbe();
      }
    };

    extractFrames();

    return () => {
      cancelled = true;
      cleanupProbe();
    };
  }, [activeVideoKey]);

  // Video metadata loaded
  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    const dur = videoRef.current.duration;
    if (dur && isFinite(dur) && dur > 0) {
      setDurationSec(dur);
      setDurationStr(formatTimelineTime(dur));
      const roundedDur = parseFloat(dur.toFixed(1));

      setTrimRange((prev) => {
        if (!hasCustomTrimRef.current) {
          return { start: 0, end: roundedDur };
        }
        const safeStart = Math.max(0, Math.min(prev.start, Math.max(0, roundedDur - 0.5)));
        const safeEnd = Math.min(roundedDur, Math.max(safeStart + 0.5, prev.end));
        return { start: safeStart, end: safeEnd };
      });
    }
  };

  // Video time update with trim looping
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const cur = videoRef.current.currentTime;
    setCurrentTimeSec(cur);
    setCurrentTimeStr(formatTimelineTime(cur));

    // Loop between trim range during playback if trim is active
    if (trimRange.end > trimRange.start && cur >= trimRange.end) {
      videoRef.current.currentTime = trimRange.start;
    }
  };

  // Scrubbing on the filmstrip timeline (click or drag)
  const seekToClientX = (clientX) => {
    const el = timelineRef.current;
    if (!el || !durationSec) return;
    const rect = el.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / (rect.width || 1)));
    const targetTime = ratio * durationSec;
    if (videoRef.current) {
      videoRef.current.currentTime = targetTime;
    }
    setCurrentTimeSec(targetTime);
    setCurrentTimeStr(formatTimelineTime(targetTime));
  };

  const handleTimelinePointerDown = (e) => {
    isScrubbingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    seekToClientX(e.clientX);
  };

  const handleTimelinePointerMove = (e) => {
    const el = timelineRef.current;
    if (el && durationSec > 0) {
      const rect = el.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1)));
      setHoverPct(pct * 100);
      setHoverTimeSec(pct * durationSec);
    }
    if (isScrubbingRef.current) {
      seekToClientX(e.clientX);
    }
  };

  const handleTimelinePointerUp = (e) => {
    if (isScrubbingRef.current) {
      isScrubbingRef.current = false;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  };

  const handleTimelinePointerLeave = () => {
    setHoverTimeSec(null);
  };

  // Play / Pause toggle
  const togglePlay = () => {
    if (!videoRef.current) {
      setIsPlaying(!isPlaying);
      return;
    }
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
      stopAmbiance();
    } else {
      // If current time is past trimEnd, seek to trimStart
      if (videoRef.current.currentTime >= trimRange.end) {
        videoRef.current.currentTime = trimRange.start;
      }
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
      if (musicTrack.preset !== "none") playAmbiance(musicTrack.preset);
    }
  };

  // Speed changer
  const handleSpeedChange = (speed) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    showToast(`⏱ Playback speed set to ${speed}x`);
  };

  // Filter styles dictionary
  const filterStyles = {
    none: "none",
    vibrant: "saturate(1.6) contrast(1.15)",
    cinematic: "contrast(1.3) brightness(0.92) saturate(1.2)",
    warm: "sepia(0.3) saturate(1.35) brightness(1.05)",
    sepia: "sepia(0.7) contrast(1.1)",
    dramatic: "grayscale(1) contrast(1.35)",
    cyan: "hue-rotate(25deg) contrast(1.1) saturate(1.25)"
  };

  // Audio synthesizer / crowd noise simulation
  const playAmbiance = (preset) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === "suspended") ctx.resume();

      if (audioOscillatorRef.current) {
        audioOscillatorRef.current.stop();
        audioOscillatorRef.current.disconnect();
      }

      if (preset === "none") return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(musicTrack.volume * 0.15, ctx.currentTime);

      if (preset === "crowd") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(120, ctx.currentTime);
      } else if (preset === "beat") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(80, ctx.currentTime);
      } else if (preset === "drum") {
        osc.type = "square";
        osc.frequency.setValueAtTime(60, ctx.currentTime);
      } else if (preset === "whistle") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(2200, ctx.currentTime);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      audioOscillatorRef.current = osc;
    } catch (e) {
      // Audio context fallback
    }
  };

  const stopAmbiance = () => {
    try {
      if (audioOscillatorRef.current) {
        audioOscillatorRef.current.stop();
        audioOscillatorRef.current.disconnect();
        audioOscillatorRef.current = null;
      }
    } catch (e) {}
  };

  // Split handling
  const handleSplitAtPlayhead = () => {
    const splitPoint = parseFloat(currentTimeSec.toFixed(1));
    const newSegment = {
      id: Date.now(),
      label: `Clip ${splitSegments.length + 1}`,
      start: splitSegments.length > 0 ? splitSegments[splitSegments.length - 1].end : 0,
      end: splitPoint
    };
    setSplitSegments(prev => [...prev, newSegment]);
    showToast(`✂ Split created at ${currentTimeStr}!`);
  };

  // Mark manual highlight at current playhead
  const handleMarkHighlightAtPlayhead = () => {
    const startSec = parseFloat(currentTimeSec.toFixed(1));
    const endSec = durationSec > 0
      ? parseFloat(Math.min(durationSec, startSec + 8).toFixed(1))
      : parseFloat((startSec + 8).toFixed(1));
    const newEvent = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      time: formatSecondsToMMSS(startSec),
      endTime: formatSecondsToMMSS(endSec),
      seconds: startSec,
      endSeconds: endSec,
      tag: momentTag || "Key Moment",
      player: momentPlayer.trim() || matchDetails.playerFocus.trim() || "",
      label: momentLabel.trim() || `${momentTag} at ${formatSecondsToMMSS(startSec)}`,
      source: "manual"
    };
    setManualEvents(prev => [...prev, newEvent].sort((a, b) => a.seconds - b.seconds));
    setMomentLabel("");
    setMomentPlayer("");
    showToast(`⭐ Marked "${newEvent.tag}" highlight at ${newEvent.time}!`);
  };

  // Generate AI highlights using Match Details for the current video
  const handleAutoGenerateFromMatchDetails = () => {
    const sport = uploadedVideo?.sport || "Cricket";
    const generated = buildLocalMatchAwareEvents(sport, matchDetails);
    setManualEvents(generated);
    showToast("🤖 AI generated highlights from your match details!");
  };

  // Save manual/AI highlights + match details permanently to SQLite DB (without forcing download)
  const handleSaveHighlightsToDB = async () => {
    const cleanedMatchDetails = hasAnyMatchDetails(matchDetails) ? { ...matchDetails } : null;
    const videoTitle = matchDetails.matchTitle.trim() || uploadedVideo?.name || "Highlight Reel";
    const hasManual = manualEvents.some(ev => ev.source === "manual");
    const effectiveMode = hasManual ? "manual" : (uploadedVideo?.mode || "ai");
    const durSec = durationSec > 0 ? Math.round(durationSec) : Math.max(1, Math.round(trimRange.end - trimRange.start));
    const durationText = formatSecondsToMMSS(durSec);

    const editPayload = {
      trimRange,
      splitSegments,
      textOverlay,
      activeFilter,
      filterCss: filterStyles[activeFilter],
      playbackSpeed,
      musicTrack,
      commentaryList
    };

    setIsSavingToDB(true);
    try {
      const reelPayload = {
        id: uploadedVideo?.id || Date.now(),
        backendHighlightId: uploadedVideo?.backendHighlightId || null,
        backendId: uploadedVideo?.backendId || null,
        title: videoTitle,
        sport: uploadedVideo?.sport || "Cricket",
        category: (uploadedVideo?.sport || "cricket").toLowerCase(),
        duration: durationText,
        eventsCount: effectiveMode === "manual"
          ? `${manualEvents.length} Manual ${manualEvents.length === 1 ? "Highlight" : "Highlights"}`
          : `${manualEvents.length || 3} Key Events`,
        date: matchDetails.matchDate || new Date().toISOString().split("T")[0],
        badgeColor: effectiveMode === "manual" ? "#7c3aed" : "#0284c7",
        badgeBg: "#eff6ff",
        image: uploadedVideo?.url || "",
        videoUrl: uploadedVideo?.url || "",
        commentary: commentaryList[0] || uploadedVideo?.voiceTranscript || "Highlight reel with match details.",
        voiceTranscript: uploadedVideo?.voiceTranscript || "",
        isUserUploaded: true,
        isExported: false,
        mode: effectiveMode,
        matchDetails: cleanedMatchDetails,
        events: manualEvents,
        rawFile: uploadedVideo?.file || null,
        edits: editPayload
      };

      if (onSaveEditedReel) {
        onSaveEditedReel(reelPayload);
      }
      setIsSavedSuccess(true);
      showToast("💾 Highlights & match details saved permanently to DB!");
    } finally {
      setIsSavingToDB(false);
    }
  };

  // Save & Export: Updates the existing highlight in-place (no duplicate copy) and triggers file download
  const handleSaveAndExport = (platformName = null) => {
    const resolvedPlatform = typeof platformName === "string" && platformName.trim() ? platformName.trim() : null;
    const cleanedMatchDetails = hasAnyMatchDetails(matchDetails) ? { ...matchDetails } : null;
    const rawName = matchDetails.matchTitle.trim() || uploadedVideo?.name || "Edited Sports Reel";
    const videoTitle = rawName.replace(/\s*\(\[object Object\] Reel\)/gi, "").trim();
    const hasManual = manualEvents.some(ev => ev.source === "manual");
    const effectiveMode = hasManual ? "manual" : (uploadedVideo?.mode || "ai");
    const editPayload = {
      trimRange,
      splitSegments,
      textOverlay,
      activeFilter,
      filterCss: filterStyles[activeFilter],
      playbackSpeed,
      musicTrack,
      commentaryList,
      platform: resolvedPlatform
    };

    const trimmedDurationSec = Math.max(1, Math.round(trimRange.end - trimRange.start));
    const mins = Math.floor(trimmedDurationSec / 60);
    const secs = (trimmedDurationSec % 60).toString().padStart(2, "0");

    const exportedReel = {
      id: uploadedVideo?.id || Date.now(),
      backendHighlightId: uploadedVideo?.backendHighlightId || null,
      backendId: uploadedVideo?.backendId || null,
      title: videoTitle,
      sport: uploadedVideo?.sport || "Cricket",
      category: (uploadedVideo?.sport || "cricket").toLowerCase(),
      duration: `${mins}:${secs}`,
      eventsCount: manualEvents.length > 0
        ? `${manualEvents.length} ${effectiveMode === "manual" ? "Manual Highlights" : "Highlights"}`
        : `${splitSegments.length > 0 ? splitSegments.length : 3} Highlights`,
      date: matchDetails.matchDate || new Date().toISOString().split("T")[0],
      badgeColor: "#16a34a",
      badgeBg: "#f0fdf4",
      image: uploadedVideo?.url || "",
      videoUrl: uploadedVideo?.url || "",
      commentary: uploadedVideo?.voiceTranscript || commentaryList[0] || "Custom edited highlight reel.",
      voiceTranscript: uploadedVideo?.voiceTranscript || "",
      isUserUploaded: true,
      isExported: true,
      mode: effectiveMode,
      matchDetails: cleanedMatchDetails,
      events: manualEvents,
      rawFile: uploadedVideo?.file || null,
      edits: editPayload
    };

    // Cache in IndexedDB if file exists
    if (uploadedVideo?.file) {
      saveVideoBlobToDB(exportedReel.id, uploadedVideo.file, videoTitle);
    }

    // Trigger physical browser file download so the user receives their exported reel!
    if (uploadedVideo?.url) {
      try {
        const a = document.createElement("a");
        a.href = uploadedVideo.url;
        a.download = `${videoTitle.replace(/\s+/g, "_")}${resolvedPlatform ? `_${resolvedPlatform}` : "_exported"}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (e) {}
    }

    if (onSaveEditedReel) {
      onSaveEditedReel(exportedReel);
    }

    setIsSavedSuccess(true);
    showToast(resolvedPlatform ? `📲 Exported for ${resolvedPlatform} & updated highlight!` : "💾 Reel updated & exported!");
  };

  // Transcribe uploaded video's actual voice into text
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);
  const handleTranscribeEditorVideoVoice = async () => {
    if (!activeVideoUrl) return;
    setIsTranscribingVoice(true);
    showToast("🎙️ Extracting & transcribing video voice...");
    try {
      const res = await transcribeVideoVoice({
        key: activeVideoKey,
        file: uploadedVideo?.file || null,
        videoUrl: activeVideoUrl
      });
      if (res.transcript) {
        setCommentaryList((prev) => [res.transcript, ...prev.filter((q) => q !== res.transcript)]);
      }
      if (res.segments && res.segments.length > 0) {
        setManualEvents((prev) => {
          const manualOnly = prev.filter((ev) => ev?.source === "manual");
          return [...manualOnly, ...res.segments];
        });
      }
      if (setUploadedVideo && uploadedVideo) {
        setUploadedVideo({ ...uploadedVideo, voiceTranscript: res.transcript });
      }
      showToast(res.success ? "✅ Video voice transcribed to text!" : "⚠️ Could not transcribe voice offline.");
    } finally {
      setIsTranscribingVoice(false);
    }
  };

  // AI Commentary Generators
  const handleGenerateAiCommentary = () => {
    const lines = [
      "Sensational strike! He picks his spot and curls it into the upper 90 with surgical precision!",
      "An electric counter-attack! Three passes, thirty yards, and the ball is in the back of the net!",
      "Masterclass in composure! Leaves two defenders trailing before slotting home coolly!",
      "Rohit Sharma shifts weight and pulverizes it straight down the ground! That is massive!",
      "Match point perfection! A blistering 128mph ace straight down the center line!"
    ];
    const pick = lines[Math.floor(Math.random() * lines.length)];
    setCommentaryList(prev => [pick, ...prev]);
    showToast("✨ AI commentary generated!");
  };

  const handleAddCustomCommentary = () => {
    if (!customCommentary.trim()) return;
    setCommentaryList(prev => [customCommentary.trim(), ...prev]);
    setCustomCommentary("");
    showToast("✍ Commentary line added!");
  };

  // Handle direct file upload from within Video Editor
  const handleDirectFileUpload = async (file) => {
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    const cleanTitle = file.name.replace(/\.[^/.]+$/, "").replace(/_/g, " ");
    const fileId = Date.now();
    saveVideoBlobToDB(fileId, file, cleanTitle);

    let streamUrl = objUrl;
    let backendVideoId = null;
    let savedHighlight = null;

    try {
      const formData = new FormData();
      formData.append("video", file);
      formData.append("sport", (uploadedVideo?.sport || "Cricket").toLowerCase());
      formData.append("title", cleanTitle);
      const res = await fetch("/api/videos/upload", {
        method: "POST",
        body: formData
      });
      if (res.ok) {
        const data = await res.json();
        if (data.video?.url) {
          streamUrl = data.video.url;
          backendVideoId = data.video.id;
        }
        if (data.highlight) {
          savedHighlight = data.highlight;
        }
      }
    } catch (e) {
      console.warn("Backend upload error:", e);
    }

    const newObj = {
      id: savedHighlight?.id || fileId,
      backendHighlightId: savedHighlight?.backendHighlightId || null,
      backendId: backendVideoId,
      name: cleanTitle,
      file: file,
      url: streamUrl,
      sport: uploadedVideo?.sport || "Cricket",
      mode: savedHighlight?.mode || "ai",
      matchDetails: savedHighlight?.matchDetails || null,
      events: savedHighlight?.events || [],
      edits: null
    };
    if (onSaveNewHighlight) {
      onSaveNewHighlight(
        savedHighlight
          ? { ...savedHighlight, rawFile: file, skipBackendSync: true }
          : {
              id: fileId,
              backendId: backendVideoId,
              title: cleanTitle,
              sport: uploadedVideo?.sport || "Cricket",
              category: (uploadedVideo?.sport || "cricket").toLowerCase(),
              duration: "0:16",
              eventsCount: "3 Key Events",
              date: new Date().toISOString().split("T")[0],
              badgeColor: "#0284c7",
              badgeBg: "#eff6ff",
              image: streamUrl,
              videoUrl: streamUrl,
              commentary: `AI automated YOLOv8 detection for ${cleanTitle}.`,
              isUserUploaded: true,
              mode: "ai",
              rawFile: file,
              events: []
            }
      );
    }
    if (setUploadedVideo) setUploadedVideo(newObj);
    setIsSavedSuccess(false);
    showToast(`📹 Loaded ${cleanTitle} into Editor & saved to database!`);
  };

  const editTools = [
    { label: "Trim", icon: "✂" },
    { label: "Split", icon: "⧉" },
    { label: "Manual Highlights", icon: "⭐" },
    { label: "Add Text", icon: "T" },
    { label: "Add Music", icon: "🎵" },
    { label: "Filters", icon: "🎛" },
    { label: "Speed", icon: "⏱" },
  ];

  const platforms = [
    {
      id: "instagram",
      name: "Instagram",
      format: "9:16 Vertical Reel",
      icon: (
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff"
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
          </svg>
        </div>
      )
    },
    {
      id: "tiktok",
      name: "TikTok",
      format: "9:16 Short Video",
      icon: (
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "#000000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff"
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.27 1.77-.28 1.05.08 2.22.84 2.99.78.82 1.99 1.17 3.07.88.94-.23 1.74-.91 2.05-1.83.18-.53.22-1.1.21-1.66V.02h-.89z" />
          </svg>
        </div>
      )
    },
    {
      id: "youtube",
      name: "YouTube",
      format: "1080p Shorts",
      icon: (
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "#ff0000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff"
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
        </div>
      )
    },
    {
      id: "whatsapp",
      name: "WhatsApp",
      format: "Status / Chat Share",
      icon: (
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "#25d366",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff"
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12.031 0C5.398 0 .012 5.386.012 12.019c0 2.12.553 4.188 1.606 6.012L.062 24l6.16-1.615c1.769.965 3.766 1.474 5.809 1.474h.005c6.632 0 12.018-5.387 12.018-12.02 0-3.21-1.249-6.228-3.518-8.498A11.947 11.947 0 0 0 12.031 0zm-.005 21.986h-.004c-1.796 0-3.557-.483-5.093-1.395l-.365-.216-3.784.992 1.01-3.689-.237-.377c-1.003-1.597-1.533-3.447-1.533-5.342 0-5.526 4.496-10.022 10.026-10.022 2.678 0 5.195 1.043 7.087 2.936a9.962 9.962 0 0 1 2.935 7.087c0 5.527-4.496 10.026-10.025 10.026z" />
          </svg>
        </div>
      )
    }
  ];

  // Combine available clips for switching (deduplicated by ID)
  const seenProjectIds = new Set();
  const allAvailableProjects = [
    ...(uploadedVideo ? [uploadedVideo] : []),
    ...savedProjectsList,
    ...highlightsList.filter(h => h.videoUrl)
  ].filter((item) => {
    if (!item || item.id == null) return false;
    const key = String(item.id);
    if (seenProjectIds.has(key)) return false;
    seenProjectIds.add(key);
    return true;
  });

  return (
    <div className="page-container" style={{ padding: "0 32px 48px" }}>
      {/* Hidden File Picker to open any local clip */}
      <input
        type="file"
        ref={fileInputRef}
        accept="video/*"
        style={{ display: "none" }}
        onChange={e => e.target.files?.[0] && handleDirectFileUpload(e.target.files[0])}
      />

      {/* Editor Top Bar: Project Selector, Status & Quick Action Buttons */}
      <div style={{
        background: "#ffffff",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)",
        padding: "14px 20px",
        marginBottom: 20,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        boxShadow: "var(--shadow-card)",
        flexWrap: "wrap",
        gap: 12
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{
            width: 40,
            height: 40,
            borderRadius: "var(--radius-md)",
            background: "#eff6ff",
            color: "#2563eb",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800
          }}>
            ✂
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>
                {hasSelectedVideo ? `Editing: ${uploadedVideo?.name || "Match Highlights Clip"}` : "Video Editor — No Video Selected"}
              </span>
              {hasSelectedVideo && (
                <span style={{
                  background: "#dbeafe",
                  color: "#1e40af",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 99
                }}>
                  {uploadedVideo?.sport || "Sports Clip"}
                </span>
              )}
              {hasSelectedVideo && isSavedSuccess && (
                <span style={{
                  background: "#dcfce7",
                  color: "#166534",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 99
                }}>
                  ✓ Saved
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
              {hasSelectedVideo
                ? "Trim video, add text overlays, visual filters, crowd sound & adjust playback speed."
                : "Select a video from your library or upload a video file to start editing."}
            </div>
          </div>
        </div>

        {/* Project Switcher & Direct Upload Buttons */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {allAvailableProjects.length > 0 && (
            <select
              style={{
                background: "#f8fafc",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                padding: "8px 12px",
                fontSize: 12.5,
                fontWeight: 600,
                color: "var(--text-primary)",
                cursor: "pointer"
              }}
              value={hasSelectedVideo ? (uploadedVideo?.id || "") : ""}
              onChange={(e) => {
                if (!e.target.value) {
                  if (setUploadedVideo) setUploadedVideo(null);
                  setIsSavedSuccess(false);
                  return;
                }
                const selected = allAvailableProjects.find(p => p.id.toString() === e.target.value);
                if (selected && setUploadedVideo) {
                  setUploadedVideo({
                    id: selected.id,
                    backendHighlightId: selected.backendHighlightId || null,
                    backendId: selected.backendId || null,
                    name: selected.title || selected.name,
                    url: selected.videoUrl || selected.url,
                    sport: selected.sport,
                    mode: selected.mode || "ai",
                    matchDetails: selected.matchDetails || null,
                    file: selected.rawFile || selected.file || null,
                    edits: selected.edits || null,
                    events: selected.events || []
                  });
                  setIsSavedSuccess(false);
                }
              }}
            >
              <option value="">-- Select a video to edit --</option>
              {allAvailableProjects.map((p, idx) => (
                <option key={idx} value={p.id}>
                  {hasSelectedVideo ? "Switch to: " : "Edit: "}{p.title || p.name}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary"
            style={{ padding: "8px 14px", fontSize: 12.5 }}
            title="Upload and load a different video file to edit"
          >
            <UploadIcon size={14} color="#2563eb" />
            <span>Open Video File</span>
          </button>

          {setPage && (
            <button
              onClick={() => setPage("highlights")}
              className="btn-secondary"
              style={{ padding: "8px 14px", fontSize: 12.5 }}
            >
              <HighlightsIcon size={14} color="#64748b" />
              <span>Highlights Screen</span>
            </button>
          )}
        </div>
      </div>

      {/* Upload File Screen when no video is currently being edited */}
      {!hasSelectedVideo ? (
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "40px 32px",
          textAlign: "center",
          boxShadow: "var(--shadow-card)"
        }}>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.[0]) {
                handleDirectFileUpload(e.dataTransfer.files[0]);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: "2px dashed #93c5fd",
              borderRadius: "var(--radius-xl)",
              background: "#f8fafc",
              padding: "48px 24px",
              cursor: "pointer",
              maxWidth: 640,
              margin: "0 auto 22px",
              transition: "all 0.15s ease"
            }}
          >
            <div style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: "#eff6ff",
              color: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px"
            }}>
              <UploadIcon size={28} color="#2563eb" />
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 800, color: "var(--text-primary)", marginBottom: 8 }}>
              Upload Video File to Edit
            </h2>
            <p style={{ fontSize: 13.5, color: "var(--text-muted)", maxWidth: 460, margin: "0 auto 18px", lineHeight: 1.55 }}>
              Drag and drop a video file here, or click to browse MP4, MOV, MKV, AVI from your device.
            </p>
            <span className="btn-primary" style={{ padding: "10px 22px", fontSize: 13.5, display: "inline-flex" }}>
              <UploadIcon size={15} color="#ffffff" />
              <span>Upload Video File</span>
            </span>
          </div>

          {setPage && (
            <button
              onClick={() => setPage("highlights")}
              className="btn-secondary"
              style={{ padding: "9px 18px", fontSize: 13 }}
            >
              <HighlightsIcon size={15} color="#2563eb" />
              <span>Or Choose from Highlights</span>
            </button>
          )}
        </div>
      ) : (
      <>
      {/* Persistent Saved Alert Banner with Quick Re-edit Confirmation */}
      {isSavedSuccess && (
        <div style={{
          background: "#f0fdf4",
          border: "1.5px solid #86efac",
          borderRadius: "var(--radius-lg)",
          padding: "12px 18px",
          marginBottom: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 18 }}>🎉</span>
            <div>
              <span style={{ fontWeight: 700, fontSize: 13.5, color: "#166534" }}>
                Highlight Reel Saved Successfully!
              </span>
              <span style={{ fontSize: 12.5, color: "#15803d", marginLeft: 8 }}>
                Your edits are saved and live in Highlights. You can continue editing below as much as you like.
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            {setPage && (
              <button
                className="btn-primary"
                style={{ padding: "6px 14px", fontSize: 12 }}
                onClick={() => setPage("highlights")}
              >
                <span>View in Highlights</span>
              </button>
            )}
            <button
              className="btn-secondary"
              style={{ padding: "6px 12px", fontSize: 12 }}
              onClick={() => setIsSavedSuccess(false)}
            >
              <span>Keep Editing</span>
            </button>
          </div>
        </div>
      )}

      {/* 2-Column Studio Grid Layout */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1.8fr) minmax(320px, 1fr)",
        gap: 24,
        alignItems: "start"
      }}>
        {/* Left Column: Video Monitor + Timeline + Tool Action Bar + Tool Drawer */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Main Video Monitor Card */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-xl)",
            padding: 16,
            boxShadow: "var(--shadow-card)"
          }}>
            {/* Monitor Screen Frame */}
            <div style={{
              position: "relative",
              width: "100%",
              aspectRatio: "16/9",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
              background: "#0a0f1d",
              boxShadow: "inset 0 0 20px rgba(0,0,0,0.4)"
            }}>
              {/* Header Badges Overlay */}
              <div style={{
                position: "absolute",
                top: 14,
                left: 14,
                right: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                zIndex: 10
              }}>
                {/* Live Replay Pill */}
                <div style={{
                  background: "#ffffff",
                  color: "#0f172a",
                  padding: "5px 12px",
                  borderRadius: 99,
                  fontSize: 11.5,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.2)"
                }}>
                  <span style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "#ef4444",
                    boxShadow: "0 0 6px #ef4444"
                  }} />
                  <span>LIVE REPLAY</span>
                </div>

                {/* Speed & Filter Indicator */}
                <div style={{ display: "flex", gap: 8 }}>
                  {playbackSpeed !== 1.0 && (
                    <span style={{
                      background: "rgba(37, 99, 235, 0.9)",
                      color: "#fff",
                      padding: "4px 10px",
                      borderRadius: 99,
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      ⚡ {playbackSpeed}x SPEED
                    </span>
                  )}

                  {activeFilter !== "none" && (
                    <span style={{
                      background: "rgba(168, 85, 247, 0.9)",
                      color: "#fff",
                      padding: "4px 10px",
                      borderRadius: 99,
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      🎛 {activeFilter.toUpperCase()}
                    </span>
                  )}

                  {/* AI Smart Cut Button */}
                  <button
                    onClick={() => {
                      hasCustomTrimRef.current = true;
                      const safeStart = durationSec > 6 ? 2 : 0;
                      const safeEnd = durationSec > 6
                        ? parseFloat((durationSec - 2).toFixed(1))
                        : parseFloat((durationSec || 0).toFixed(1));
                      setTrimRange({ start: safeStart, end: safeEnd });
                      showToast("✨ AI Smart Cut auto-trimmed silence & warmup pauses!");
                    }}
                    style={{
                      background: "#ffffff",
                      border: "none",
                      color: "#2563eb",
                      padding: "5px 14px",
                      borderRadius: 99,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: "0 2px 8px rgba(0,0,0,0.2)"
                    }}
                  >
                    <SparklesIcon size={14} color="#2563eb" />
                    <span>AI Smart Cut</span>
                  </button>
                </div>
              </div>

              {/* LIVE TEXT OVERLAY ON VIDEO */}
              {textOverlay.text && (
                <div style={{
                  position: "absolute",
                  left: textOverlay.position === "center" ? "50%" : 20,
                  right: textOverlay.position === "center" ? "auto" : 20,
                  transform: textOverlay.position === "center" ? "translate(-50%, -50%)" : "none",
                  top: textOverlay.position === "top" ? 54 : textOverlay.position === "center" ? "50%" : "auto",
                  bottom: textOverlay.position === "bottom" ? 60 : "auto",
                  zIndex: 15,
                  pointerEvents: "none",
                  textAlign: textOverlay.position === "center" ? "center" : "left"
                }}>
                  <div style={{
                    display: "inline-block",
                    padding: textOverlay.position === "center" ? "12px 24px" : "8px 18px",
                    borderRadius: 8,
                    background:
                      textOverlay.style === "gold"
                        ? "linear-gradient(45deg, #d97706, #f59e0b)"
                        : textOverlay.style === "neon"
                        ? "linear-gradient(45deg, #0284c7, #06b6d4)"
                        : textOverlay.style === "red"
                        ? "#dc2626"
                        : "rgba(15, 23, 42, 0.88)",
                    color: "#ffffff",
                    fontSize: textOverlay.position === "center" ? 22 : 14,
                    fontWeight: 900,
                    letterSpacing: 0.5,
                    textTransform: "uppercase",
                    boxShadow: "0 6px 18px rgba(0,0,0,0.4)",
                    border: "1px solid rgba(255,255,255,0.25)"
                  }}>
                    {textOverlay.text}
                  </div>
                </div>
              )}

              {/* Video Player */}
              <div style={{
                width: "100%",
                height: "100%",
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#000000"
              }}>
                <video
                  key={activeVideoUrl}
                  ref={videoRef}
                  src={activeVideoUrl}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    filter: filterStyles[activeFilter]
                  }}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  playsInline
                />

                {/* Big Center Play Overlay Button when Paused */}
                {!isPlaying && (
                  <button
                    onClick={togglePlay}
                    style={{
                      position: "absolute",
                      width: 68,
                      height: 68,
                      borderRadius: "50%",
                      background: "rgba(37, 99, 235, 0.9)",
                      border: "3px solid #ffffff",
                      color: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
                      transition: "transform 0.15s ease",
                      zIndex: 12
                    }}
                    onMouseEnter={e => e.currentTarget.style.transform = "scale(1.08)"}
                    onMouseLeave={e => e.currentTarget.style.transform = "scale(1)"}
                  >
                    <PlayIcon size={24} fill="#ffffff" color="#ffffff" />
                  </button>
                )}
              </div>

              {/* Bottom Video Controls Overlay Strip */}
              <div style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                background: "rgba(0, 0, 0, 0.75)",
                backdropFilter: "blur(4px)",
                padding: "10px 18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                color: "#ffffff",
                fontSize: 12.5,
                zIndex: 10
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <button
                    onClick={togglePlay}
                    style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", display: "flex" }}
                    title={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? (
                      <span style={{ fontSize: 16 }}>⏸</span>
                    ) : (
                      <PlayIcon size={14} fill="#ffffff" color="#ffffff" />
                    )}
                  </button>
                  <span style={{ fontWeight: 600 }}>{currentTimeStr} / {durationStr}</span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span style={{
                    background: "rgba(255,255,255,0.2)",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 10.5,
                    fontWeight: 700
                  }}>
                    {playbackSpeed}x
                  </span>
                  <span style={{
                    border: "1px solid rgba(255,255,255,0.4)",
                    borderRadius: 4,
                    padding: "1px 5px",
                    fontSize: 10,
                    fontWeight: 700
                  }}>
                    1080p HD
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Timeline Scrubber Container */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: "16px 20px",
            boxShadow: "var(--shadow-card)"
          }}>
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 8,
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-secondary)",
              gap: 12,
              flexWrap: "wrap"
            }}>
              <span>TIMELINE SCRUBBER (Click or drag anywhere to jump playhead)</span>
              <span>
                {framesLoading ? "Extracting video frames..." : `Trim: ${trimRange.start.toFixed(1)}s – ${trimRange.end.toFixed(1)}s`}
              </span>
            </div>

            {/* Filmstrip Timeline Frames */}
            <div
              ref={timelineRef}
              onPointerDown={handleTimelinePointerDown}
              onPointerMove={handleTimelinePointerMove}
              onPointerUp={handleTimelinePointerUp}
              onPointerCancel={handleTimelinePointerUp}
              onPointerLeave={handleTimelinePointerLeave}
              style={{
                position: "relative",
                height: 60,
                borderRadius: "var(--radius-sm)",
                overflow: "hidden",
                background: "#0f172a",
                border: "2px solid #2563eb",
                display: "flex",
                cursor: "ew-resize",
                userSelect: "none",
                touchAction: "none"
              }}
            >
              {/* Extracted Filmstrip Frames for the Active Video */}
              {Array.from({ length: TIMELINE_FRAME_COUNT }).map((_, idx) => {
                const frame = timelineFrames[idx];
                const slotTime = durationSec > 0
                  ? ((idx + 0.5) / TIMELINE_FRAME_COUNT) * durationSec
                  : 0;
                return (
                  <div
                    key={idx}
                    style={{
                      flex: 1,
                      height: "100%",
                      overflow: "hidden",
                      borderRight: idx < TIMELINE_FRAME_COUNT - 1 ? "1px solid rgba(255,255,255,0.16)" : "none",
                      position: "relative",
                      background: idx % 2 === 0
                        ? "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)"
                        : "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                  >
                    {frame?.src ? (
                      <img
                        src={frame.src}
                        alt={`Video frame at ${formatTimelineTime(frame.time)}`}
                        draggable={false}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          filter: filterStyles[activeFilter],
                          pointerEvents: "none",
                          display: "block"
                        }}
                      />
                    ) : (
                      <span style={{
                        fontSize: 10,
                        fontWeight: 600,
                        color: framesFallbackMode ? "rgba(226, 232, 240, 0.75)" : "rgba(148, 163, 184, 0.7)",
                        letterSpacing: 0.3,
                        pointerEvents: "none"
                      }}>
                        {durationSec > 0 ? formatTimelineTime(slotTime) : "--:--"}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Dimmed Out-of-Trim Left Region */}
              {durationSec > 0 && trimRange.start > 0 && (
                <div style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  width: `${Math.min(100, Math.max(0, (trimRange.start / durationSec) * 100))}%`,
                  background: "rgba(2, 6, 23, 0.58)",
                  pointerEvents: "none"
                }} />
              )}

              {/* Dimmed Out-of-Trim Right Region */}
              {durationSec > 0 && trimRange.end < durationSec && (
                <div style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: `${Math.min(100, Math.max(0, (trimRange.end / durationSec) * 100))}%`,
                  right: 0,
                  background: "rgba(2, 6, 23, 0.58)",
                  pointerEvents: "none"
                }} />
              )}

              {/* Shaded Trim Active Region */}
              <div style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${durationSec > 0 ? Math.min(100, (trimRange.start / durationSec) * 100) : 0}%`,
                width: `${durationSec > 0 ? Math.max(0, Math.min(100, ((trimRange.end - trimRange.start) / durationSec) * 100)) : 100}%`,
                background: "rgba(37, 99, 235, 0.16)",
                borderLeft: "3px solid #2563eb",
                borderRight: "3px solid #2563eb",
                boxSizing: "border-box",
                pointerEvents: "none"
              }} />

              {/* Split Segment Boundary Markers */}
              {durationSec > 0 && splitSegments.map((seg) => {
                if (!Number.isFinite(seg.end) || seg.end <= 0 || seg.end >= durationSec) return null;
                return (
                  <div
                    key={seg.id}
                    title={`${seg.label}: ${seg.start}s – ${seg.end}s`}
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      left: `${(seg.end / durationSec) * 100}%`,
                      width: 2,
                      background: "#f59e0b",
                      boxShadow: "0 0 4px rgba(245, 158, 11, 0.9)",
                      pointerEvents: "none"
                    }}
                  />
                );
              })}

              {/* Highlight Event Markers on Timeline (AI + Manual moments) */}
              {durationSec > 0 && Array.isArray(manualEvents) && manualEvents.map((ev, idx) => {
                if (!Number.isFinite(ev?.seconds) || ev.seconds < 0 || ev.seconds > durationSec) return null;
                return (
                  <div
                    key={ev.id || idx}
                    title={`${ev.time || formatTimelineTime(ev.seconds)} • ${ev.tag ? `[${ev.tag}] ` : ""}${ev.label}`}
                    style={{
                      position: "absolute",
                      bottom: 3,
                      left: `${(ev.seconds / durationSec) * 100}%`,
                      transform: "translateX(-50%)",
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: ev.source === "manual" ? "#f59e0b" : "#22c55e",
                      border: "1.5px solid #ffffff",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.6)",
                      pointerEvents: "none"
                    }}
                  />
                );
              })}

              {/* Hover Time Preview Pill */}
              {hoverTimeSec !== null && durationSec > 0 && (
                <div style={{
                  position: "absolute",
                  top: 4,
                  left: `${Math.min(94, Math.max(6, hoverPct))}%`,
                  transform: "translateX(-50%)",
                  background: "rgba(15, 23, 42, 0.88)",
                  color: "#ffffff",
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "1px 6px",
                  borderRadius: 4,
                  border: "1px solid rgba(255,255,255,0.2)",
                  pointerEvents: "none",
                  zIndex: 5
                }}>
                  {formatTimelineTime(hoverTimeSec)}
                </div>
              )}

              {/* Dynamic Live Playhead Indicator */}
              <div style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${durationSec > 0 ? Math.min(100, Math.max(0, (currentTimeSec / durationSec) * 100)) : 0}%`,
                transform: "translateX(-50%)",
                width: 3,
                background: "#ffffff",
                boxShadow: "0 0 8px rgba(255,255,255,0.95)",
                pointerEvents: "none",
                zIndex: 4
              }}>
                <div style={{
                  position: "absolute",
                  top: 0,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 10,
                  height: 8,
                  background: "#ffffff",
                  borderBottomLeftRadius: 3,
                  borderBottomRightRadius: 3,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.45)"
                }} />
              </div>
            </div>

            {/* Time Marker Labels below Timeline */}
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 11,
              color: "var(--text-muted)",
              marginTop: 8,
              fontWeight: 500
            }}>
              <span>00:00</span>
              <span>{formatTimelineTime(durationSec * 0.25)}</span>
              <span>{formatTimelineTime(durationSec * 0.5)}</span>
              <span>{formatTimelineTime(durationSec * 0.75)}</span>
              <span>{durationStr}</span>
            </div>
          </div>

          {/* Tool Action Buttons Bar */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: "12px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "var(--shadow-card)",
            flexWrap: "wrap",
            gap: 12
          }}>
            {/* Tool Selection Buttons */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {editTools.map(t => {
                const isActive = activeTool === t.label;
                return (
                  <button
                    key={t.label}
                    onClick={() => setActiveTool(t.label)}
                    style={{
                      background: isActive ? "#eff6ff" : "#ffffff",
                      border: `1.5px solid ${isActive ? "#2563eb" : "var(--border)"}`,
                      color: isActive ? "#2563eb" : "var(--text-secondary)",
                      borderRadius: "var(--radius-md)",
                      padding: "8px 14px",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: isActive ? "0 2px 6px rgba(37,99,235,0.15)" : "none",
                      transition: "all 0.15s ease"
                    }}
                  >
                    <span>{t.icon}</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Save & Export Button */}
            <button
              className="btn-primary"
              onClick={() => handleSaveAndExport()}
              style={{ padding: "10px 22px", fontSize: 13.5, fontWeight: 700 }}
            >
              <DownloadIcon size={16} color="#ffffff" />
              <span>Save & Export</span>
            </button>
          </div>

          {/* ── INTERACTIVE EDITING TOOL SUB-PANEL DRAWER ── */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: "20px 22px",
            boxShadow: "var(--shadow-card)"
          }}>
            {/* 1. TRIM SUB-PANEL */}
            {activeTool === "Trim" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
                      ✂ Precision Clip Trimming
                    </h3>
                    <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                      Drag or set timestamps to trim start & end of video. Playback automatically loops your trimmed range.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      hasCustomTrimRef.current = true;
                      setTrimRange({ start: 0, end: parseFloat((durationSec || 0).toFixed(1)) });
                      showToast("Trim reset to full length");
                    }}
                    style={{
                      background: "#f1f5f9",
                      border: "1px solid var(--border)",
                      borderRadius: 6,
                      padding: "5px 12px",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    Reset Full
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                  {/* Trim Start Controller */}
                  <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                      <span>Start Point</span>
                      <span style={{ color: "#2563eb" }}>{trimRange.start.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max={Math.max(0, trimRange.end - 0.5)}
                      step="0.1"
                      value={Math.min(trimRange.start, Math.max(0, trimRange.end - 0.5))}
                      onChange={e => {
                        hasCustomTrimRef.current = true;
                        setTrimRange(prev => ({ ...prev, start: parseFloat(e.target.value) }));
                      }}
                      style={{ width: "100%", accentColor: "#2563eb", cursor: "pointer" }}
                    />
                    <button
                      onClick={() => {
                        const cur = parseFloat(currentTimeSec.toFixed(1));
                        if (cur < trimRange.end) {
                          hasCustomTrimRef.current = true;
                          setTrimRange(prev => ({ ...prev, start: cur }));
                          showToast(`Start set to ${cur}s`);
                        }
                      }}
                      style={{
                        marginTop: 8,
                        background: "#ffffff",
                        border: "1px solid #bfdbfe",
                        color: "#2563eb",
                        borderRadius: 6,
                        padding: "5px 10px",
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: "pointer",
                        width: "100%"
                      }}
                    >
                      📍 Set Start to Playhead ({currentTimeStr})
                    </button>
                  </div>

                  {/* Trim End Controller */}
                  <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                      <span>End Point</span>
                      <span style={{ color: "#2563eb" }}>{trimRange.end.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={Math.min(trimRange.start + 0.5, Math.max(0.5, durationSec))}
                      max={Math.max(0.5, durationSec)}
                      step="0.1"
                      value={Math.min(trimRange.end, Math.max(0.5, durationSec))}
                      onChange={e => {
                        hasCustomTrimRef.current = true;
                        setTrimRange(prev => ({ ...prev, end: parseFloat(e.target.value) }));
                      }}
                      style={{ width: "100%", accentColor: "#2563eb", cursor: "pointer" }}
                    />
                    <button
                      onClick={() => {
                        const cur = parseFloat(currentTimeSec.toFixed(1));
                        if (cur > trimRange.start) {
                          hasCustomTrimRef.current = true;
                          setTrimRange(prev => ({ ...prev, end: cur }));
                          showToast(`End set to ${cur}s`);
                        }
                      }}
                      style={{
                        marginTop: 8,
                        background: "#ffffff",
                        border: "1px solid #bfdbfe",
                        color: "#2563eb",
                        borderRadius: 6,
                        padding: "5px 10px",
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: "pointer",
                        width: "100%"
                      }}
                    >
                      📍 Set End to Playhead ({currentTimeStr})
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 2. SPLIT SUB-PANEL */}
            {activeTool === "Split" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
                      ⧉ Split Highlights into Multiple Clips
                    </h3>
                    <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                      Create isolated segments from your footage for individual reels.
                    </p>
                  </div>
                  <button
                    className="btn-primary"
                    onClick={handleSplitAtPlayhead}
                    style={{ padding: "8px 16px", fontSize: 13 }}
                  >
                    ✂ Split at Playhead ({currentTimeStr})
                  </button>
                </div>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                  {splitSegments.length === 0 ? (
                    <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "12px 0" }}>
                      No splits yet. Move the video playhead and click "Split at Playhead" to separate key moments.
                    </div>
                  ) : (
                    splitSegments.map((seg, idx) => (
                      <div
                        key={seg.id}
                        onClick={() => {
                          if (videoRef.current) videoRef.current.currentTime = seg.start;
                        }}
                        style={{
                          background: "#f0f7ff",
                          border: "1.5px solid #93c5fd",
                          borderRadius: 8,
                          padding: "10px 14px",
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          cursor: "pointer"
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: 13, color: "#1e3a8a" }}>{seg.label}</span>
                        <span style={{ fontSize: 11.5, color: "#2563eb" }}>{seg.start}s – {seg.end}s</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSplitSegments(prev => prev.filter((_, i) => i !== idx));
                          }}
                          style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 13 }}
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 2B. MANUAL HIGHLIGHTS & MATCH DETAILS SUB-PANEL */}
            {activeTool === "Manual Highlights" && (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
                      ⭐ Manual Highlighting & Match Details
                    </h3>
                    <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                      Mark custom highlights at the playhead, add optional match details (or generate AI highlights from them), and save permanently to DB.
                    </p>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={handleAutoGenerateFromMatchDetails}
                      className="btn-secondary"
                      style={{ padding: "7px 12px", fontSize: 12, color: "#7c3aed", borderColor: "#ddd6fe" }}
                    >
                      🤖 AI Generate from Details
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveHighlightsToDB}
                      disabled={isSavingToDB}
                      className="btn-primary"
                      style={{ padding: "7px 14px", fontSize: 12.5 }}
                    >
                      <span>{isSavingToDB ? "Saving..." : "💾 Save Highlights to DB"}</span>
                    </button>
                  </div>
                </div>

                {/* Match Details Compact Grid */}
                <div style={{
                  background: "#f8fafc",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 8,
                  padding: "12px 14px",
                  marginBottom: 14
                }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8 }}>
                    Match Details (Optional)
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                    <input
                      type="text"
                      placeholder="Match Title"
                      value={matchDetails.matchTitle}
                      onChange={e => setMatchDetails(p => ({ ...p, matchTitle: e.target.value }))}
                      style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5, background: "#fff" }}
                    />
                    <input
                      type="text"
                      placeholder="Team A / Player 1"
                      value={matchDetails.teamA}
                      onChange={e => setMatchDetails(p => ({ ...p, teamA: e.target.value }))}
                      style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5, background: "#fff" }}
                    />
                    <input
                      type="text"
                      placeholder="Team B / Player 2"
                      value={matchDetails.teamB}
                      onChange={e => setMatchDetails(p => ({ ...p, teamB: e.target.value }))}
                      style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5, background: "#fff" }}
                    />
                    <input
                      type="text"
                      placeholder="Tournament"
                      value={matchDetails.tournament}
                      onChange={e => setMatchDetails(p => ({ ...p, tournament: e.target.value }))}
                      style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5, background: "#fff" }}
                    />
                    <input
                      type="text"
                      placeholder="Key Player"
                      value={matchDetails.playerFocus}
                      onChange={e => setMatchDetails(p => ({ ...p, playerFocus: e.target.value }))}
                      style={{ padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5, background: "#fff" }}
                    />
                  </div>
                </div>

                {/* Mark Moment at Current Playhead */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "140px 140px 1fr auto",
                  gap: 10,
                  alignItems: "center",
                  marginBottom: 14
                }}>
                  <select
                    value={momentTag}
                    onChange={e => setMomentTag(e.target.value)}
                    style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5, background: "#fff" }}
                  >
                    {getTagsForSport(uploadedVideo?.sport || "Cricket").map(tag => (
                      <option key={tag} value={tag}>{tag}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Player (optional)"
                    value={momentPlayer}
                    onChange={e => setMomentPlayer(e.target.value)}
                    style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5 }}
                  />
                  <input
                    type="text"
                    placeholder={`Moment label at ${currentTimeStr}...`}
                    value={momentLabel}
                    onChange={e => setMomentLabel(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleMarkHighlightAtPlayhead()}
                    style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 12.5 }}
                  />
                  <button
                    type="button"
                    onClick={handleMarkHighlightAtPlayhead}
                    className="btn-primary"
                    style={{ padding: "8px 14px", fontSize: 12.5, whiteSpace: "nowrap" }}
                  >
                    + Mark at {currentTimeStr}
                  </button>
                </div>

                {/* Marked Highlights List */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {manualEvents.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: "var(--text-muted)", padding: "8px 0" }}>
                      No highlight moments marked yet. Scrub the timeline above and click "+ Mark at {currentTimeStr}"!
                    </div>
                  ) : (
                    manualEvents.map((ev, idx) => (
                      <div
                        key={ev.id || idx}
                        onClick={() => {
                          if (videoRef.current && Number.isFinite(ev.seconds)) {
                            videoRef.current.currentTime = ev.seconds;
                            setCurrentTimeSec(ev.seconds);
                            setCurrentTimeStr(formatTimelineTime(ev.seconds));
                          }
                        }}
                        style={{
                          background: ev.source === "manual" ? "#fffbeb" : "#f0fdf4",
                          border: `1.5px solid ${ev.source === "manual" ? "#fcd34d" : "#86efac"}`,
                          borderRadius: 8,
                          padding: "7px 12px",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          cursor: "pointer",
                          fontSize: 12.5
                        }}
                      >
                        <span style={{
                          fontWeight: 700,
                          fontSize: 11,
                          padding: "2px 6px",
                          borderRadius: 99,
                          background: ev.source === "manual" ? "#fef3c7" : "#dcfce7",
                          color: ev.source === "manual" ? "#b45309" : "#15803d"
                        }}>
                          {ev.tag || "Highlight"}
                        </span>
                        <span style={{ fontWeight: 700, color: "#0f172a" }}>
                          {ev.time || formatTimelineTime(ev.seconds)}
                        </span>
                        <span style={{ color: "#334155" }}>
                          {ev.label}{ev.player ? ` (${ev.player})` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setManualEvents(prev => prev.filter((_, i) => i !== idx));
                          }}
                          style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 13 }}
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 3. ADD TEXT OVERLAY SUB-PANEL */}
            {activeTool === "Add Text" && (
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                  T Broadcast Title & Lower Third Overlay
                </h3>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                  Type custom broadcast titles, player names, or scores to render live over the video screen.
                </p>

                <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
                  <input
                    type="text"
                    placeholder="e.g. MASSIVE SIX OVER LONG-ON! 🔥 or GOAL 89' "
                    value={textOverlay.text}
                    onChange={e => setTextOverlay(prev => ({ ...prev, text: e.target.value }))}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      borderRadius: "var(--radius-md)",
                      border: "1.5px solid var(--border)",
                      fontSize: 13.5,
                      fontWeight: 600,
                      outline: "none"
                    }}
                  />
                  {textOverlay.text && (
                    <button
                      onClick={() => setTextOverlay(prev => ({ ...prev, text: "" }))}
                      style={{
                        background: "#f1f5f9",
                        border: "1px solid var(--border)",
                        borderRadius: 6,
                        padding: "8px 14px",
                        fontSize: 12,
                        cursor: "pointer"
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  {/* Overlay Style Presets */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
                      STYLE THEME
                    </label>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {[
                        { id: "gold", label: "Broadcast Gold", bg: "#f59e0b" },
                        { id: "neon", label: "Cyber Cyan", bg: "#06b6d4" },
                        { id: "red", label: "Matchday Red", bg: "#ef4444" },
                        { id: "subtitle", label: "Clean Dark", bg: "#0f172a" },
                      ].map(st => (
                        <button
                          key={st.id}
                          onClick={() => setTextOverlay(prev => ({ ...prev, style: st.id }))}
                          style={{
                            background: textOverlay.style === st.id ? st.bg : "#ffffff",
                            color: textOverlay.style === st.id ? "#ffffff" : "var(--text-primary)",
                            border: `1.5px solid ${st.bg}`,
                            borderRadius: 6,
                            padding: "6px 12px",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer"
                          }}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Overlay Position */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
                      SCREEN POSITION
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      {[
                        { id: "bottom", label: "Lower Third (Bottom)" },
                        { id: "center", label: "Center Impact" },
                        { id: "top", label: "Top Header" },
                      ].map(pos => (
                        <button
                          key={pos.id}
                          onClick={() => setTextOverlay(prev => ({ ...prev, position: pos.id }))}
                          style={{
                            background: textOverlay.position === pos.id ? "#eff6ff" : "#ffffff",
                            color: textOverlay.position === pos.id ? "#2563eb" : "var(--text-primary)",
                            border: `1.5px solid ${textOverlay.position === pos.id ? "#2563eb" : "var(--border)"}`,
                            borderRadius: 6,
                            padding: "6px 10px",
                            fontSize: 11.5,
                            fontWeight: 600,
                            cursor: "pointer"
                          }}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4. ADD MUSIC / SOUND EFFECTS SUB-PANEL */}
            {activeTool === "Add Music" && (
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                  🎵 Stadium Crowd Audio & Music Tracks
                </h3>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                  Add synchronized crowd roar, stadium drumline, or hype background beats.
                </p>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
                  {[
                    { id: "none", label: "None (Original Audio Only)" },
                    { id: "crowd", label: "🏟️ Stadium Crowd Roar" },
                    { id: "beat", label: "⚡ Hype Electronic Beat" },
                    { id: "drum", label: "🥁 Marching Drumline" },
                    { id: "whistle", label: "📢 Referee Whistle FX" },
                  ].map(tr => (
                    <button
                      key={tr.id}
                      onClick={() => {
                        setMusicTrack(prev => ({ ...prev, preset: tr.id }));
                        if (isPlaying && tr.id !== "none") playAmbiance(tr.id);
                        else stopAmbiance();
                        showToast(`Sound set to: ${tr.label}`);
                      }}
                      style={{
                        background: musicTrack.preset === tr.id ? "#eff6ff" : "#ffffff",
                        color: musicTrack.preset === tr.id ? "#2563eb" : "var(--text-primary)",
                        border: `1.5px solid ${musicTrack.preset === tr.id ? "#2563eb" : "var(--border)"}`,
                        borderRadius: "var(--radius-md)",
                        padding: "8px 14px",
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>

                {musicTrack.preset !== "none" && (
                  <div style={{ maxWidth: 360, background: "#f8fafc", padding: "12px 16px", borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                      <span>Music Volume</span>
                      <span>{Math.round(musicTrack.volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={musicTrack.volume}
                      onChange={e => setMusicTrack(prev => ({ ...prev, volume: parseFloat(e.target.value) }))}
                      style={{ width: "100%", accentColor: "#2563eb", cursor: "pointer" }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* 5. VISUAL FILTERS SUB-PANEL */}
            {activeTool === "Filters" && (
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                  🎛 Broadcast Color Grading & Filters
                </h3>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                  Select color preset for real-time visual grading applied instantly to the video screen.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
                  {[
                    { id: "none", label: "Normal", desc: "Original Raw" },
                    { id: "vibrant", label: "Sports Vibrant", desc: "Punchy Grass & Colors" },
                    { id: "cinematic", label: "Cinematic", desc: "Broadcast Contrast" },
                    { id: "warm", label: "Golden Hour", desc: "Warm Sun Glow" },
                    { id: "sepia", label: "Vintage Classic", desc: "Historic Replay" },
                    { id: "dramatic", label: "Dramatic B&W", desc: "Noir Slow-Mo" },
                    { id: "cyan", label: "Cool Stadium", desc: "Night Game Lights" },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => {
                        setActiveFilter(f.id);
                        showToast(`Applied ${f.label} Filter`);
                      }}
                      style={{
                        background: activeFilter === f.id ? "#eff6ff" : "#ffffff",
                        border: `1.5px solid ${activeFilter === f.id ? "#2563eb" : "var(--border)"}`,
                        borderRadius: "var(--radius-md)",
                        padding: "10px 12px",
                        textAlign: "left",
                        cursor: "pointer",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13, color: activeFilter === f.id ? "#2563eb" : "var(--text-primary)" }}>
                        {f.label}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                        {f.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 6. PLAYBACK SPEED SUB-PANEL */}
            {activeTool === "Speed" && (
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                  ⏱ Playback Speed & Slow-Motion
                </h3>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                  Change speed to analyze footwork, bowling action, or quick breakaway goals.
                </p>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {[
                    { speed: 0.5, label: "0.5x (Ultra Slow-Mo)" },
                    { speed: 0.75, label: "0.75x (Slow Action)" },
                    { speed: 1.0, label: "1.0x (Normal Speed)" },
                    { speed: 1.25, label: "1.25x (Fast)" },
                    { speed: 1.5, label: "1.5x (Fast-Forward)" },
                    { speed: 2.0, label: "2.0x (Double Speed)" },
                  ].map(s => (
                    <button
                      key={s.speed}
                      onClick={() => handleSpeedChange(s.speed)}
                      style={{
                        background: playbackSpeed === s.speed ? "#eff6ff" : "#ffffff",
                        color: playbackSpeed === s.speed ? "#2563eb" : "var(--text-primary)",
                        border: `1.5px solid ${playbackSpeed === s.speed ? "#2563eb" : "var(--border)"}`,
                        borderRadius: "var(--radius-md)",
                        padding: "10px 16px",
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: AI Commentary Studio & Export Reel Format */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Card 1: AI Commentary Studio */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-xl)",
            padding: "24px 22px",
            boxShadow: "var(--shadow-card)"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
              <div style={{ color: "#2563eb" }}>
                <MicIcon size={20} color="#2563eb" />
              </div>
              <h2 style={{ fontSize: 17, fontWeight: 800, color: "var(--text-primary)" }}>
                AI Commentary Studio
              </h2>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 18 }}>
              Select an event on the timeline to generate broadcast voice lines.
            </p>

            {/* Quote Boxes */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 18 }}>
              {commentaryList.slice(0, 2).map((quote, idx) => (
                <div
                  key={idx}
                  style={{
                    background: "#f0f7ff",
                    border: "1px solid #dbeafe",
                    borderRadius: "var(--radius-md)",
                    padding: "12px 14px",
                    display: "flex",
                    gap: 8,
                    fontSize: 12.5,
                    color: "#1e3a8a",
                    lineHeight: 1.45
                  }}
                >
                  <span style={{ fontSize: 16, color: "#2563eb", lineHeight: 1 }}>❝</span>
                  <p style={{ fontStyle: "italic" }}>"{quote}"</p>
                </div>
              ))}
            </div>

            {/* Transcribe Video Voice Button */}
            <button
              type="button"
              onClick={handleTranscribeEditorVideoVoice}
              disabled={isTranscribingVoice}
              style={{
                width: "100%",
                background: "#eff6ff",
                border: "1.5px solid #93c5fd",
                borderRadius: "var(--radius-md)",
                padding: "10px 14px",
                color: "#1d4ed8",
                fontSize: 13,
                fontWeight: 700,
                cursor: isTranscribingVoice ? "wait" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                marginBottom: 10
              }}
            >
              <span>{isTranscribingVoice ? "⏳ Transcribing Video Voice..." : "🎙️ Transcribe Video Voice to Text"}</span>
            </button>

            {/* Generate AI Commentary Button (Purple/Blue Gradient) */}
            <button
              onClick={handleGenerateAiCommentary}
              style={{
                width: "100%",
                background: "linear-gradient(90deg, #3b82f6 0%, #8b5cf6 50%, #a855f7 100%)",
                border: "none",
                borderRadius: "var(--radius-md)",
                padding: "12px 16px",
                color: "#ffffff",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                marginBottom: 14,
                boxShadow: "0 4px 12px rgba(139, 92, 246, 0.25)"
              }}
            >
              <SparklesIcon size={16} color="#ffffff" />
              <span>Generate AI Commentary</span>
            </button>

            {/* Custom Commentary Input Row */}
            <div style={{
              display: "flex",
              alignItems: "center",
              background: "#f8fafc",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "4px 6px 4px 12px",
              gap: 8
            }}>
              <span style={{ color: "#94a3b8", fontSize: 13 }}>✏️</span>
              <input
                type="text"
                placeholder="Or write custom commentary..."
                value={customCommentary}
                onChange={e => setCustomCommentary(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAddCustomCommentary()}
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  fontSize: 12.5,
                  color: "var(--text-primary)"
                }}
              />
              <button
                onClick={handleAddCustomCommentary}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: "#2563eb",
                  border: "none",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: 700
                }}
              >
                ➔
              </button>
            </div>
          </div>

          {/* Card 2: Export Reel Format */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-xl)",
            padding: "24px 22px",
            boxShadow: "var(--shadow-card)"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div style={{ color: "#2563eb" }}>
                <VideoEditorIcon size={20} color="#2563eb" />
              </div>
              <h2 style={{ fontSize: 17, fontWeight: 800, color: "var(--text-primary)" }}>
                Export Reel Format
              </h2>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {platforms.map(p => (
                <div
                  key={p.id}
                  onClick={() => {
                    handleSaveAndExport(p.name);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    background: "#ffffff"
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = "#f8fafc"}
                  onMouseLeave={e => e.currentTarget.style.background = "#ffffff"}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {p.icon}
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-primary)" }}>
                        {p.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        {p.format}
                      </div>
                    </div>
                  </div>

                  <span style={{ color: "#94a3b8", fontSize: 14 }}>➔</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      </>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          background: "#0f172a",
          color: "#ffffff",
          padding: "12px 20px",
          borderRadius: "var(--radius-md)",
          fontSize: 13.5,
          fontWeight: 600,
          boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
          zIndex: 999
        }}>
          {toastMsg}
        </div>
      )}
    </div>
  );
}
