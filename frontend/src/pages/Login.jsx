import React, { useState } from "react";

// Verified high-resolution sports imagery matching the screenshot
const CRICKET_IMG = "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=800&q=80";
const SOCCER_IMG = "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=800&q=80";
const BASKETBALL_IMG = "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80";
const STADIUM_IMG = "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=800&q=80";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [message, setMessage] = useState("");

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    await new Promise((r) => setTimeout(r, 500));
    setLoading(false);
    onLogin({
      name: name.trim() || (email ? email.split("@")[0] : "Dhanu"),
      email: email.trim() || "user@sportsai.io",
      plan: "Pro Studio"
    });
  };

  const handleForgotPassword = () => {
    setMessage("Password reset link has been dispatched to your email!");
    setTimeout(() => setMessage(""), 4000);
  };

  return (
    <div className="login-page-root">
      {/* ── TOP NAVIGATION ── */}
      <header className="login-topbar">
        <div className="login-brand">
          <div className="login-brand-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
              <path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.29-6.86a1 1 0 0 0 0-1.68L9.54 4.3a1 1 0 0 0-1.54.84z" />
            </svg>
          </div>
          <div className="login-brand-text">
            <span className="brand-accent">AI</span>
            <span className="brand-name">Sports Highlights</span>
          </div>
        </div>

        <div className="login-top-tagline">
          <span>Capture</span>
          <span className="tag-dot">•</span>
          <span>Analyze</span>
          <span className="tag-dot">•</span>
          <span>Share</span>
        </div>
      </header>

      {/* ── BACKGROUND COLLAGE (Right-Hand Diagonal Slices) ── */}
      <div className="bg-sports-slices" aria-hidden="true">
        <div className="slice-item slice-1">
          <img src={CRICKET_IMG} alt="" />
        </div>
        <div className="slice-item slice-2">
          <img src={SOCCER_IMG} alt="" />
        </div>
        <div className="slice-item slice-3">
          <img src={BASKETBALL_IMG} alt="" />
        </div>
        <div className="slice-item slice-4">
          <img src={STADIUM_IMG} alt="" />
        </div>
        <div className="slice-vignette-overlay" />
      </div>

      {/* ── AMBIENT GLOW LIGHTS ── */}
      <div className="glow-sphere glow-blue" />
      <div className="glow-sphere glow-purple" />

      {/* ── MAIN CONTENT (2 Columns) ── */}
      <main className="login-main-container">
        {/* LEFT COLUMN: Hero text, features, floating 3D showcase cards, script */}
        <div className="hero-left-section">
          {/* Badge Pill */}
          <div className="hero-badge-pill">
            <span className="badge-spark">✦</span>
            <span>AI-Powered Sports Highlights</span>
          </div>

          {/* Headline */}
          <h1 className="hero-title">
            Turn Every Game
            <br />
            Into a <span className="gradient-highlight-text">Highlight</span>
          </h1>

          {/* Subtitle */}
          <p className="hero-description">
            Automatically detect key moments, create professional highlights, and relive the best moments — powered by AI.
          </p>

          {/* 3 Feature Pills */}
          <div className="hero-features-row">
            <div className="feature-pill-card">
              <div className="feature-pill-icon icon-blue">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                </svg>
              </div>
              <div className="feature-pill-text">
                <div className="feature-pill-title">Smart Detection</div>
                <div className="feature-pill-sub">Find key moments instantly</div>
              </div>
            </div>

            <div className="feature-pill-card">
              <div className="feature-pill-icon icon-teal">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </div>
              <div className="feature-pill-text">
                <div className="feature-pill-title">Auto Editing</div>
                <div className="feature-pill-sub">Create highlights in seconds</div>
              </div>
            </div>

            <div className="feature-pill-card">
              <div className="feature-pill-icon icon-purple">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92c0-1.61-1.31-2.92-2.92-2.92z" />
                </svg>
              </div>
              <div className="feature-pill-text">
                <div className="feature-pill-title">Easy Sharing</div>
                <div className="feature-pill-sub">Share with your fans & friends</div>
              </div>
            </div>
          </div>

          {/* 3 Floating Highlights Showcase Cards */}
          <div className="showcase-cards-wrapper">
            {/* Left Card: Football */}
            <div className="showcase-card card-left">
              <img src={SOCCER_IMG} alt="Soccer Highlight" />
              <div className="card-badge-duration">0:18</div>
            </div>

            {/* Center Focal Card: Cricket */}
            <div className="showcase-card card-center">
              <img src={CRICKET_IMG} alt="Cricket Highlight" />
              <div className="card-badge-top">
                <span>🔥</span> Top Moment
              </div>
              <div className="card-play-center">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="white">
                  <path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.29-6.86a1 1 0 0 0 0-1.68L9.54 4.3a1 1 0 0 0-1.54.84z" />
                </svg>
              </div>
              <div className="card-badge-duration">0:24</div>
            </div>

            {/* Right Card: Basketball */}
            <div className="showcase-card card-right">
              <img src={BASKETBALL_IMG} alt="Basketball Highlight" />
              <div className="card-badge-duration">0:22</div>
            </div>
          </div>

          {/* Handwritten Calligraphy Quote */}
          <div className="handwritten-story-quote">
            <div className="quote-text">
              More than just a game...
              <br />
              It's a story.
            </div>
            <svg className="quote-underline-swoosh" viewBox="0 0 220 18" fill="none">
              <path d="M2 13C50 3 130 5 218 8C160 14 80 16 35 16" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* RIGHT COLUMN: Elevated Glassmorphism Sign-In Card */}
        <div className="login-card-wrapper">
          <div className="login-glass-card">
            {/* Card Brand Header */}
            <div className="card-header-block">
              <div className="card-brand-icon">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="white">
                  <path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.29-6.86a1 1 0 0 0 0-1.68L9.54 4.3a1 1 0 0 0-1.54.84z" />
                </svg>
              </div>
              <h2 className="card-brand-title">AI Sports Highlights</h2>
              <p className="card-brand-sub">Welcome back! Please sign in to continue.</p>
            </div>

            {/* Segmented Control: Sign In / Create Account */}
            <div className="segmented-tab-switch">
              <button
                type="button"
                className={`tab-btn ${mode === "login" ? "active" : ""}`}
                onClick={() => setMode("login")}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`tab-btn ${mode === "register" ? "active" : ""}`}
                onClick={() => setMode("register")}
              >
                Create Account
              </button>
            </div>

            {/* Notice Message Toast */}
            {message && (
              <div className="login-toast-msg">
                {message}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="login-form-inner">
              {mode === "register" && (
                <div className="form-field-group">
                  <label className="form-field-label">Full Name</label>
                  <div className="input-with-icon">
                    <span className="input-icon">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      className="login-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Email Field */}
              <div className="form-field-group">
                <label className="form-field-label">Email Address</label>
                <div className="input-with-icon">
                  <span className="input-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </span>
                  <input
                    type="email"
                    className="login-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="form-field-group">
                <div className="password-label-row">
                  <label className="form-field-label">Password</label>
                  <button
                    type="button"
                    className="forgot-pass-link"
                    onClick={handleForgotPassword}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="input-with-icon">
                  <span className="input-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    type={showPass ? "text" : "password"}
                    className="login-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="toggle-pass-btn"
                    onClick={() => setShowPass(!showPass)}
                    title={showPass ? "Hide password" : "Show password"}
                  >
                    {showPass ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="gradient-submit-btn"
                disabled={loading}
              >
                {loading ? (
                  <span>Authenticating...</span>
                ) : (
                  <>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                    <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
                  </>
                )}
              </button>
            </form>

            {/* Bottom Toggle Link */}
            <div className="login-bottom-link">
              {mode === "login" ? (
                <span>
                  New here?{" "}
                  <button
                    type="button"
                    className="switch-mode-link"
                    onClick={() => setMode("register")}
                  >
                    Create an account
                  </button>
                </span>
              ) : (
                <span>
                  Already have an account?{" "}
                  <button
                    type="button"
                    className="switch-mode-link"
                    onClick={() => setMode("login")}
                  >
                    Sign in
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
