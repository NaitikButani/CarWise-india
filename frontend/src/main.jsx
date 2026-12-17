/*
 * PURPOSE: React application entry point; mounts the root App component.
 * LIBRARIES: React creates the component tree and ReactDOM mounts it to the HTML root.
 * ALGORITHM: Find #root -> create a React root -> render App in StrictMode.
 * DATA FLOW: index.html -> main.jsx -> App.jsx -> child UI components.
 * CUSTOMIZE: Add global providers (router, query client, theme) around App here.
 */
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
