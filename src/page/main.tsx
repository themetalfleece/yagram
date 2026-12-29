import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme.css";
import { map } from "virtual:yagram";
import { components } from "virtual:yagram/look";
import { MapPage } from "./components/MapPage/MapPage.component.tsx";
import { hashOf } from "./model/flow-finder.ts";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page has no element with the id root");
}

// The address of what it opens on, to be copied, and to come back to.
const first = map.system?.flows[0]?.flows[0];
const opensOn =
  map.opensOn ?? (first && hashOf({ flow: first, flowCase: undefined }));
if (location.hash.length <= 1 && opensOn !== undefined) {
  history.replaceState(null, "", opensOn);
}

// The head of the document can hold an older title, when the config could not be read as it was made.
document.title = map.title;

createRoot(root).render(
  <StrictMode>
    <MapPage map={map} components={components} />
  </StrictMode>
);
