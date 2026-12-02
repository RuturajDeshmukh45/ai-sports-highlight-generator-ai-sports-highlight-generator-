import { useState, useEffect } from "react";
import Dashboard from "./pages/Dashboard";
import Upload from "./pages/Upload";
import Highlights from "./pages/Highlights";
import ClipEditor from "./pages/ClipEditor";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import {
  LogoIcon,
  DashboardIcon,
  UploadIcon,
  HighlightsIcon,
  VideoEditorIcon,
  AnalyticsIcon,
  SettingsIcon,
  LogoutIcon,
  BellIcon
} from "./components/Icons";
import { highlightsLibraryItems, sportsMediaItems } from "./data/sportsData";
import {
  saveHighlightsToStorage,
  loadHighlightsFromStorage,
  saveMediaVaultToStorage,
  loadMediaVaultFromStorage,
  saveSavedProjectsToStorage,
  loadSavedProjectsFromStorage,
  saveUploadedVideoMeta,
  loadUploadedVideoMeta,
  getLatestVideoBlobFromDB,
  getAllVideoBlobsFromDB,
  addDeletedHighlightId,
  removeDeletedHighlightId,
  isHighlightDeleted
} from "./utils/videoStorage";
import "./index.css";

const VALID_PAGES = ["dashboard", "upload", "highlights", "clipeditor", "analytics", "settings"];

