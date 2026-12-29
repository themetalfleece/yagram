/** Finds the addresses of the site, which Next.js takes from its folders. */
import type { Source } from "yagram";

const ROUTE_FILE = /^apps\/site\/app(\/.*)?\/(?:page|route)\.tsx?$/;

export const SITE_ROUTES: Source = {
  find: ({ files, read }) =>
    files.flatMap((file) => {
      const match = ROUTE_FILE.exec(file);
      if (match === null) {
        return [];
      }
      const [, folders = "/"] = match;
      return [{ name: folders, text: read(file) }];
    }),
};
