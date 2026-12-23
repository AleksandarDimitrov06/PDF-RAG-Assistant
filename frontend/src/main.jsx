import { useState } from "react";
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./app.jsx";
import AuthPage from "./authPage.jsx";
import "./styles.css";

function Root() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem("access_token")
  );

  function handleAuthenticated(accessToken) {
    sessionStorage.setItem("access_token", accessToken);
    setToken(accessToken);
  }

  function handleLogout() {
    sessionStorage.removeItem("access_token");
    setToken(null);
  }

  return token
    ? <App token={token} onLogout={handleLogout} />
    : <AuthPage onAuthenticated={handleAuthenticated} />;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);