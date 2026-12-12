import { useEffect, useState } from "react";
import { adminLogin, adminSetup, adminStatus, type AdminStatus } from "../cloud";

// Login for the public site's admin view: password plus a 6-digit authenticator code.
// The first visit sets it up: the secret is made in this browser and saved on the server once.

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => B32[b & 31]).join("");

export function AdminLogin({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { adminStatus().then(setStatus, () => setStatus({ configured: false, authed: false })); }, []);

  if (!status) return <main className="page admin"><p className="loading">Checking access...</p></main>;
  if (!status.configured) return <Setup onBack={onBack} onDone={onDone} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await adminLogin(password, code); onDone(); }
    catch (err) { setError((err as Error).message); setCode(""); }
    finally { setBusy(false); }
  };

  return (
    <main className="page admin admin-login">
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>Password
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <label>Authenticator code
          <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="123456"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
        </label>
        {error && <p role="alert" className="admin-error">{error}</p>}
        <div className="admin-actions">
          <button className="btn primary" disabled={busy}>{busy ? "Checking..." : "Sign in"}</button>
          <button type="button" className="btn" onClick={onBack}>Back to the game</button>
        </div>
      </form>
    </main>
  );
}

function Setup({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [secret] = useState(newSecret);
  const [qr, setQr] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uri = `otpauth://totp/The%20Sixth%20Degree:admin?secret=${secret}&issuer=The%20Sixth%20Degree`;
  useEffect(() => { import("qrcode").then((m) => m.toDataURL(uri, { margin: 1, width: 200 })).then(setQr, () => setQr(null)); }, [uri]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== again) { setError("The two passwords don't match"); return; }
    setBusy(true); setError(null);
    try { await adminSetup(password, secret, code); onDone(); }
    catch (err) { setError((err as Error).message); setCode(""); }
    finally { setBusy(false); }
  };

  return (
    <main className="page admin admin-login">
      <h1>Set up admin sign-in</h1>
      <p className="admin-note">One time only. Once it's done, this page asks for your password and code.</p>
      <form onSubmit={submit}>
        <div className="admin-step">
          <strong>1. Add to your authenticator app</strong>
          <span>Scan with Google Authenticator, Authy or 1Password. On this phone, add it by hand with the key instead.</span>
          {qr && <img src={qr} alt="2FA setup code" width={200} height={200} />}
          <span className="admin-secret">Key: <code>{secret.match(/.{4}/g)!.join(" ")}</code></span>
        </div>
        <label>2. Choose a password (10+ characters)
          <input type="password" autoComplete="new-password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <label>Type it again
          <input type="password" autoComplete="new-password" minLength={10} value={again} onChange={(e) => setAgain(e.target.value)} required />
        </label>
        <label>3. Enter the 6-digit code from the app
          <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="123456"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
        </label>
        {error && <p role="alert" className="admin-error">{error}</p>}
        <div className="admin-actions">
          <button className="btn primary" disabled={busy}>{busy ? "Saving..." : "Finish setup"}</button>
          <button type="button" className="btn" onClick={onBack}>Back to the game</button>
        </div>
      </form>
    </main>
  );
}
