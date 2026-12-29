declare module "virtual:yagram" {
  /** The map, made from its config and the code by `vite/plugin.ts`. */
  export const map: import("../config/page-map.types.ts").PageMap;
}

declare module "virtual:yagram/look" {
  /** The components the map's config puts in place of the package's own. */
  export const components: Partial<
    import("./components.types.ts").MapComponents
  >;
}
