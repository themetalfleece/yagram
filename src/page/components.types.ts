import type {
  ChangeEventHandler,
  ComponentType,
  MouseEventHandler,
  ReactNode,
} from "react";

type ButtonLook = {
  children: ReactNode;
  /** `primary` (the default) is the one action to take next; `secondary` is any other. */
  appearance?: "primary" | "secondary" | undefined;
  /** `md` (the default) or the compact `sm`. */
  size?: "md" | "sm" | undefined;
  className?: string | undefined;
};

/** A button, or with an `href` a link drawn as one. */
export type MapButtonProps =
  | (ButtonLook & {
      id?: string | undefined;
      /** Given in a form, which a button without a type would send. */
      type?: "button" | undefined;
      value?: string | undefined;
      "aria-pressed"?: boolean | undefined;
      "aria-disabled"?: boolean | undefined;
      onClick?: MouseEventHandler<HTMLButtonElement> | undefined;
    })
  | (ButtonLook & {
      href: string;
      /** Marks the link to the view already shown. */
      "aria-current"?: "true" | undefined;
    });

/** A labelled field, for a search or a question. */
export type MapTextInputProps = {
  id: string;
  label: string;
  type: "search" | "text";
  placeholder?: string | undefined;
  autoComplete: "off";
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
};

/** A labelled field of several lines, for a long question. */
export type MapTextAreaProps = {
  id: string;
  label: string;
  rows: number;
  placeholder?: string | undefined;
  value: string;
  onChange: ChangeEventHandler<HTMLTextAreaElement>;
};

/** A card with a background, since it can lie over the drawing, and the room around what is in it. */
export type MapSurfaceProps = {
  children: ReactNode;
  className?: string | undefined;
};

/**
 * The page's building blocks. A map can give its own in place of any, so the page is made of its
 * repository's design system. Each must take these props and pass them to its element, but a field's `label`, which it
 * shows. The page puts a field in its place by itself.
 */
export type MapComponents = {
  Button: ComponentType<MapButtonProps>;
  TextInput: ComponentType<MapTextInputProps>;
  TextArea: ComponentType<MapTextAreaProps>;
  Surface: ComponentType<MapSurfaceProps>;
};
