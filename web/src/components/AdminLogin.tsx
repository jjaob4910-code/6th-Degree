import { useEffect, useState } from "react";
import { adminLogin, adminStatus, type AdminStatus } from "../cloud";

// Login for the public site's admin view: password plus a 6-digit authenticator code.
// Before it's set up, it walks the owner through making a 2FA secret. The secret is made in
// this browser and only shown here; it is never sent anywhere until you paste it into Vercel.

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
  if (!status.configured) return <Setup onBack={onBack} />;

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

function Setup({ onBack }: { onBack: () => void }) {
  const [secret] = useState(newSecret);
  const [qr, setQr] = useState<string | null>(null);
  const uri = `otpauth://totp/The%20Sixth%20Degree:admin?secret=${secret}&issuer=The%20Sixth%20Degree`;
  useEffect(() => { import("qrcode").then((m) => m.toDataURL(uri, { margin: 1, width: 220 })).then(setQr, () => setQr(null)); }, [uri]);

  return (
    <main className="page admin admin-login">
      <h1>Set up admin sign-in</h1>
      <ol className="admin-setup">
        <li>Scan this code with an authenticator app (Google Authenticator, 1Password, Authy).
          {qr && <img src={qr} alt="2FA setup code" width={220} height={220} />}
          <span className="admin-secret">Or enter this key by hand: <code>{secret}</code></span>
        </li>
        <li>In Vercel, open the project, then Settings, Environment Variables, and add:
          <ul>
            <li><code>ADMIN_TOTP_SECRET</code> = the key above</li>
            <li><code>ADMIN_PASSWORD</code> = a long password of your choice</li>
            <li><code>SESSION_SECRET</code> = any long random text</li>
          </ul>
        </li>
        <li>Redeploy, then come back to this page to sign in.</li>
      </ol>
      <p className="admin-note">This key was made in your browser and isn't stored or sent anywhere. Reloading makes a new one.</p>
      <button className="btn" onClick={onBack}>Back to the game</button>
    </main>
  );
}
