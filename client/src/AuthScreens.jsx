import React, { useState } from "react";
import { MessageCircle, Loader2 } from "lucide-react";
import { api, setToken } from "./api";

export default function AuthScreens({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload = mode === "login"
        ? { email: form.email, password: form.password }
        : { name: form.name, email: form.email, password: form.password };
      const result = mode === "login" ? await api.login(payload) : await api.register(payload);
      setToken(result.token);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err.message || "Algo deu errado. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-root">
      <style>{AUTH_CSS}</style>
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark"><MessageCircle size={20} /></span>
          <div>
            <div className="auth-brand-name">ZapFlow CRM</div>
            <div className="auth-brand-sub">Gestão de clientes do WhatsApp</div>
          </div>
        </div>

        <div className="auth-tabs">
          <button className={`auth-tab ${mode === "login" ? "is-active" : ""}`} onClick={() => { setMode("login"); setError(""); }}>Entrar</button>
          <button className={`auth-tab ${mode === "register" ? "is-active" : ""}`} onClick={() => { setMode("register"); setError(""); }}>Criar conta</button>
        </div>

        <form onSubmit={submit} className="auth-form">
          {mode === "register" && (
            <label className="auth-field">
              <span>Nome</span>
              <input value={form.name} onChange={e => update("name", e.target.value)} placeholder="Seu nome" required />
            </label>
          )}
          <label className="auth-field">
            <span>E-mail</span>
            <input type="email" value={form.email} onChange={e => update("email", e.target.value)} placeholder="voce@empresa.com" required />
          </label>
          <label className="auth-field">
            <span>Senha</span>
            <input type="password" value={form.password} onChange={e => update("password", e.target.value)} placeholder="Mínimo 6 caracteres" minLength={6} required />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? <Loader2 size={16} className="auth-spin" /> : (mode === "login" ? "Entrar" : "Criar conta")}
          </button>
        </form>

        <p className="auth-footnote">
          {mode === "login" ? (
            <>Ainda não tem conta? <button className="auth-link" onClick={() => setMode("register")}>Criar conta grátis</button></>
          ) : (
            <>Já tem conta? <button className="auth-link" onClick={() => setMode("login")}>Entrar</button></>
          )}
        </p>
      </div>
    </div>
  );
}

const AUTH_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Sora:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap');

.auth-root {
  min-height: 100vh; width: 100%; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 20% 20%, #12382A 0%, #0E2A20 55%, #0A2018 100%);
  font-family: 'Inter', -apple-system, sans-serif; padding: 20px;
}
.auth-card { background: #FFFFFF; border-radius: 16px; padding: 30px 28px; width: 100%; max-width: 380px; box-shadow: 0 24px 60px rgba(0,0,0,0.35); }
.auth-brand { display: flex; align-items: center; gap: 11px; margin-bottom: 22px; }
.auth-brand-mark { width: 38px; height: 38px; border-radius: 10px; background: #17805C; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.auth-brand-name { font-family: 'Sora', sans-serif; font-weight: 800; font-size: 17px; color: #16261F; }
.auth-brand-sub { font-size: 12px; color: #647268; }
.auth-tabs { display: flex; background: #F0F2EE; border-radius: 9px; padding: 3px; margin-bottom: 18px; }
.auth-tab { flex: 1; border: none; background: transparent; padding: 8px 0; border-radius: 7px; font-size: 12.5px; font-weight: 700; color: #647268; cursor: pointer; font-family: inherit; }
.auth-tab.is-active { background: #fff; color: #16261F; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
.auth-form { display: flex; flex-direction: column; gap: 13px; }
.auth-field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 600; color: #647268; }
.auth-field input { border: 1px solid #E3E8E1; border-radius: 8px; padding: 10px 11px; font-size: 13.5px; font-family: inherit; color: #16261F; outline: none; }
.auth-field input:focus { border-color: #17805C; }
.auth-error { background: #FBEAE2; color: #D2491F; font-size: 12px; font-weight: 600; padding: 9px 11px; border-radius: 8px; }
.auth-submit { margin-top: 4px; background: #17805C; color: #fff; border: none; border-radius: 9px; padding: 11px 0; font-size: 13.5px; font-weight: 700; cursor: pointer; font-family: inherit; display: flex; align-items: center; justify-content: center; gap: 8px; }
.auth-submit:hover { background: #0F5C41; }
.auth-submit:disabled { opacity: 0.7; cursor: default; }
.auth-spin { animation: auth-spin 0.8s linear infinite; }
@keyframes auth-spin { to { transform: rotate(360deg); } }
.auth-footnote { text-align: center; font-size: 12px; color: #647268; margin-top: 18px; }
.auth-link { border: none; background: transparent; color: #17805C; font-weight: 700; cursor: pointer; font-family: inherit; font-size: 12px; padding: 0; }
`;
