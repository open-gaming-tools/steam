# @open-gaming-tools/steam

Finds the Steam client's own UI components by reading the React tree the client has mounted, and
hands them out in a map by family, so a plugin gets the client's rows and the gamepad's focus
wherever it runs. It also finds where the client holds the Quick Access panel and the parts of its
game menu.

It replaces no function and adds no global or listener. To confirm a component it runs it once
outside the client's tree; while that lasts it puts its own dispatcher in React's hooks slot, and
gives the slot back as it found it. Apart from that it only reads. A component it cannot tie to the
client is left out, with the reason, and you draw your own piece in that place.

It needs a client build whose interface runs as ES modules.

## Install

```sh
npm install @open-gaming-tools/steam
```

No runtime dependency. You bring the React you draw with, which has to be the client's own.

## Use

```tsx
import { createClientUi } from "@open-gaming-tools/steam";
import * as React from "react";

const client = createClientUi({ react: React });

type RowProps = { label: string; checked: boolean; onChange: (on: boolean) => void };

function Panel() {
  // The same object until the map changes; `read` looks again each time the panel mounts.
  const map = React.useSyncExternalStore(client.subscribe, () => client.map);
  React.useEffect(() => void client.read(), []);
  const Row = map.controls?.ToggleRow as React.ComponentType<RowProps> | undefined;
  // The reader never takes what you draw below `data-sh-plugin` for the client's.
  return (
    <div data-sh-plugin="">
      {Row && <Row label="Show hidden games" checked={false} onChange={() => {}} />}
    </div>
  );
}
```

`client.map` is the same object until a member joins or leaves, and every member is optional: draw
a piece of your own where a member is absent.

## What it reads

The client mounts a component's place only once it shows it, so members join the map over time. Call
`read()` when your content mounts or shows; it looks only for the members still absent, at most nine
times each, and never by itself.

| Member | Found |
|---|---|
| `focus.FocusTarget` | at the first read |
| `focus.buttonCodes` | on a client build its record names |
| `controls.ToggleRow`, `controls.SliderRow`, `controls.ActionButton`, `controls.TextInput` | once the client has drawn one, as in the Quick Access panel's tabs |
| `choice.PickerRow`, `text.RichText` | searched once a page that draws one has shown; not handed out yet |
| `page.ControlGroup` | not on the builds read so far |

The other members the package names are withheld: it holds no way to them that
reading alone confirms. `dialogs.open`, `choice.openMenu` and `focus.moveTo` act on the client and
stay out until a call of the client's own is confirmed for each.

## Only the client's own

No script can tell where a function was defined, so a mounted type is taken as the client's only
when all of this holds:

- it has records outside every plugin root (an element carrying `data-sh-plugin`), so nothing a
  plugin draws is a candidate;
- those records have the shape, the props and the place its record names, as verified on a client
  build;
- it is the only type left once the client's own rows that draw it are passed over;
- a render outside the client's tree, with the client's React, shows the props the member relies
  on.

A member whose record was never verified is searched and reported, never handed out.

## The report

```ts
const report = await client.read();
report.build;         // the client build the user agent names
report.clientsReact;  // false when the React you gave is not the client's: the map stays empty
report.members;       // per member: found, or the reason, a detail, the reads left
```

Reasons: `not-read`, `not-found`, `several-candidates`, `confirmation-failed`, `unverified`,
`unconfirmed-build`, `not-clients-react`, `no-tree`, `withheld`, `failed`, `not-reached`. A detail
carries counts and kinds only.

Call `map.reportFailure(path, detail)` when a member throws while it is drawn; the member then
leaves the map for the life of the reader.

## Places

A second reader finds where the client draws two things a plugin often works beside: the Quick
Access panel's box, the element of the main window that holds the panel's window, and, while one
shows, the parts of the client's game menu. It renders nothing and needs no React.

```ts
import { createClientPlaces } from "@open-gaming-tools/steam";

const places = createClientPlaces({ ownElement: (element) => isMine(element) });
await places.read();

const box = places.quickAccess?.measure(); // shown, wide, the narrow width, the panel window's size
const menu = places.gameMenu; // the menu's class, its entry and submenu components
menu?.topLevelOf(output); // the top-level list in what the menu's class drew, and its app
```

`quickAccess` follows the panel's root and reads null once the client remounts it; `read()` again
finds the new one. `gameMenu` is found only by a read made while a game menu shows, and stays found.
`ownElement` tells the entries you put in a menu's list yourself, so they are not counted. The game
menu is not handed out yet on any build, as its reading is not verified on one, and
`places.report()` says why each place is absent.

## The engine entry

`@open-gaming-tools/steam/engine` exports what the readers are built from: the reads of a value's
shape, the index of the mounted tree, the criteria records with their validation and evaluation,
the simulated render, the member records and the places' records and reads. A host composes a wider
port from them. A plugin has no use for it, and it makes no stability promise before 1.0.

## Development

```sh
pnpm install
pnpm run check
pnpm run build && pnpm run check:pack
```

## License

MIT. See [PROVENANCE.md](PROVENANCE.md) for where the code comes from.
