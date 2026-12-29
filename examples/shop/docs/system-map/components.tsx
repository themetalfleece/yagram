import type { MapComponents, MapSurfaceProps } from "yagram";

/** The shop's card. With a design system, export its own `Button`, `TextInput`, `TextArea` and `Surface`. */
function Card({ children, className }: MapSurfaceProps) {
  return (
    <section
      className={className}
      style={{
        padding: 24,
        border: "1px solid var(--map-line)",
        borderRadius: "var(--map-surface-radius)",
        background: "var(--map-surface)",
        boxShadow:
          "0 1px 2px rgb(43 18 32 / 6%), 0 6px 20px rgb(43 18 32 / 6%)",
      }}
    >
      {children}
    </section>
  );
}

export const components: Partial<MapComponents> = { Surface: Card };
