// The names the README's examples take as given: a caller's own pieces, and what an example before
// has made.
import type {
  AppLifecycle,
  ClientPlaces,
  ClientUi,
  CollectionEditor,
  QuickAccessSections,
  QuickAccessSides,
  QuickAccessTab,
} from "@open-gaming-tools/steam";
import type { FC, ReactNode } from "react";

declare global {
  const MyColumn: FC<{ onClose: () => unknown }>;
  const MyHome: FC<{ children?: ReactNode }>;
  const MyIcon: FC;
  const MyMark: FC<{ verdict: string }>;
  const MyOverlay: FC;
  const MyPage: FC;
  const MyPanel: FC;
  const MyRow: FC;
  const MyRows: FC;
  const OtherPanel: FC;

  const button: HTMLElement;
  const element: HTMLElement;
  const field: HTMLInputElement;
  const layer: HTMLElement;
  const panel: HTMLElement;
  const row: HTMLElement;
  const appIds: readonly number[];
  const known: unknown;
  const online: boolean;
  const output: unknown;
  function isMyEntry(element: unknown): boolean;
  function confirmWithUser(question: string): Promise<boolean>;
  function openMyPage(): void;
  function redraw(): void;
  function root(element: Element): unknown;
  function send(): void;
  function setText(change: (text: string) => string): void;
  function setTyping(typing: boolean): void;
  function tell(text: string): void;

  const card: HTMLElement;
  const client: ClientUi;
  const editor: CollectionEditor;
  const lifecycle: AppLifecycle;
  const places: ClientPlaces;
  const sections: QuickAccessSections;
  const sides: QuickAccessSides;
  const tab: QuickAccessTab;
}
