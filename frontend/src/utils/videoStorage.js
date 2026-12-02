// Robust Video & Highlights Storage (IndexedDB + LocalStorage)
// Guarantees persistence of uploaded videos and exported reels across page refreshes

const DB_NAME = "SportsHighlightStorage";
const DB_VERSION = 1;
const STORE_NAME = "video_blobs";

// ── 1. IndexedDB Helper ──
function openDB() {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return resolve(null);
    }
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = (err) => {
        console.warn("IndexedDB open error:", err);
        resolve(null);
      };
    } catch (err) {
      resolve(null);
    }
  });
}

/**
 * Stores a video File or Blob in IndexedDB
 */
export async function saveVideoBlobToDB(id, fileOrBlob, name = "video.mp4") {
  if (!fileOrBlob) return false;
  try {
    const db = await openDB();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put({
        id: String(id),
        blob: fileOrBlob,
        name: name,
        updatedAt: Date.now()
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) {
    return false;
  }
}

/**
 * Retrieves a video File/Blob by ID from IndexedDB
 */
export async function getVideoBlobFromDB(id) {
  if (!id) return null;
  try {
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(String(id));
      req.onsuccess = () => resolve(req.result?.blob || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

/**
 * Retrieves the latest stored video blob from IndexedDB
 */
export async function getLatestVideoBlobFromDB() {
  try {
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        if (list.length === 0) return resolve(null);
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list[0]);
      };
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

/**
 * Retrieves all stored video blobs from IndexedDB
 */
export async function getAllVideoBlobsFromDB() {
  try {
    const db = await openDB();
    if (!db) return [];
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch (e) {
    return [];
  }
}

// ── 2. LocalStorage Highlight Metadata Helpers ──

const HIGHLIGHTS_KEY = "sports_ai_highlights_v2";
const UPLOADED_META_KEY = "sports_ai_uploaded_video_v2";
const SAVED_PROJECTS_KEY = "sports_ai_saved_projects_v2";
const MEDIA_VAULT_KEY = "sports_ai_media_vault_v2";
const DELETED_IDS_KEY = "sports_ai_deleted_ids_v2";

/**
 * Clean highlight items to be strictly JSON serializable (strip raw file objects)
 */
function cleanForStorage(items) {
  if (!Array.isArray(items)) return [];
  return items.map(item => ({
    ...item,
    rawFile: null // File cannot be serialized; stored in IndexedDB
  }));
}

export function getDeletedHighlightIds() {
  try {
    const raw = localStorage.getItem(DELETED_IDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function addDeletedHighlightId(idOrTitle) {
  try {
    if (!idOrTitle) return;
    const list = getDeletedHighlightIds();
    const str = String(idOrTitle);
    if (!list.includes(str)) {
      list.push(str);
      localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(list));
    }
  } catch (e) {}
}

export function removeDeletedHighlightId(idOrTitle) {
  try {
    if (!idOrTitle) return;
    const str = String(idOrTitle);
    const list = getDeletedHighlightIds().filter((item) => item !== str);
    localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(list));
  } catch (e) {}
}

export function isHighlightDeleted(id, title) {
  try {
    const list = getDeletedHighlightIds();
    if (id && list.includes(String(id))) return true;
    if (title && list.includes(String(title))) return true;
    return false;
  } catch (e) {
    return false;
  }
}

export function saveHighlightsToStorage(list) {
  try {
    if (!Array.isArray(list)) return;
    localStorage.setItem(HIGHLIGHTS_KEY, JSON.stringify(cleanForStorage(list)));
  } catch (e) {
    console.warn("Storage save error:", e);
  }
}

export function loadHighlightsFromStorage(defaultList = []) {
  try {
    const raw = localStorage.getItem(HIGHLIGHTS_KEY);
    const deletedList = getDeletedHighlightIds();
    const isNotDeleted = item => !deletedList.includes(String(item.id)) && !deletedList.includes(String(item.title));

    if (!raw) {
      return defaultList.filter(isNotDeleted);
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return defaultList.filter(isNotDeleted);
    }
    return parsed.filter(isNotDeleted);
  } catch (e) {
    return defaultList;
  }
}

export function saveMediaVaultToStorage(list) {
  try {
    if (!Array.isArray(list)) return;
    localStorage.setItem(MEDIA_VAULT_KEY, JSON.stringify(cleanForStorage(list)));
  } catch (e) {}
}

export function loadMediaVaultFromStorage(defaultList = []) {
  try {
    const raw = localStorage.getItem(MEDIA_VAULT_KEY);
    if (!raw) return defaultList;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return defaultList;
    return parsed;
  } catch (e) {
    return defaultList;
  }
}

export function saveSavedProjectsToStorage(list) {
  try {
    if (!Array.isArray(list)) return;
    localStorage.setItem(SAVED_PROJECTS_KEY, JSON.stringify(cleanForStorage(list)));
  } catch (e) {}
}

export function loadSavedProjectsFromStorage() {
  try {
    const raw = localStorage.getItem(SAVED_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

export function saveUploadedVideoMeta(meta) {
  try {
    if (!meta) {
      localStorage.removeItem(UPLOADED_META_KEY);
      return;
    }
    const clean = {
      ...meta,
      file: null
    };
    localStorage.setItem(UPLOADED_META_KEY, JSON.stringify(clean));
  } catch (e) {}
}

export function loadUploadedVideoMeta() {
  try {
    const raw = localStorage.getItem(UPLOADED_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}
