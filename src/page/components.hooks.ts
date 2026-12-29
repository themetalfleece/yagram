import { createContext, useContext } from "react";
import { Button } from "./components/Button/Button.component.tsx";
import { Surface } from "./components/Surface/Surface.component.tsx";
import { TextArea } from "./components/TextArea/TextArea.component.tsx";
import { TextInput } from "./components/TextInput/TextInput.component.tsx";
import type { MapComponents } from "./components.types.ts";

export const DEFAULT_COMPONENTS: MapComponents = {
  Button,
  Surface,
  TextInput,
  TextArea,
};

export const ComponentsContext = createContext(DEFAULT_COMPONENTS);

/** The page's building blocks: the package's own, or the ones the map gives in their place. */
export function useComponents(): MapComponents {
  return useContext(ComponentsContext);
}
