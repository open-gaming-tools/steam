// The moments the user comes back to the client: its main window in view again, and the device
// awake. What a source gives no notice of is read again at each.
import { lifecycleOver } from "./app-lifecycle";
import type { Registration } from "./client-reads";
import { mainWindowOver } from "./main-window";
import type { ClientScope } from "./scope";

export interface ClientReturnDeps {
  /** The object the client keeps its main window and its scripting object on. */
  readonly global: object;
  readonly scope: Pick<ClientScope, "now" | "later">;
}

function followView(document: Document, back: () => void): Registration {
  const seen = () => {
    if (document.visibilityState === "visible") back();
  };
  document.addEventListener("visibilitychange", seen);
  return { removable: true, off: () => document.removeEventListener("visibilitychange", seen) };
}

function followWake(deps: ClientReturnDeps, back: () => void): Registration {
  const lifecycle = lifecycleOver({ ...deps, wall: () => Date.now(), notices: ["resume"] });
  const off = lifecycle.subscribe((event) => {
    if (event.kind === "resume") back();
  });
  return { removable: true, off };
}

/** Calls `back` each time the user comes back to the client, until the registrations end. */
export function followReturn(deps: ClientReturnDeps, back: () => void): Registration[] {
  const document = mainWindowOver(deps).view()?.document;
  const wake = followWake(deps, back);
  return document ? [followView(document, back), wake] : [wake];
}