function getSavedOrUrlPage() {
  if (typeof window !== "undefined") {
    const hash = window.location.hash.replace("#", "").toLowerCase();
    if (hash === "gallery") return "highlights";
    if (VALID_PAGES.includes(hash)) return hash;
    try {
      const stored = localStorage.getItem("sports_ai_active_page");
      if (stored === "gallery") return "highlights";
      if (stored && VALID_PAGES.includes(stored)) return stored;
    } catch (e) {}
  }
  return "dashboard";
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const isLoggedOut = localStorage.getItem("sports_ai_is_logged_out");
      if (isLoggedOut === "true") {
        return null;
      }
      const savedUser = localStorage.getItem("sports_ai_auth_user");
      if (savedUser) {
        return JSON.parse(savedUser);
      }
      return null;
    } catch (e) {
      return null;
    }
  });

  // Screen state initialized from URL hash or localStorage so refresh never resets to dashboard!
  const [page, setPageState] = useState(getSavedOrUrlPage);

  const navigateToPage = (newPage) => {
    if (VALID_PAGES.includes(newPage)) {
      setPageState(newPage);
      try {
        localStorage.setItem("sports_ai_active_page", newPage);
        window.location.hash = newPage;
      } catch (e) {}
    }
  };

  const setPage = (newPage) => {
    if (newPage === "clipeditor" && page !== "clipeditor") {
      setEditorVideo(null);
    }
    navigateToPage(newPage);
  };

  // Keep URL hash and localStorage in sync on navigation and browser back/forward
  useEffect(() => {
    if (!user) return;
    const currentHash = window.location.hash.replace("#", "").toLowerCase();
    if (currentHash !== page) {
      window.location.hash = page;
    }
    try {
      localStorage.setItem("sports_ai_active_page", page);
    } catch (e) {}

    const handleHashChange = () => {
      if (!user) return;
      const h = window.location.hash.replace("#", "").toLowerCase();
      if (VALID_PAGES.includes(h) && h !== page) {
        setPageState(h);
        try {
          localStorage.setItem("sports_ai_active_page", h);
        } catch (e) {}
      }
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [page, user]);

  // Persistent state initialized from LocalStorage
  const [uploadInitialMode, setUploadInitialMode] = useState("ai");
  const [uploadedVideo, setUploadedVideo] = useState(() => loadUploadedVideoMeta());
  const [editorVideo, setEditorVideoState] = useState(() => {
    try {
      const raw = sessionStorage.getItem("sports_ai_editor_video");
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  });
  const setEditorVideo = (nextOrUpdater) => {
    setEditorVideoState((prev) => {
      const next = typeof nextOrUpdater === "function" ? nextOrUpdater(prev) : nextOrUpdater;
      try {
        if (next) {
          sessionStorage.setItem("sports_ai_editor_video", JSON.stringify({ ...next, file: null }));
        } else {
          sessionStorage.removeItem("sports_ai_editor_video");
        }
      } catch (e) {}
      return next;
    });
  };
  const [highlightsList, setHighlightsList] = useState(() =>
    loadHighlightsFromStorage(highlightsLibraryItems).filter(
      (h) => !(typeof h?.title === "string" && h.title.includes("[object Object]"))
    )
  );
  const [mediaVaultList, setMediaVaultList] = useState(() => loadMediaVaultFromStorage(sportsMediaItems));
  const [savedProjectsList, setSavedProjectsList] = useState(() => loadSavedProjectsFromStorage());

  const [notifOpen, setNotifOpen] = useState(false);
  const [logoutPopup, setLogoutPopup] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, text: "IPL Final reel generated and exported!", time: "12m ago", icon: "🏏", read: false },
    { id: 2, text: "Goal detected at 34:12 in Arsenal vs Chelsea", time: "48m ago", icon: "⚽", read: false },
    { id: 3, text: "NBA Slam Dunk highlight reel ready (1080p)", time: "1h ago", icon: "🏀", read: false },
  ]);

  // Restore persistent media and reconnect URLs on page reload/refresh
  useEffect(() => {
    async function restorePersistentMedia() {
      try {
        // 1. Fetch all uploaded videos and permanently stored highlights from backend SQLite DB
        let backendVideos = [];
        let backendHighlights = [];
        try {
          const [vidRes, hlRes] = await Promise.all([
            fetch("/api/videos").catch(() => null),
            fetch("/api/highlights").catch(() => null)
          ]);
          if (vidRes?.ok) {
            const data = await vidRes.json();
            if (Array.isArray(data.videos)) backendVideos = data.videos;
          }
          if (hlRes?.ok) {
            const data = await hlRes.json();
            if (Array.isArray(data.highlights)) backendHighlights = data.highlights;
          }
        } catch (e) {}

        // 2. Fetch all cached video blobs from IndexedDB
        const allBlobs = await getAllVideoBlobsFromDB();
        const blobUrlMap = new Map();
        allBlobs.forEach(b => {
          if (b.blob) {
            const u = URL.createObjectURL(b.blob);
            if (b.id) blobUrlMap.set(String(b.id), u);
            if (b.name) blobUrlMap.set(b.name.toLowerCase().replace(/\.[^/.]+$/, "").replace(/[_\-\s]+/g, " ").trim(), u);
          }
        });

        const norm = str => (str || "").toLowerCase().replace(/\.[^/.]+$/, "").replace(/[_\-\s]+/g, " ").trim();

        // 3. Re-link EACH highlight to its OWN distinct video URL
        setHighlightsList(prev => {
          const currentList = Array.isArray(prev) ? prev : [];

          const updatedList = currentList.map(h => {
            if (isHighlightDeleted(h.id, h.title)) return h;

            const hTitleNorm = norm(h.title);

            // Find matching backend video from SQLite DB for THIS specific highlight
            const matchedBackend = backendVideos.find(bv => {
              // 1. Exact backend ID match
              if (h.backendId && String(bv.id) === String(h.backendId)) return true;
              // 2. Exact title match
              const bvTitleNorm = norm(bv.cleanTitle || bv.name);
              if (bvTitleNorm && bvTitleNorm === hTitleNorm) return true;
              // 3. Exact filename match
              if (h.filename && bv.name && (h.filename === bv.name || norm(h.filename) === norm(bv.name))) return true;
              // 4. Exact stream URL match
              if (h.videoUrl && bv.url === h.videoUrl) return true;
              // 5. High-confidence title substring (length >= 8)
              return bvTitleNorm && bvTitleNorm.length >= 8 && (hTitleNorm.includes(bvTitleNorm) || bvTitleNorm.includes(hTitleNorm));
            });

            if (matchedBackend) {
              return {
                ...h,
                videoUrl: matchedBackend.url,
                image: matchedBackend.url,
                backendId: matchedBackend.id,
                filename: matchedBackend.name || h.filename
              };
            }

            // Fallback: Check matching blob in IndexedDB for THIS highlight
            const blobUrl = blobUrlMap.get(String(h.id)) || blobUrlMap.get(hTitleNorm);
            if (blobUrl) {
              return {
                ...h,
                videoUrl: blobUrl,
                image: blobUrl
              };
            }

            // Keep existing valid URL
            return h;
          });

          // Merge permanently saved highlights from SQLite `highlights` table (preserve newest-first order)
          const newlyAddedFromDB = [];
          backendHighlights.forEach(bh => {
            if (
              isHighlightDeleted(bh.id, null) ||
              isHighlightDeleted(bh.backendHighlightId, null) ||
              (bh.backendId && isHighlightDeleted(`video_${bh.backendId}`, null))
            ) return;
            const existingIdx = updatedList.findIndex(h =>
              (bh.backendHighlightId && h.backendHighlightId === bh.backendHighlightId) ||
              (h.id && String(h.id) === String(bh.id))
            );
            if (existingIdx >= 0) {
              updatedList[existingIdx] = {
                ...updatedList[existingIdx],
                ...bh,
                id: updatedList[existingIdx].id || bh.id
              };
            } else {
              newlyAddedFromDB.push(bh);
            }
          });
          if (newlyAddedFromDB.length > 0) {
            updatedList.unshift(...newlyAddedFromDB);
          }

          // Check if any non-deleted backend video is not yet present in highlights
          backendVideos.forEach(bv => {
            const bvTitleNorm = norm(bv.cleanTitle || bv.name);
            if (isHighlightDeleted(bv.id, bv.cleanTitle || bv.name) || isHighlightDeleted(`video_${bv.id}`, null)) return;

            const exists = updatedList.some(h => {
              if (h.backendId && String(h.backendId) === String(bv.id)) return true;
              if (h.videoUrl === bv.url) return true;
              const hTitleNorm = norm(h.title);
              return hTitleNorm && (hTitleNorm === bvTitleNorm || (bvTitleNorm.length >= 8 && (hTitleNorm.includes(bvTitleNorm) || bvTitleNorm.includes(hTitleNorm))));
            });

            if (!exists) {
              const displayTitle = bv.cleanTitle || bv.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ');
              updatedList.unshift({
                id: bv.id || Date.now(),
                backendId: bv.id,
                filename: bv.name,
                title: displayTitle,
                sport: bv.sport ? (bv.sport.charAt(0).toUpperCase() + bv.sport.slice(1)) : "Cricket",
                category: (bv.sport || "cricket").toLowerCase(),
                duration: "0:16",
                eventsCount: `${bv.events?.length || 3} Key Events`,
                date: bv.uploadedAt ? bv.uploadedAt.split("T")[0] : new Date().toISOString().split("T")[0],
                badgeColor: "#0284c7",
                badgeBg: "#eff6ff",
                image: bv.url,
                videoUrl: bv.url,
                commentary: `AI automated YOLOv8 detection for ${displayTitle}. Ready to watch and edit.`,
                isUserUploaded: true,
                mode: bv.mode || "ai",
                matchDetails: bv.matchDetails || null,
                events: bv.events || []
              });
            }
          });

          saveHighlightsToStorage(updatedList);
          return updatedList;
        });

        // 4. Update uploadedVideo for Editor with its matching video
        setUploadedVideo(prev => {
          if (prev && !isHighlightDeleted(prev.id, prev.name)) {
            const prevTitleNorm = norm(prev.name || prev.title);
            const matched = backendVideos.find(bv => {
              if (prev.backendId && String(bv.id) === String(prev.backendId)) return true;
              const bvNorm = norm(bv.cleanTitle || bv.name);
              if (bvNorm && bvNorm === prevTitleNorm) return true;
              if (prev.url && bv.url === prev.url) return true;
              return bvNorm && bvNorm.length >= 8 && (prevTitleNorm.includes(bvNorm) || bvNorm.includes(prevTitleNorm));
            });
            if (matched) {
              const updated = {
                ...prev,
                backendId: matched.id,
                url: matched.url
              };
              saveUploadedVideoMeta(updated);
              return updated;
            }
            return prev;
          }

          const latestBackend = backendVideos.find(bv => !isHighlightDeleted(bv.id, bv.cleanTitle || bv.name));
          if (latestBackend) {
            const updated = {
              id: latestBackend.id,
              backendId: latestBackend.id,
              name: latestBackend.cleanTitle || latestBackend.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' '),
              url: latestBackend.url,
              sport: latestBackend.sport || "Cricket",
              file: null
            };
            saveUploadedVideoMeta(updated);
            return updated;
          }

          return null;
        });
      } catch (err) {
        console.warn("Media restore error:", err);
      }
    }

    restorePersistentMedia();
  }, []);


  const handleLogin = (u) => {
    try {
      localStorage.setItem("sports_ai_auth_user", JSON.stringify(u));
      localStorage.removeItem("sports_ai_is_logged_out");
      localStorage.setItem("sports_ai_active_page", "dashboard");
      window.location.hash = "dashboard";
    } catch (e) {}
    setUser(u);
    setPage("dashboard");
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem("sports_ai_auth_user");
      localStorage.setItem("sports_ai_is_logged_out", "true");
      localStorage.removeItem("sports_ai_active_page");
      sessionStorage.removeItem("sports_ai_editor_video");
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname);
      } else {
        window.location.hash = "";
      }
    } catch (e) {}
    setEditorVideoState(null);
    setUser(null);
    setLogoutPopup(false);
    setProfileOpen(false);
  };

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  const unreadCount = notifications.filter(n => !n.read).length;

  const navItems = [
    { id: "dashboard",  label: "Dashboard",     icon: (active) => <DashboardIcon size={19} color={active ? "#2563eb" : "#64748b"} /> },
    { id: "upload",     label: "Upload Match",  icon: (active) => <UploadIcon size={19} color={active ? "#2563eb" : "#64748b"} /> },
    { id: "highlights", label: "Highlights",    icon: (active) => <HighlightsIcon size={19} color={active ? "#2563eb" : "#64748b"} /> },
    { id: "clipeditor", label: "Video Editor",  icon: (active) => <VideoEditorIcon size={19} color={active ? "#2563eb" : "#64748b"} /> },
    { id: "analytics",  label: "Analytics",      icon: (active) => <AnalyticsIcon size={19} color={active ? "#2563eb" : "#64748b"} /> },
    { id: "settings",   label: "Settings",       icon: (active) => <SettingsIcon size={19} color={active ? "#2563eb" : "#64748b"} /> },
  ];

  const handleAddHighlightNotification = (msg) => {
    const newNotif = {
      id: Date.now(),
      text: msg,
      time: "just now",
      icon: "🎬",
      read: false,
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  const handleMarkAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  // Persist a highlight item permanently to SQLite /api/highlights
  const persistHighlightToBackend = async (item) => {
    if (!item || item.skipBackendSync) return;
    try {
      const payload = {
        videoId: item.backendId || null,
        title: item.title,
        sport: item.sport || "Cricket",
        eventsCount: item.eventsCount,
        duration: item.duration || "0:16",
        date: item.date,
        isUserUploaded: item.isUserUploaded !== false,
        isExported: Boolean(item.isExported),
        mode: item.mode || "ai",
        matchDetails: item.matchDetails || null,
        events: Array.isArray(item.events) ? item.events : [],
        edits: item.edits || null,
        commentary: item.commentary || "",
        voiceTranscript: item.voiceTranscript || "",
        videoUrl: item.videoUrl && !item.videoUrl.startsWith("blob:") ? item.videoUrl : null
      };

      const res = item.backendHighlightId
        ? await fetch(`/api/highlights/${item.backendHighlightId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          })
        : await fetch("/api/highlights", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });

      if (res.ok) {
        const saved = await res.json();
        if (saved?.backendHighlightId) {
          setHighlightsList(prev => {
            const next = prev.map(h =>
              h.id === item.id
                ? { ...h, backendHighlightId: saved.backendHighlightId }
                : h
            );
            saveHighlightsToStorage(next);
            return next;
          });
          setUploadedVideo(prev => {
            if (!prev || prev.id !== item.id) return prev;
            const next = { ...prev, backendHighlightId: saved.backendHighlightId };
            saveUploadedVideoMeta(next);
            return next;
          });
        }
      }
    } catch (e) {
      console.warn("Highlight DB sync error:", e);
    }
  };

  // Called when video upload or AI/Manual processing completes
  const handleSaveNewHighlight = (newHighlight) => {
    // Ensure a newly generated highlight is never blocked by a previously deleted title/id
    removeDeletedHighlightId(newHighlight.id);
    removeDeletedHighlightId(newHighlight.backendHighlightId);
    if (newHighlight.backendId) removeDeletedHighlightId(`video_${newHighlight.backendId}`);
    removeDeletedHighlightId(newHighlight.title);

    setHighlightsList(prev => {
      const idx = prev.findIndex(h =>
        (newHighlight.backendHighlightId && h.backendHighlightId === newHighlight.backendHighlightId) ||
        (newHighlight.id && h.id === newHighlight.id)
      );
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...newHighlight };
      } else {
        updated = [newHighlight, ...prev];
      }
      saveHighlightsToStorage(updated);
      return updated;
    });

    setMediaVaultList(prev => {
      const idx = prev.findIndex(m =>
        (newHighlight.backendHighlightId && m.backendHighlightId === newHighlight.backendHighlightId) ||
        (newHighlight.id && m.id === newHighlight.id)
      );
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...newHighlight };
      } else {
        updated = [{ ...newHighlight, views: "1", likes: "0" }, ...prev];
      }
      saveMediaVaultToStorage(updated);
      return updated;
    });

    setSavedProjectsList(prev => {
      const idx = prev.findIndex(p =>
        (newHighlight.backendHighlightId && p.backendHighlightId === newHighlight.backendHighlightId) ||
        (newHighlight.id && p.id === newHighlight.id)
      );
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...newHighlight };
      } else {
        updated = [newHighlight, ...prev];
      }
      saveSavedProjectsToStorage(updated);
      return updated;
    });

    const videoObj = {
      id: newHighlight.id,
      backendHighlightId: newHighlight.backendHighlightId || null,
      backendId: newHighlight.backendId || null,
      url: newHighlight.videoUrl,
      name: newHighlight.title,
      sport: newHighlight.sport,
      mode: newHighlight.mode || "ai",
      matchDetails: newHighlight.matchDetails || null,
      file: newHighlight.rawFile || null,
      events: newHighlight.events || [],
      edits: newHighlight.edits || null
    };
    setUploadedVideo(videoObj);
    saveUploadedVideoMeta(videoObj);
    persistHighlightToBackend(newHighlight);

    handleAddHighlightNotification(`🎬 Highlight ready: ${newHighlight.title}`);
  };

  // Called when user saves or exports in ClipEditor
  const handleSaveEditedReel = (editedReel) => {
    removeDeletedHighlightId(editedReel.id);
    removeDeletedHighlightId(editedReel.title);

    setHighlightsList(prev => {
      const idx = editedReel.createNew
        ? -1
        : prev.findIndex(h =>
            (editedReel.backendHighlightId && h.backendHighlightId === editedReel.backendHighlightId) ||
            (editedReel.id && h.id === editedReel.id) ||
            (editedReel.backendId && h.backendId && String(h.backendId) === String(editedReel.backendId) && (h.mode || "ai") === (editedReel.mode || "ai"))
          );
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...editedReel };
      } else {
        updated = [editedReel, ...prev];
      }
      saveHighlightsToStorage(updated);
      return updated;
    });

    setMediaVaultList(prev => {
      const idx = editedReel.createNew
        ? -1
        : prev.findIndex(m =>
            (editedReel.backendHighlightId && m.backendHighlightId === editedReel.backendHighlightId) ||
            (editedReel.id && m.id === editedReel.id) ||
            (editedReel.backendId && m.backendId && String(m.backendId) === String(editedReel.backendId) && (m.mode || "ai") === (editedReel.mode || "ai"))
          );
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...editedReel };
      } else {
        updated = [{ ...editedReel, views: "1", likes: "0" }, ...prev];
      }
      saveMediaVaultToStorage(updated);
      return updated;
    });

    setSavedProjectsList(prev => {
      const idx = editedReel.createNew
        ? -1
        : prev.findIndex(p =>
            (editedReel.backendHighlightId && p.backendHighlightId === editedReel.backendHighlightId) ||
            (editedReel.id && p.id === editedReel.id) ||
            (editedReel.backendId && p.backendId && String(p.backendId) === String(editedReel.backendId) && (p.mode || "ai") === (editedReel.mode || "ai"))
          );
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...editedReel };
      } else {
        updated = [editedReel, ...prev];
      }
      saveSavedProjectsToStorage(updated);
      return updated;
    });

    // Keep it active in editorVideo & uploadedVideo so user can CONTINUE editing it!
    const videoObj = {
      id: editedReel.id,
      backendHighlightId: editedReel.backendHighlightId || null,
      backendId: editedReel.backendId || null,
      url: editedReel.videoUrl,
      name: editedReel.title,
      sport: editedReel.sport,
      mode: editedReel.mode || "ai",
      matchDetails: editedReel.matchDetails || null,
      voiceTranscript: editedReel.voiceTranscript || "",
      file: editedReel.rawFile || null,
      edits: editedReel.edits,
      events: editedReel.events || []
    };
    setEditorVideo(videoObj);
    setUploadedVideo(videoObj);
    saveUploadedVideoMeta(videoObj);
    persistHighlightToBackend(editedReel);

    handleAddHighlightNotification(`💾 Saved edits for: ${editedReel.title}`);
  };

  // Called when user exports reel from Highlights modal or editor
  const handleExportHighlight = (highlightItem) => {
    const exportedItem = {
      ...highlightItem,
      isExported: true,
      exportedAt: new Date().toISOString()
    };
    setHighlightsList(prev => {
      const idx = prev.findIndex(h => h.id === exportedItem.id);
      let updated;
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = { ...updated[idx], ...exportedItem };
      } else {
        updated = [exportedItem, ...prev];
      }
      saveHighlightsToStorage(updated);
      return updated;
    });
    if (highlightItem?.backendHighlightId) {
      fetch(`/api/highlights/${highlightItem.backendHighlightId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: "web" })
      }).catch(() => {});
    }
    handleAddHighlightNotification(`⬇ Exported reel: ${highlightItem.title}`);
  };

  // Called when user deletes a highlight from Highlights page
  const handleDeleteHighlight = (itemToDelete) => {
    if (!itemToDelete) return;
    const idToDelete = itemToDelete.id;
    const titleToDelete = itemToDelete.title;

    const matchesDeleted = (h) => {
      if (idToDelete && String(h.id) === String(idToDelete)) return true;
      if (itemToDelete.backendHighlightId && h.backendHighlightId === itemToDelete.backendHighlightId) return true;
      return false;
    };

    const remainingWithSameVideo = highlightsList.filter(
      (h) => !matchesDeleted(h) && itemToDelete.backendId && String(h.backendId) === String(itemToDelete.backendId)
    );

    // Record deletion by ID (only track title for built-in static presets so new user highlights with the same title are never hidden)
    if (idToDelete) addDeletedHighlightId(idToDelete);
    if (itemToDelete.backendHighlightId) addDeletedHighlightId(itemToDelete.backendHighlightId);
    if (itemToDelete.backendId && remainingWithSameVideo.length === 0) {
      addDeletedHighlightId(`video_${itemToDelete.backendId}`);
    }
    if (titleToDelete && !itemToDelete.isUserUploaded && !itemToDelete.backendHighlightId && !itemToDelete.backendId) {
      addDeletedHighlightId(titleToDelete);
    }

    if (itemToDelete.backendHighlightId) {
      fetch(`/api/highlights/${itemToDelete.backendHighlightId}`, { method: "DELETE" }).catch(() => {});
    }
    if (itemToDelete.backendId && remainingWithSameVideo.length === 0) {
      fetch(`/api/videos/${itemToDelete.backendId}`, { method: "DELETE" }).catch(() => {});
    }

    setHighlightsList(prev => {
      const updated = prev.filter(h => !matchesDeleted(h));
      saveHighlightsToStorage(updated);
      return updated;
    });

    setMediaVaultList(prev => {
      const updated = prev.filter(m => !matchesDeleted(m));
      saveMediaVaultToStorage(updated);
      return updated;
    });

    setSavedProjectsList(prev => {
      const updated = prev.filter(p => !matchesDeleted(p));
      saveSavedProjectsToStorage(updated);
      return updated;
    });

    // Clear uploadedVideo & editorVideo if they match the deleted item or deleted video
    const matchesVideoState = (v) => {
      if (!v) return false;
      if (idToDelete && String(v.id) === String(idToDelete)) return true;
      if (itemToDelete.backendHighlightId && v.backendHighlightId === itemToDelete.backendHighlightId) return true;
      if (remainingWithSameVideo.length === 0) {
        if (itemToDelete.backendId && v.backendId && String(v.backendId) === String(itemToDelete.backendId)) return true;
        if (itemToDelete.videoUrl && (v.url === itemToDelete.videoUrl || v.videoUrl === itemToDelete.videoUrl)) return true;
      }
      if (v.name === titleToDelete || v.title === titleToDelete) return true;
      return false;
    };

    if (matchesVideoState(uploadedVideo)) {
      setUploadedVideo(null);
      saveUploadedVideoMeta(null);
    }
    if (matchesVideoState(editorVideo)) {
      setEditorVideo(null);
    }

    handleAddHighlightNotification(`🗑️ Deleted highlight: ${titleToDelete || "Highlight"}`);
  };

  // Called when user clicks "Edit Reel" from Highlights, Upload, or Dashboard
  const handleOpenInEditor = (item) => {
    const nextEditorVideo = {
      id: item.id,
      backendHighlightId: item.backendHighlightId || null,
      backendId: item.backendId || null,
      url: item.videoUrl || item.url,
      name: item.title || item.name,
      sport: item.sport,
      mode: item.mode || "ai",
      matchDetails: item.matchDetails || null,
      voiceTranscript: item.voiceTranscript || "",
      file: item.rawFile || item.file || null,
      edits: item.edits || null,
      events: item.events || []
    };
    setEditorVideo(nextEditorVideo);
    setUploadedVideo(nextEditorVideo);
    navigateToPage("clipeditor");
  };

  return (
    <div className="app-shell">
      {/* ── SIDEBAR ── */}
      <aside className="sidebar">
        {/* Logo */}
        <div className="sidebar-logo" onClick={() => setPage("dashboard")}>
          <LogoIcon size={34} />
          <div className="sidebar-logo-text">
            <span className="sidebar-logo-title">AI Sports</span>
            <span className="sidebar-logo-subtitle">Highlight Generator</span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="sidebar-nav">
          {navItems.map(item => {
            const isActive = page === item.id;
            return (
              <button
                key={item.id}
                className={`nav-item-btn ${isActive ? "active" : ""}`}
                onClick={() => {
                  if (item.id === "clipeditor" && page !== "clipeditor") {
                    setEditorVideo(null);
                  }
                  if (item.id === "upload") {
                    setUploadInitialMode("ai");
                  }
                  setPage(item.id);
                }}
              >
                <span className="nav-icon">{item.icon(isActive)}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Logout Link */}
        <div className="sidebar-bottom">
          <button className="logout-nav-btn" onClick={() => setLogoutPopup(true)}>
            <span className="nav-icon">
              <LogoutIcon size={19} color="#64748b" />
            </span>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* ── MAIN AREA ── */}
      <div className="main-area">
        {/* Top Header */}
        <header className="topbar">
          <div className="topbar-left">
            {page === "clipeditor" ? (
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <button
                  className="topbar-back-btn"
                  onClick={() => setPage("dashboard")}
                  title="Back to Dashboard"
                >
                  ←
                </button>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)" }}>
                    Video Editor
                  </h2>
                  <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                    Edit your highlights, add commentary and create professional reels.
                  </p>
                </div>
              </div>
            ) : page === "dashboard" ? (
              <div className="topbar-title-block">
                <span className="topbar-title">Dashboard</span>
                <span className="topbar-breadcrumb">Home &gt; Dashboard</span>
              </div>
            ) : page === "upload" ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <UploadIcon size={22} color="#2563eb" />
                <span className="topbar-title">Upload</span>
              </div>
            ) : page === "highlights" ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="topbar-hamburger">☰</span>
                <span className="topbar-title">Highlights</span>
              </div>
            ) : page === "analytics" ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="topbar-hamburger">☰</span>
                <span className="topbar-title">Analytics</span>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="topbar-hamburger">☰</span>
                <span className="topbar-title">Settings</span>
              </div>
            )}
          </div>

          <div className="topbar-right">
            {/* AI Engine Status Badge */}
            <div className="ai-status-pill">
              <span className="ai-status-dot" />
              <span>AI Engine Online</span>
            </div>

            {/* Notification Bell Button */}
            <div style={{ position: "relative" }}>
              <button
                className="notif-btn"
                onClick={() => setNotifOpen(!notifOpen)}
                title="Notifications"
              >
                <BellIcon size={19} color="#64748b" />
                {unreadCount > 0 && (
                  <span className="notif-badge-pill">{unreadCount}</span>
                )}
              </button>

              {/* Notifications Popover */}
              {notifOpen && (
                <div className="notif-popover">
                  <div className="notif-popover-header">
                    <span>Notifications</span>
                    <button
                      onClick={handleMarkAllRead}
                      style={{ background: "none", border: "none", color: "#2563eb", fontSize: 12, cursor: "pointer", fontWeight: 600 }}
                    >
                      Mark all read
                    </button>
                  </div>
                  <div>
                    {notifications.map(n => (
                      <div
                        key={n.id}
                        className={`notif-item-row ${!n.read ? "notif-item-unread" : ""}`}
                        onClick={() => {
                          setNotifications(prev => prev.map(item => item.id === n.id ? { ...item, read: true } : item));
                        }}
                      >
                        <span style={{ fontSize: 18 }}>{n.icon}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: n.read ? 500 : 700, color: "var(--text-primary)" }}>
                            {n.text}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                            {n.time}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Badge */}
            <div
              className="user-profile-badge"
              onClick={() => setProfileOpen(true)}
              title={`${user.name} (${user.email})`}
            >
              <div className="user-avatar-circle">
                {user.name?.[0]?.toUpperCase() || "D"}
              </div>
              <span className="user-profile-name">{user.name || "Dhanu"}</span>
              <span className="user-profile-chevron">▼</span>
            </div>
          </div>
        </header>

        {/* ── MAIN PAGE ROUTE CONTENT ── */}
        <main style={{ flex: 1 }}>
          {page === "dashboard" && (
            <Dashboard
              setPage={setPage}
              onAddNotification={handleAddHighlightNotification}
              uploadedVideo={uploadedVideo}
              highlightsList={highlightsList}
              notifications={notifications}
              onExportHighlight={handleExportHighlight}
              onEditReel={handleOpenInEditor}
              onUpdateHighlight={handleSaveEditedReel}
            />
          )}

          {page === "upload" && (
            <Upload
              onAddNotification={handleAddHighlightNotification}
              setPage={setPage}
              uploadedVideo={uploadedVideo}
              setUploadedVideo={setUploadedVideo}
              onSaveNewHighlight={handleSaveNewHighlight}
              onOpenInEditor={handleOpenInEditor}
              initialMode={uploadInitialMode}
            />
          )}

          {page === "highlights" && (
            <Highlights
              highlightsList={highlightsList}
              uploadedVideo={uploadedVideo}
              onEditReel={handleOpenInEditor}
              onExportHighlight={handleExportHighlight}
              onDeleteHighlight={handleDeleteHighlight}
              onUpdateHighlight={handleSaveEditedReel}
              onStartManualHighlight={() => {
                setUploadInitialMode("manual");
                setPage("upload");
              }}
            />
          )}

          {page === "clipeditor" && (
            <ClipEditor
              uploadedVideo={editorVideo}
              setUploadedVideo={setEditorVideo}
              savedProjectsList={savedProjectsList}
              highlightsList={highlightsList}
              onSaveEditedReel={handleSaveEditedReel}
              onSaveNewHighlight={handleSaveNewHighlight}
              setPage={setPage}
            />
          )}

          {page === "analytics" && (
            <Analytics
              highlightsList={highlightsList}
              uploadedVideo={uploadedVideo}
            />
          )}

          {page === "settings" && <Settings user={user} onLogout={() => setLogoutPopup(true)} />}
        </main>
      </div>

      {/* Profile Modal */}
      {profileOpen && (
        <div className="modal-overlay" onClick={() => setProfileOpen(false)}>
          <div
            className="modal-content-card"
            style={{ maxWidth: 440, textAlign: "center" }}
            onClick={e => e.stopPropagation()}
          >
            <button className="modal-close-btn" onClick={() => setProfileOpen(false)}>✕</button>

            <div style={{
              width: 76,
              height: 76,
              borderRadius: "50%",
              background: "#2563eb",
              color: "#ffffff",
              fontSize: 32,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
              boxShadow: "0 6px 18px rgba(37, 99, 235, 0.3)"
            }}>
              {user.name?.[0]?.toUpperCase() || "D"}
            </div>

            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>{user.name}</h2>
            <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 20 }}>{user.email}</p>

            <div style={{
              background: "#f8fafc",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: "16px 18px",
              marginBottom: 20,
              textAlign: "left"
            }}>
              {[
                { label: "Studio Membership", value: user.plan },
                { label: "Account Email", value: user.email },
                { label: "AI Engine Tier", value: "Enterprise High-Speed" },
              ].map(item => (
                <div
                  key={item.label}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "8px 0",
                    borderBottom: "1px solid var(--border-subtle)",
                    fontSize: 13
                  }}
                >
                  <span style={{ color: "var(--text-muted)" }}>{item.label}</span>
                  <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{item.value}</span>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                className="btn-secondary"
                style={{ flex: 1, padding: "12px", color: "#ef4444", borderColor: "#fecaca" }}
                onClick={() => {
                  setProfileOpen(false);
                  setLogoutPopup(true);
                }}
              >
                Sign Out
              </button>
              <button
                className="btn-primary"
                style={{ flex: 1, padding: "12px" }}
                onClick={() => setProfileOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {logoutPopup && (
        <div className="modal-overlay" onClick={() => setLogoutPopup(false)}>
          <div
            className="modal-content-card"
            style={{ maxWidth: 380, textAlign: "center" }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: "#2563eb",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
              boxShadow: "0 6px 18px rgba(37, 99, 235, 0.3)",
              border: "3px solid #dbeafe"
            }}>
              <LogoutIcon size={28} color="#ffffff" />
            </div>
            <h3 style={{ fontSize: 19, fontWeight: 800, color: "var(--text-primary)", marginBottom: 8 }}>
              Sign Out?
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: 13.5, marginBottom: 24, lineHeight: 1.5 }}>
              Are you sure you want to end your current session in AI Sports Highlight Generator?
            </p>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn-secondary"
                style={{ flex: 1, padding: 11 }}
                onClick={() => setLogoutPopup(false)}
              >
                Cancel
              </button>
              <button
                style={{
                  flex: 1,
                  background: "#ef4444",
                  color: "#fff",
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  padding: 11,
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer"
                }}
                onClick={handleLogout}
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close notif on overlay click */}
      {notifOpen && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 45 }}
          onClick={() => setNotifOpen(false)}
        />
      )}
    </div>
  );
}
