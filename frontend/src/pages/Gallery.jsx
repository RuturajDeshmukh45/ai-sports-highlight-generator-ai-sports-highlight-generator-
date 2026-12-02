import { useState } from "react";
import {
  SearchIcon,
  FilterSortIcon,
  PlayIcon,
  EyeIcon,
  HeartIcon,
  CalendarIcon,
  MoreVerticalIcon,
  MediaLibraryIcon
} from "../components/Icons";
import { sportsMediaItems } from "../data/sportsData";

export default function Gallery({ mediaVaultList = sportsMediaItems, onEditReel }) {
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("Most Popular");
  const [sortOpen, setSortOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [likedMap, setLikedMap] = useState({});

  const filterTabs = [
    { label: "All", key: "All", icon: null },
    { label: "Cricket", key: "Cricket", icon: "🏏" },
    { label: "Football", key: "Football", icon: "⚽" },
    { label: "Basketball", key: "Basketball", icon: "🏀" },
    { label: "Tennis", key: "Tennis", icon: "🎾" },
  ];

  const filteredItems = (mediaVaultList || []).filter(item => {
    const matchesFilter = filter === "All" || item.sport.toLowerCase() === filter.toLowerCase();
    const matchesSearch = item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.sport.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const toggleLike = (id, e) => {
    e.stopPropagation();
    setLikedMap(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="page-container">
      {/* Header Banner Card */}
      <div style={{
        background: "#ffffff",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)",
        padding: "24px 28px",
        marginBottom: 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 20,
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
            <MediaLibraryIcon size={26} color="#2563eb" />
          </div>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
              Media Vault & Gallery
            </h1>
            <p style={{ color: "var(--text-muted)", fontSize: 13.5 }}>
              Explore generated match reels and community favorites.
            </p>
          </div>
        </div>

        {/* Right Search and Sort Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div className="search-input-wrap" style={{ minWidth: 320 }}>
            <span className="search-icon-inside">
              <SearchIcon size={16} />
            </span>
            <input
              type="text"
              className="clean-search-input"
              placeholder="Search matches, tournaments or players..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div style={{ position: "relative" }}>
            <button
              className="sort-dropdown-btn"
              onClick={() => setSortOpen(!sortOpen)}
            >
              <FilterSortIcon size={15} color="#475569" />
              <span>{sortBy}</span>
              <span style={{ fontSize: 10, color: "#64748b", marginLeft: 4 }}>▼</span>
            </button>

            {sortOpen && (
              <div style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                right: 0,
                background: "#ffffff",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                boxShadow: "var(--shadow-dropdown)",
                width: 170,
                zIndex: 20,
                overflow: "hidden"
              }}>
                {["Most Popular", "Latest First", "Most Liked", "Longest Reels"].map(opt => (
                  <div
                    key={opt}
                    onClick={() => { setSortBy(opt); setSortOpen(false); }}
                    style={{
                      padding: "10px 14px",
                      fontSize: 13,
                      cursor: "pointer",
                      fontWeight: sortBy === opt ? 600 : 500,
                      color: sortBy === opt ? "var(--primary)" : "var(--text-secondary)",
                      background: sortBy === opt ? "var(--primary-light)" : "transparent"
                    }}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div style={{ marginBottom: 24 }} className="filter-pills-row">
        {filterTabs.map(tab => (
          <button
            key={tab.key}
            className={`filter-pill ${filter === tab.key ? "active" : ""}`}
            onClick={() => setFilter(tab.key)}
          >
            {tab.icon && <span>{tab.icon}</span>}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Media Cards Grid (3 Columns x 2 Rows) */}
      <div className="cards-grid-3">
        {filteredItems.map(item => {
          const isLiked = likedMap[item.id];
          const likesCount = parseInt(item.likes.replace(/,/g, "")) + (isLiked ? 1 : 0);

          return (
            <div
              key={item.id}
              className="media-card"
              onClick={() => setSelectedItem(item)}
            >
              {/* Thumbnail */}
              <div className="media-card-thumb-wrap">
                {item.isUserUploaded || item.videoUrl?.startsWith("blob:") ? (
                  <video
                    src={item.videoUrl}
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
                      e.target.parentElement.style.background = item.fallbackColor || "#0f172a";
                    }}
                  />
                )}

                {/* Sport Badge Top Left */}
                <div className="media-card-sport-badge">
                  <span>{item.sport === "Cricket" ? "🏏" : item.sport === "Football" ? "⚽" : item.sport === "Basketball" ? "🏀" : "🎾"}</span>
                  <span>{item.sport}</span>
                </div>

                {/* Center Play Button Overlay */}
                <div className="media-card-play-center">
                  <PlayIcon size={16} fill="#ffffff" color="#ffffff" />
                </div>

                {/* Duration Badge Bottom Right */}
                <div className="media-card-time-badge">
                  {item.duration}
                </div>
              </div>

              {/* Card Body */}
              <div className="media-card-body">
                <div className="media-card-title">{item.title}</div>

                <div className="media-card-meta-row">
                  <div className="media-card-stats">
                    <span className="media-stat-item">
                      <EyeIcon size={14} color="#64748b" />
                      <span>{item.views} views</span>
                    </span>
                    <span
                      className="media-stat-item"
                      onClick={(e) => toggleLike(item.id, e)}
                      style={{ cursor: "pointer" }}
                    >
                      <HeartIcon size={14} color={isLiked ? "#ef4444" : "#f43f5e"} fill={isLiked ? "#ef4444" : "#f43f5e"} />
                      <span style={{ color: isLiked ? "#ef4444" : "inherit" }}>{likesCount}</span>
                    </span>
                  </div>

                  <button
                    onClick={(e) => { e.stopPropagation(); alert(`Options for ${item.title}`); }}
                    style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", padding: 2 }}
                  >
                    <MoreVerticalIcon size={16} />
                  </button>
                </div>

                <div className="media-card-date">
                  <CalendarIcon size={13} color="#94a3b8" />
                  <span>{item.date}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Video Player Modal */}
      {selectedItem && (
        <div className="modal-overlay" onClick={() => setSelectedItem(null)}>
          <div
            className="modal-content-card"
            style={{ maxWidth: 760 }}
            onClick={e => e.stopPropagation()}
          >
            <button className="modal-close-btn" onClick={() => setSelectedItem(null)}>✕</button>

            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span style={{
                  background: "#eff6ff",
                  color: "#2563eb",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: 99
                }}>
                  {selectedItem.sport}
                </span>
                <span style={{ color: "#64748b", fontSize: 12 }}>📅 {selectedItem.date}</span>
                <span style={{ color: "#64748b", fontSize: 12 }}>⏱️ {selectedItem.duration}</span>
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 800 }}>{selectedItem.title}</h2>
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
                src={selectedItem.videoUrl}
                controls
                autoPlay
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>

            <div style={{
              background: "#f8fafc",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "14px 18px",
              marginBottom: 20
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#2563eb", marginBottom: 4, textTransform: "uppercase" }}>
                🎙️ AI Broadcast Commentary
              </div>
              <p style={{ fontSize: 13.5, color: "#334155", fontStyle: "italic", lineHeight: 1.5 }}>
                "{selectedItem.commentary}"
              </p>
            </div>

            <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
              <button className="btn-secondary" onClick={() => setSelectedItem(null)}>
                Close
              </button>
              {onEditReel && (
                <button
                  className="btn-secondary"
                  onClick={() => {
                    const item = selectedItem;
                    setSelectedItem(null);
                    onEditReel(item);
                  }}
                  style={{ color: "#2563eb", borderColor: "#bfdbfe" }}
                >
                  Edit in Video Editor
                </button>
              )}
              <button
                className="btn-primary"
                onClick={() => {
                  alert(`Exporting ${selectedItem.title}...`);
                }}
              >
                Export Highlight Reel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
