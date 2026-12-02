import { formatSecondsToMMSS } from "./highlightHelpers";

let whisperPipelinePromise = null;
const activeTranscriptions = new Map();

async function getWhisperTranscriber(onProgress) {
  if (!whisperPipelinePromise) {
    whisperPipelinePromise = (async () => {
      if (onProgress) onProgress("Loading speech-to-text model (first time only)...");
      let transformersMod = null;
      const cdnUrls = [
        "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js",
        "https://esm.sh/@huggingface/transformers@3.4.0"
      ];

      let lastErr = null;
      for (const url of cdnUrls) {
        try {
          transformersMod = await import(/* @vite-ignore */ url);
          if (transformersMod?.pipeline) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!transformersMod?.pipeline) {
        throw lastErr || new Error("Speech recognition model could not be loaded.");
      }

      const { pipeline, env } = transformersMod;
      if (env) {
        env.allowLocalModels = false;
      }

      return pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
        dtype: "q8",
        device: "wasm"
      });
    })().catch((err) => {
      whisperPipelinePromise = null;
      throw err;
    });
  }
  return whisperPipelinePromise;
}

async function decodeVideoTo16kMono({ file = null, videoUrl = "", onProgress }) {
  if (onProgress) onProgress("Extracting audio track from video...");

  let arrayBuffer = null;
  if (file instanceof Blob) {
    arrayBuffer = await file.arrayBuffer();
  } else if (videoUrl) {
    const res = await fetch(videoUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch video audio (${res.status})`);
    }
    arrayBuffer = await res.arrayBuffer();
  } else {
    throw new Error("No video source provided for voice extraction.");
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Web Audio API is not supported in this browser.");
  }

  const audioCtx = new AudioCtx();
  let decodedBuffer = null;
  try {
    decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    audioCtx.close().catch(() => {});
  }

  if (!decodedBuffer || !decodedBuffer.duration || decodedBuffer.duration <= 0) {
    return { audioData: null, durationSeconds: 0, hasAudio: false };
  }

  const targetRate = 16000;
  const targetLen = Math.max(1, Math.ceil(decodedBuffer.duration * targetRate));
  const offlineCtx = new OfflineAudioContext(1, targetLen, targetRate);
  const src = offlineCtx.createBufferSource();
  src.buffer = decodedBuffer;
  src.connect(offlineCtx.destination);
  src.start(0);
  const rendered = await offlineCtx.startRendering();
  const audioData = rendered.getChannelData(0);

  // Check if audio is essentially silent
  let sumSq = 0;
  let peak = 0;
  const step = Math.max(1, Math.floor(audioData.length / 40000));
  let count = 0;
  for (let i = 0; i < audioData.length; i += step) {
    const v = Math.abs(audioData[i]);
    if (v > peak) peak = v;
    sumSq += v * v;
    count++;
  }
  const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;

  return {
    audioData,
    durationSeconds: decodedBuffer.duration,
    hasAudio: peak > 0.005 && rms > 0.0008
  };
}

function detectVoiceActivityWindows(audioData, sampleRate = 16000, maxWindows = 6) {
  if (!audioData || audioData.length === 0) return [];
  const winSize = sampleRate * 2; // 2-second windows
  const scores = [];
  for (let start = 0; start < audioData.length; start += winSize) {
    const end = Math.min(audioData.length, start + winSize);
    let sq = 0;
    for (let i = start; i < end; i += 8) {
      sq += audioData[i] * audioData[i];
    }
    const rms = Math.sqrt(sq / Math.max(1, Math.floor((end - start) / 8)));
    scores.push({ seconds: start / sampleRate, rms });
  }
  return scores
    .filter((s) => s.rms > 0.01)
    .sort((a, b) => b.rms - a.rms)
    .slice(0, maxWindows)
    .sort((a, b) => a.seconds - b.seconds)
    .map((s, idx) => ({
      id: `voice_peak_${Date.now()}_${idx}`,
      time: formatSecondsToMMSS(s.seconds),
      seconds: parseFloat(s.seconds.toFixed(1)),
      tag: "Audio",
      label: `Voice/Audio activity at ${formatSecondsToMMSS(s.seconds)}`,
      source: "voice"
    }));
}

/**
 * Extracts the spoken voice from an uploaded video and converts it into text
 * with timestamped segments. Deduplicates concurrent calls for the same key.
 */
export async function transcribeVideoVoice({
  key = "",
  file = null,
  videoUrl = "",
  onProgress = null
}) {
  const dedupeKey = key || videoUrl || (file ? `${file.name}:${file.size}` : "");
  if (dedupeKey && activeTranscriptions.has(dedupeKey)) {
    return activeTranscriptions.get(dedupeKey);
  }

  const job = (async () => {
    let decoded = null;
    try {
      decoded = await decodeVideoTo16kMono({ file, videoUrl, onProgress });
    } catch (decodeErr) {
      return {
        success: false,
        hasAudio: false,
        durationSeconds: 0,
        transcript: "No spoken audio track found in this video.",
        segments: [],
        error: decodeErr.message
      };
    }

    if (!decoded.hasAudio || !decoded.audioData) {
      return {
        success: true,
        hasAudio: false,
        durationSeconds: decoded.durationSeconds,
        transcript: "No spoken voice detected in this video (silent audio track).",
        segments: []
      };
    }

    try {
      const transcriber = await getWhisperTranscriber(onProgress);
      if (onProgress) onProgress("Transcribing video voice to text...");

      const result = await transcriber(decoded.audioData, {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true
      });

      const fullText = String(result?.text || "").trim();
      const rawChunks = Array.isArray(result?.chunks) ? result.chunks : [];

      const segments = rawChunks
        .filter((c) => c?.text && c.text.trim())
        .map((c, idx) => {
          const startSec = Number.isFinite(c.timestamp?.[0]) ? c.timestamp[0] : idx * 5;
          const endSec = Number.isFinite(c.timestamp?.[1]) ? c.timestamp[1] : Math.min(decoded.durationSeconds, startSec + 5);
          return {
            id: `voice_${Date.now()}_${idx}`,
            time: formatSecondsToMMSS(startSec),
            endTime: formatSecondsToMMSS(endSec),
            seconds: parseFloat(startSec.toFixed(1)),
            endSeconds: parseFloat(endSec.toFixed(1)),
            tag: "Voice",
            label: c.text.trim(),
            source: "voice"
          };
        });

      // Fallback single segment if fullText exists without chunks
      if (segments.length === 0 && fullText) {
        segments.push({
          id: `voice_${Date.now()}_0`,
          time: "00:00",
          endTime: formatSecondsToMMSS(decoded.durationSeconds),
          seconds: 0,
          endSeconds: parseFloat(decoded.durationSeconds.toFixed(1)),
          tag: "Voice",
          label: fullText,
          source: "voice"
        });
      }

      return {
        success: true,
        hasAudio: true,
        durationSeconds: decoded.durationSeconds,
        transcript: fullText || "No clear spoken words detected in the video audio.",
        segments
      };
    } catch (sttErr) {
      const fallbackPeaks = detectVoiceActivityWindows(decoded.audioData);
      return {
        success: false,
        hasAudio: true,
        durationSeconds: decoded.durationSeconds,
        transcript: "Could not load offline speech model to transcribe audio. Click Transcribe Voice when online.",
        segments: fallbackPeaks,
        error: sttErr.message
      };
    }
  })().finally(() => {
    if (dedupeKey) activeTranscriptions.delete(dedupeKey);
  });

  if (dedupeKey) activeTranscriptions.set(dedupeKey, job);
  return job;
}
