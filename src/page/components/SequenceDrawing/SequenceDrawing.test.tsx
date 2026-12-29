// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SequenceDrawing } from "./SequenceDrawing.component.tsx";

let root: Root;

const ACTORS = ["shop", "mail"].map((id) => ({ id, title: id, summary: [] }));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );
  Object.defineProperty(SVGSVGElement.prototype, "viewBox", {
    configurable: true,
    value: { baseVal: { height: 100 } },
  });
  const holder = document.createElement("div");
  document.body.append(holder);
  root = createRoot(holder);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(SVGSVGElement.prototype, "viewBox");
});

/** Shows a sequence of one message in the frame there is, and gives that frame. */
function show(text: string): Element {
  act(() =>
    root.render(
      <SequenceDrawing
        id="sequence"
        label="Mail"
        actors={ACTORS}
        rows={[{ step: 0, from: "shop", to: "mail", text, isReply: false }]}
        stepIndex={0}
        onStep={vi.fn()}
      />
    )
  );
  const frame = document.querySelector("#sequence")?.parentElement;
  if (!frame) {
    throw new Error("Nothing is drawn.");
  }
  return frame;
}

it("starts another sequence at its top, and leaves the same one where it is", () => {
  const frame = show("One.");
  frame.scrollTop = 80;
  show("One.");
  expect(frame.scrollTop).toBe(80);
  show("Two.");
  expect(frame.scrollTop).toBe(0);
});

it("draws the halos of all lines before all letters", () => {
  const frame = show("The shop writes to whoever ordered.");
  const texts = [...frame.querySelectorAll("[data-step] text")];
  expect(texts.map((text) => text.getAttribute("style"))).toEqual([
    "fill: none; user-select: none;",
    "fill: none; user-select: none;",
    "stroke: none;",
    "stroke: none;",
  ]);
});

it.each([
  [
    "Thai",
    "เมื่อลูกค้ากดปุ่มซื้อเว็บไซต์จะตรวจสอบสินค้าคงคลังแล้วบันทึกคำสั่งซื้อลงในฐานข้อมูล",
    /^\p{M}|บันท$/u,
  ],
  [
    "Japanese",
    "購入ボタンを押すと、サイトは「在庫」を確認し、注文を保存して、同時にsend-confirmationという仕事を追加します。",
    /^[、。」]|「$|send(?!-confirmation)/u,
  ],
])("breaks %s, which has no spaces, between words", (_, text, wrong) => {
  const frame = show(text);
  const message = frame.querySelector("[data-step]");
  const lines = [
    ...(message?.querySelectorAll("text:not([aria-hidden])") ?? []),
  ].map((line) => line.textContent?.trim() ?? "");
  expect(lines.length).toBeGreaterThan(2);
  expect(lines.filter((line) => wrong.test(line))).toEqual([]);
  expect(message?.getAttribute("aria-label")).toContain(`1. ${text}, `);
});

it("cuts a word that is wider than its place", () => {
  const word = "a".repeat(100);
  const lines = [
    ...show(word).querySelectorAll("[data-step] text:not([aria-hidden])"),
  ];
  expect(lines.length).toBeGreaterThan(2);
  expect(lines.map((line) => line.textContent?.trim()).join("")).toBe(
    `1. ${word}`
  );
});
