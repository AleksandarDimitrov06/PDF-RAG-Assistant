import { useState } from "react";

const API = "/api";

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch(`${API}/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || `Request failed (${response.status}).`);
      }

      onAuthenticated(result.access_token);
    } catch (err) {
      setError(err.message || "Could not authenticate.");
    } finally {
      setBusy(false);
    }
  }

  const registering = mode === "register";

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>PDF Assistant</h1>
        <p>{registering ? "Create your account" : "Sign in to continue"}</p>

        <label htmlFor="auth-email">Email</label>
        <input
          id="auth-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="auth-password">Password</label>
        <input
          id="auth-password"
          type="password"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={registering ? 12 : undefined}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />

        {error && <p className="error" role="alert">{error}</p>}

        <button className="btn auth-submit" type="submit" disabled={busy}>
          {busy ? "Please wait…" : registering ? "Create account" : "Sign in"}
        </button>

        <button
          className="link-btn auth-switch"
          type="button"
          onClick={() => {
            setMode(registering ? "login" : "register");
            setError("");
          }}
        >
          {registering ? "Already have an account? Sign in" : "Need an account? Register"}
        </button>
      </form>
    </main>
  );
}