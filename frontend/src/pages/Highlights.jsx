import { useState } from "react";
import {
  HighlightsIcon,
  SearchIcon,
  PlayIcon,
  DownloadIcon,
  LinkIcon,
  StarIcon,
  CalendarIcon,
  VideoEditorIcon,
  TrashIcon
} from "../components/Icons";
import { highlightsLibraryItems } from "../data/sportsData";
import { isHighlightDeleted } from "../utils/videoStorage";
import { formatMatchDetailsSummary } from "../utils/highlightHelpers";

export default function Highlights({
  highlightsList = highlightsLibraryItems,
  uploadedVideo,
  onEditReel,
  onExportHighlight,
  onDeleteHighlight,
  onStartManualHighlight
}) {
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [activeReel, setActiveReel] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const sportsFilters = ["All", "Cricket", "Football", "Basketball", "Tennis"];

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  // Merge uploadedVideo if present, not deleted, and not already in highlightsList (keep all previous + new highlights)
  const mergedList = (highlightsList || []).filter(h =>
    !isHighlightDeleted(h.id, h.isUserUploaded || h.backendHighlightId ? null : h.title) &&
    !isHighlightDeleted(h.backendHighlightId, null) &&
    !(h.backendId && isHighlightDeleted(`video_${h.backendId}`, null))
  );
  if (
    uploadedVideo?.url &&
    !isHighlightDeleted(uploadedVideo.id, null) &&
    !isHighlightDeleted(uploadedVideo.backendHighlightId, null) &&
    !(uploadedVideo.backendId && isHighlightDeleted(`video_${uploadedVideo.backendId}`, null))
  ) {
    const alreadyExists = mergedList.some(item =>
      (uploadedVideo.backendHighlightId && item.backendHighlightId === uploadedVideo.backendHighlightId) ||
      item.id === uploadedVideo.id ||
      (uploadedVideo.backendId && item.backendId && String(item.backendId) === String(uploadedVideo.backendId))
    );
    if (!alreadyExists) {
      mergedList.unshift({
        id: uploadedVideo.id || Date.now(),
        backendHighlightId: uploadedVideo.backendHighlightId || null,
        backendId: uploadedVideo.backendId || null,
        title: uploadedVideo.name || "Uploaded Match Footage",
        sport: uploadedVideo.sport || "Cricket",
        category: (uploadedVideo.sport || "cricket").toLowerCase(),
        duration: uploadedVideo.duration || "0:16",
        eventsCount: `${uploadedVideo.events?.length || 1} Highlights`,
        date: new Date().toISOString().split("T")[0],
        badgeColor: "#0284c7",
        badgeBg: "#eff6ff",
        image: uploadedVideo.url,
        videoUrl: uploadedVideo.url,
        commentary: "Your uploaded match video. Watch highlights or click Edit to trim, add text, audio, and filters.",
        isUserUploaded: true,
        mode: uploadedVideo.mode || "ai",
        matchDetails: uploadedVideo.matchDetails || null,
        rawFile: uploadedVideo.file || null,
        events: uploadedVideo.events || []
      });
    }
  }

  // Find latest uploaded or exported item if any
  const latestUploadedItem = mergedList.find(item => item.isUserUploaded || item.isExported || item.videoUrl?.startsWith("blob:") || item.videoUrl?.startsWith("/uploads"));

  const filteredItems = mergedList.filter(item => {
    const matchesFilter = filter === "All" || (item.sport && item.sport.toLowerCase() === filter.toLowerCase());
    const matchesSearch = (item.title || "").toLowerCase().includes(search.toLowerCase()) ||
      (item.sport || "").toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const handleShare = (item, e) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(window.location.href);
    showToast(`🔗 Link copied for ${item.title}`);
  };

  const handleDelete = (item, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete "${item.title}"?`)) {
      return;
    }
    if (activeReel && (activeReel.id === item.id || activeReel.title === item.title)) {
      setActiveReel(null);
    }
    if (onDeleteHighlight) {
      onDeleteHighlight(item);
    }
    showToast(`🗑️ Deleted "${item.title}"`);
  };

  const handleDownload = (item, e) => {
    e.stopPropagation();
    if (item.videoUrl) {
      const a = document.createElement("a");
      a.href = item.videoUrl;
      a.download = `${item.title.replace(/\s+/g, "_")}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`⬇ Exported and downloading ${item.title}...`);
    } else {
      showToast(`⬇ Exported ${item.title} (1080p)...`);
    }

    if (onExportHighlight) {
      onExportHighlight(item);
    }
  };

  return (
    <div className="page-container">
      {/* Top Banner Card */}
      <div style={{
        background: "#ffffff",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)",
        padding: "24px 28px",
        marginBottom: 20,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 18,
        boxShadow: "var(--shadow-card)"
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
            <HighlightsIcon size={26} color="#2563eb" />
          </div>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
              Highlights Library
            </h1>
            <p style={{ color: "var(--text-muted)", fontSize: 13.5 }}>
              Review, play, and export AI-detected & manually curated match highlights stored in DB.
            </p>
          </div>
        </div>

        {onStartManualHighlight && (
          <button
            className="btn-primary"
            style={{ padding: "10px 18px", fontSize: 13 }}
            onClick={onStartManualHighlight}
          >
            <span>✋ + Create Manual Highlight</span>
          </button>
        )}
      </div>

      {/* Prominent Uploaded Video Watch Callout Banner */}
      {latestUploadedItem && (
        <div style={{
          background: "linear-gradient(90deg, #eff6ff 0%, #f0fdf4 100%)",
          border: "1.5px solid #93c5fd",
          borderRadius: "var(--radius-lg)",
          padding: "16px 22px",
          marginBottom: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          boxShadow: "0 2px 10px rgba(37, 99, 235, 0.08)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "#2563eb",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              boxShadow: "0 4px 10px rgba(37, 99, 235, 0.3)"
            }}>
              ▶
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
                  {latestUploadedItem.title}
                </span>
                <span style={{
                  background: "#16a34a",
                  color: "#ffffff",
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 99
                }}>
                  YOUR UPLOADED VIDEO
                </span>
                <span style={{
                  background: "#dbeafe",
                  color: "#1e40af",
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 99
                }}>
                  {latestUploadedItem.sport}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "#475569" }}>
                Ready to watch! Click Play Reel to watch in full player or Edit to customize clips and commentary.
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button
              className="btn-primary"
              style={{ padding: "9px 20px", fontSize: 13 }}
              onClick={() => setActiveReel(latestUploadedItem)}
            >
              <PlayIcon size={14} fill="#ffffff" color="#ffffff" />
              <span>Watch Highlight Now</span>
            </button>
            {onEditReel && (
              <button
                className="btn-secondary"
                style={{ padding: "9px 16px", fontSize: 13 }}
                onClick={() => onEditReel(latestUploadedItem)}
              >
                <VideoEditorIcon size={14} color="#2563eb" />
                <span>Open in Video Editor</span>
              </button>
            )}
            <button
              className="btn-secondary"
              style={{ padding: "9px 14px", fontSize: 13, color: "#ef4444", borderColor: "#fecaca" }}
              title="Delete this uploaded highlight"
              onClick={(e) => handleDelete(latestUploadedItem, e)}
            >
              <TrashIcon size={14} color="#ef4444" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Full Width Search Bar */}
      <div style={{ marginBottom: 20 }} className="search-input-wrap">
        <span className="search-icon-inside">
          <SearchIcon size={18} />
        </span>
        <input
          type="text"
          className="clean-search-input"
          placeholder="Search matches, tournaments or players..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ padding: "12px 18px 12px 46px", borderRadius: "var(--radius-md)" }}
        />
      </div>

      {/* Filter Row with Showing Count */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 24,
        flexWrap: "wrap",
        gap: 12
      }}>
        <div className="filter-pills-row">
          {sportsFilters.map(tab => (
            <button
              key={tab}
              className={`filter-pill ${filter === tab ? "active" : ""}`}
              onClick={() => setFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <div style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 500 }}>
          Showing {filteredItems.length} highlights
        </div>
      </div>

      {/* Highlights Cards Grid (3 Columns) */}
      <div className="cards-grid-3">
        {filteredItems.map(item => (
          <div
            key={item.id}
            className="media-card"
            style={{ borderRadius: "var(--radius-lg)", position: "relative" }}
          >
            {/* Thumbnail */}
            <div
              className="media-card-thumb-wrap"
              onClick={() => setActiveReel(item)}
            >
              {/* Show actual video if uploaded, stream or blob, otherwise photo */}
              {item.isUserUploaded || item.videoUrl?.startsWith("blob:") || item.videoUrl?.startsWith("/api/videos") ? (
                <video
                  src={item.videoUrl ? `${item.videoUrl}#t=0.5` : ""}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  preload="metadata"
                  muted
                />
              ) : (
                <img
                  src={item.image}
                  alt={item.title}
                  className="media-card-img"
                  loading="lazy"
                  onError={(e) => {
                    e.target.style.display = "none";
                    e.target.parentElement.style.background = "#0f172a";
                  }}
                />
              )}

              {/* Center Play Overlay */}
              <div className="media-card-play-center">
                <PlayIcon size={16} fill="#ffffff" color="#ffffff" />
              </div>

              {/* Sport Badge Top Left */}
              <div className="media-card-sport-badge">
                <span>{item.sport}</span>
              </div>

              {/* Exported, Manual, or User Uploaded Badge */}
              {item.isExported ? (
                <div style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  background: "linear-gradient(45deg, #16a34a, #059669)",
                  color: "#ffffff",
                  fontSize: 10,
                  fontWeight: 800,
                  padding: "3px 8px",
                  borderRadius: 99,
                  boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
                  zIndex: 2,
                  letterSpacing: 0.5
                }}>
                  ✓ EXPORTED REEL
                </div>
              ) : item.mode === "manual" ? (
                <div style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  background: "linear-gradient(45deg, #7c3aed, #6d28d9)",
                  color: "#ffffff",
                  fontSize: 10,
                  fontWeight: 800,
                  padding: "3px 8px",
                  borderRadius: 99,
                  boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                  zIndex: 2
                }}>
                  ✋ MANUAL HIGHLIGHT
                </div>
              ) : item.isUserUploaded ? (
                <div style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  background: "#2563eb",
                  color: "#ffffff",
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "3px 8px",
                  borderRadius: 99,
                  boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                  zIndex: 2
                }}>
                  🤖 AI HIGHLIGHT
                </div>
              ) : null}

              {/* Duration Badge Bottom Right */}
              <div className="media-card-time-badge">
                {item.duration}
              </div>
            </div>

            {/* Body */}
            <div className="media-card-body" style={{ padding: "18px 20px" }}>
              <div className="media-card-title" style={{ fontSize: 16 }}>
                {item.title}
              </div>

              {formatMatchDetailsSummary(item.matchDetails) && (
                <div style={{
                  fontSize: 12,
                  color: "#2563eb",
                  fontWeight: 600,
                  marginTop: 2,
                  marginBottom: 4,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis"
                }}>
                  🏆 {formatMatchDetailsSummary(item.matchDetails)}
                </div>
              )}

              {/* Key Events and Date */}
              <div style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                fontSize: 12.5,
                color: "var(--text-muted)"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <StarIcon size={14} color="#64748b" />
                  <span>{item.eventsCount || `${item.events?.length || 3} Key Events`}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <CalendarIcon size={14} color="#64748b" />
                  <span>{item.date}</span>
                </div>
              </div>

              {/* Action Buttons Row */}
              <div style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginTop: 6,
                paddingTop: 10
              }}>
                <button
                  className="btn-primary"
                  style={{ flex: 1, padding: "10px 14px", fontSize: 13 }}
                  onClick={() => setActiveReel(item)}
                >
                  <PlayIcon size={14} fill="#ffffff" color="#ffffff" />
                  <span>Play</span>
                </button>

                {onEditReel && (
                  <button
                    className="btn-icon-square"
                    title="Edit in Video Editor"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditReel(item);
                    }}
                  >
                    <VideoEditorIcon size={15} color="#2563eb" />
                  </button>
                )}

                <button
                  className="btn-icon-square"
                  title="Download Highlight"
                  onClick={(e) => handleDownload(item, e)}
                >
                  <DownloadIcon size={15} color="#64748b" />
                </button>

                <button
                  className="btn-icon-square"
                  title="Copy Share Link"
                  onClick={(e) => handleShare(item, e)}
                >
                  <LinkIcon size={15} color="#64748b" />
                </button>

                <button
                  className="btn-icon-square btn-delete"
                  title="Delete Highlight"
                  onClick={(e) => handleDelete(item, e)}
                >
                  <TrashIcon size={15} color="#ef4444" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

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

      {/* Video Reel Modal */}
      {activeReel && (
        <div className="modal-overlay" onClick={() => setActiveReel(null)}>
          <div
            className="modal-content-card"
            style={{ maxWidth: 800 }}
            onClick={e => e.stopPropagation()}
          >
            <button className="modal-close-btn" onClick={() => setActiveReel(null)}>✕</button>

            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span style={{
                  background: "#eff6ff",
                  color: "#2563eb",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: 99
                }}>
                  {activeReel.sport}
                </span>
                <span style={{ color: "#64748b", fontSize: 12 }}>📅 {activeReel.date}</span>
                <span style={{ color: "#64748b", fontSize: 12 }}>⭐ {activeReel.eventsCount || "Highlights"}</span>
                {activeReel.isUserUploaded && (
                  <span style={{
                    background: "#dcfce7",
                    color: "#16a34a",
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 99
                  }}>
                    {activeReel.isExported ? "✓ Exported Reel" : "Your Upload"}
                  </span>
                )}
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 800 }}>{activeReel.title}</h2>
            </div>

            <div style={{
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
              background: "#000",
              aspectRatio: "16/9",
              marginBottom: 16,
              boxShadow: "0 8px 24px rgba(0,0,0,0.3)"
            }}>
              <video
                src={activeReel.videoUrl}
                controls
                autoPlay
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap" }}>
              <button
                className="btn-secondary"
                style={{ color: "#ef4444", borderColor: "#fecaca" }}
                title="Delete this highlight"
                onClick={(e) => handleDelete(activeReel, e)}
              >
                <TrashIcon size={14} color="#ef4444" />
                <span>Delete Highlight</span>
              </button>

              <button className="btn-secondary" onClick={() => setActiveReel(null)}>
                Close
              </button>

              {onEditReel && (
                <button
                  className="btn-secondary"
                  onClick={() => {
                    const item = activeReel;
                    setActiveReel(null);
                    onEditReel(item);
                  }}
                  style={{ color: "#2563eb", borderColor: "#bfdbfe" }}
                >
                  <VideoEditorIcon size={14} color="#2563eb" />
                  <span>Edit in Video Editor</span>
                </button>
              )}

              <button
                className="btn-primary"
                onClick={(e) => handleDownload(activeReel, e)}
              >
                <DownloadIcon size={15} color="#ffffff" />
                <span>Export / Download Reel</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
