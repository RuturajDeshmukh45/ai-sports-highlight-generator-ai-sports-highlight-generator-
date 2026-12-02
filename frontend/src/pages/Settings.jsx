import { useState } from "react";
import { SettingsIcon } from "../components/Icons";

export default function Settings({ user, onLogout }) {
  const [notifications, setNotifications] = useState(true);
  const [autoProcess, setAutoProcess] = useState(true);
  const [quality, setQuality] = useState("hd");
  const [language, setLanguage] = useState("en");
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const Toggle = ({ value, onChange }) => (
    <div
      onClick={() => onChange(!value)}
      style={{
        width: 44,
        height: 24,
        borderRadius: 99,
        cursor: "pointer",
        transition: "all 0.2s ease",
        background: value ? "#2563eb" : "#cbd5e1",
        position: "relative",
        flexShrink: 0
      }}
    >
      <div style={{
        position: "absolute",
        top: 2,
        left: value ? 22 : 2,
        width: 20,
        height: 20,
        borderRadius: "50%",
        background: "#ffffff",
        transition: "left 0.2s ease",
        boxShadow: "0 1px 3px rgba(0,0,0,0.2)"
      }} />
    </div>
  );

  return (
    <div className="page-container">
      {/* Banner */}
      <div style={{
        background: "#ffffff",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)",
        padding: "24px 28px",
        marginBottom: 24,
        display: "flex",
        alignItems: "center",
        gap: 16,
        boxShadow: "var(--shadow-card)"
      }}>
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
          <SettingsIcon size={26} color="#2563eb" />
        </div>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
            Studio Preferences & Account
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 13.5 }}>
            Configure video codecs, notification alerts, commentary locales, and team access.
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 680, display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Account Profile Card */}
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "24px",
          boxShadow: "var(--shadow-card)"
        }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, marginBottom: 18, color: "var(--text-primary)" }}>
            Account Profile
          </h2>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <div style={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                background: "#2563eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 22,
                fontWeight: 800,
                color: "#ffffff"
              }}>
                {user?.name?.[0]?.toUpperCase() || "D"}
              </div>

              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>
                  {user?.name || "Dhanu"}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{user?.email || "dhanu@sportsai.io"}</div>
                <span style={{
                  display: "inline-block",
                  background: "#eff6ff",
                  color: "#2563eb",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 99,
                  marginTop: 6
                }}>
                  ⭐ {user?.plan || "Pro Studio"} Member
                </span>
              </div>
            </div>

            {onLogout && (
              <button
                className="btn-secondary"
                style={{
                  color: "#ef4444",
                  borderColor: "#fecaca",
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 6
                }}
                onClick={onLogout}
              >
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>

        {/* Engine Preferences */}
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "24px",
          boxShadow: "var(--shadow-card)"
        }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, marginBottom: 16, color: "var(--text-primary)" }}>
            Engine Settings & Automation
          </h2>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 14, borderBottom: "1px solid var(--border-subtle)" }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                  Real-time Push Notifications
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  Receive desktop alert as soon as highlights are processed and rendered
                </div>
              </div>
              <Toggle value={notifications} onChange={setNotifications} />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 14, borderBottom: "1px solid var(--border-subtle)" }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                  Automatic YOLO Event Detection
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  Automatically initiate frame detection immediately upon drag-and-drop
                </div>
              </div>
              <Toggle value={autoProcess} onChange={setAutoProcess} />
            </div>

            {/* Quality Select */}
            <div style={{ paddingBottom: 14, borderBottom: "1px solid var(--border-subtle)" }}>
              <label style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", display: "block", marginBottom: 6 }}>
                Default Render Resolution
              </label>
              <select
                value={quality}
                onChange={e => setQuality(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border)",
                  background: "#ffffff",
                  fontSize: 13,
                  color: "var(--text-primary)"
                }}
              >
                <option value="4k">4K Ultra HD (3840x2160 @ 60fps)</option>
                <option value="hd">1080p Full HD (1920x1080 @ 60fps) — Recommended</option>
                <option value="sd">720p HD (1280x720 @ 30fps)</option>
              </select>
            </div>

            {/* Language Select */}
            <div>
              <label style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", display: "block", marginBottom: 6 }}>
                AI Commentary Voice Language
              </label>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border)",
                  background: "#ffffff",
                  fontSize: 13,
                  color: "var(--text-primary)"
                }}
              >
                <option value="en">English (Broadcast Accent)</option>
                <option value="hi">Hindi (Sports Desk)</option>
                <option value="es">Spanish (Relator Deportivo)</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end", gap: 12 }}>
            <button className="btn-primary" onClick={handleSave}>
              {saved ? "✓ Saved!" : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
