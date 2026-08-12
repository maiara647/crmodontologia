import React, { useState, useEffect } from "react";
import { api, getToken, setToken } from "./api";
import AuthScreens from "./AuthScreens";
import CRM from "./CRM";

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    function handleUnauthorized() {
      setUser(null);
    }
    window.addEventListener("crm-unauthorized", handleUnauthorized);
    return () => window.removeEventListener("crm-unauthorized", handleUnauthorized);
  }, []);

  useEffect(() => {
    (async () => {
      if (!getToken()) { setChecking(false); return; }
      try {
        const me = await api.me();
        setUser(me);
      } catch {
        setToken(null);
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div style={{
        minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
        background: "#0E2A20", color: "#CFE6DA", fontFamily: "Inter, sans-serif", fontSize: 13,
      }}>
        Carregando…
      </div>
    );
  }

  if (!user) {
    return <AuthScreens onAuthenticated={setUser} />;
  }

  return (
    <div style={{ minHeight: "100vh", padding: 0 }}>
      <CRM user={user} onLogout={handleLogout} />
    </div>
  );
}
