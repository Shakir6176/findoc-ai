import React, { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./App.css";

const Landing = lazy(() => import("./Landing.jsx"));

// "#app" shows the chat app; anything else shows the 3D landing page.
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash === "#app") return <App />;
  return (
    <Suspense fallback={null}>
      <Landing />
    </Suspense>
  );
}

createRoot(document.getElementById("root")).render(<Root />);