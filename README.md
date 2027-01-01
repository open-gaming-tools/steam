# @open-gaming-tools/steam

<div align="center">

<p>
  <img src="assets/logo.svg" alt="@open-gaming-tools/steam" width="352">
</p>

[![CI](https://github.com/open-gaming-tools/steam/actions/workflows/ci.yml/badge.svg)](https://github.com/open-gaming-tools/steam/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@open-gaming-tools/steam?logo=npm&color=cb3837)](https://www.npmjs.com/package/@open-gaming-tools/steam)
[![Types](https://img.shields.io/npm/types/@open-gaming-tools/steam?logo=typescript&logoColor=white)](src/index.ts)
[![License](https://img.shields.io/npm/l/@open-gaming-tools/steam?color=blue)](LICENSE)

</div>

Finds the Steam client's own UI components by reading the React tree the client has mounted, so a
plugin that draws in the client can use the client's rows and the gamepad's focus. It also finds
where the client holds the Quick Access panel, the rows of its own Quick Access tabs and the parts
of its game menu, tells when apps start and stop, the system sleeps and wakes and the user goes
idle, reads and writes how long the client waits before its own screensaver shows and before it
suspends, tells whether that screensaver shows, whether the main menu or the Quick Access shows, and
finds the mark the client draws on game art for how well a game runs on the device. It shows a toast
of yours in the client's own toast window, or draws one for you there with a title, a body and a
logo, and opens the client's on-screen keyboard for a field of
yours. It also reads the client's stores and state: the apps it knows and the languages they come
in, the user's collections, the account, friends and their presence, downloads, screenshots,
controllers, the battery, the main window and the client's own texts, and reads the client's look so
your own pieces can dress like it, and whether another party's theme dresses the client. It tells the
client's language, the system's time zone and whether the user asked for less motion too. It puts
pages of yours on the client's router, frames the client's own pages, keeps a component of yours
mounted in the client's tree and puts nodes of yours between the blocks of the client's Home. When
you ask it to, it changes the user's own collections, on the client builds the package has a record
of.

It replaces no function and adds no global. To confirm a component it runs it once outside the
client's tree; while that lasts it puts its own dispatcher in React's hooks slot, and gives the slot
back as it found it. To tell the apps' lifecycle and the client's other notices it registers with
the client, only while you listen, and with the panel's menus while the space beside the Quick
Access panel is open. It writes the client's idle timeouts only when you send them, asks the client
to draw the panel wide only while the space beside it is open (as you open it, and again each time
a menu of the panel's own hides), asks the client to focus its main window only when the panel
closes over such a menu with the space open, hands the client a notification only when you show a
toast, shows the client's on-screen keyboard only when you open it for a field, and asks the client
to load an app's details only when you ask, and to ask Steam's store for the languages of games only
when you call `requestOverNetwork`, and draws samples of the client's look out of sight,
taking them out in the same task, only when you read it, and asks Steam's public Web API for an
app's current player count only when you read it. It puts a page or a frame of yours in the
router's list of routes, and a component of yours in a list of children above it, only while you
keep them, and asks those records to render again. It puts elements of yours in the client's Home
and in its Quick Access tabs only while you draw there. It takes the focus from the Quick Access to
an area of yours beside it, by the controller's way there, only while you draw one. It makes,
renames, fills and deletes the user's collections, in the account and so on every device of theirs,
only when you ask the collection editor for it. It writes and removes texts in the account's roaming
storage only when you ask, and only under the prefix or at the names you give. Apart from that it
only reads.

A component it cannot tie to the client is left out, with the reason, and you draw your own piece in
its place.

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

// Your panel draws inside an element you mark, so the reader never takes your rows for the client's.
const client = createClientUi({
  react: React,
  pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
});

// The same object until the map changes; `read` looks again each time a panel mounts.
function useClientMap() {
  React.useEffect(() => void client.read(), []);
  return React.useSyncExternalStore(client.subscribe, () => client.map);
}

function VolumeRow({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const Row = useClientMap().controls?.SliderRow;
  return (
    <div data-my-plugin="">
      {Row && <Row label="Volume" value={value} min={0} max={100} step={5} onChange={onChange} />}
    </div>
  );
}
```

`client.map` holds the members found by family, and is the same object until a member joins or
leaves. Every member is optional: check it before drawing, and draw a row of your own where the
client has none.

Each component is typed by the props the reader confirms it takes, so you draw it with no cast:
`MemberProps<"controls.SliderRow">` names them, each by its kind and none required. A component
takes the client's other props too, as `unknown`. The types are types only: the package imports no
React.

What the client calls a function with is typed where it is known: a toggle row's new flag, a slider
row's new number, and what a focus target hears. Check anything else before you use it, such as the
text input's change. An action button's press comes as a click event of React's.

| Prop of `focus.FocusTarget` | Called with |
|---|---|
| `onActivate` or `onOKButton`, `onCancelButton` or `onCancel` | the event of A, and of B |
| `onSecondaryButton`, `onOptionsButton`, `onMenuButton` | the event of X, of Y and of the menu button |
| `onButtonDown`, `onGamepadDirection` | the event of any button, and of a direction |
| `onMoveUp`, `onMoveDown`, `onMoveLeft`, `onMoveRight` | the button itself |
| `onFocusWithin` | whether the focus is on the target or inside it |

The event's `detail` is the button, a `ClientButton`: its code, what it came from and whether it is
held. `focusable: false` takes the target's element out of the navigation and leaves what is inside
it there.

```tsx
function Card({ onOpen, onPin }: { onOpen: () => void; onPin: () => void }) {
  const { FocusTarget, buttonCodes } = client.map.focus ?? {};
  if (!FocusTarget) return null;
  return (
    <FocusTarget
      onActivate={onOpen}
      onButtonDown={(event) => event.detail.button === buttonCodes?.SECONDARY && onPin()}
    >
      My card
    </FocusTarget>
  );
}
```

## What it reads

The client mounts a component's place only once it shows it, so members join the map over time. Call
`read()` when your content mounts or shows; it looks only for the members still absent, and never by
itself.

After the client starts, its toggle row exists only once the user has opened the quick settings tab,
and its action button once the performance tab was. Until then the map has neither, and the report
says `not-found` with `canJoin` true: draw your own row, `subscribe`, and ask again as your content
shows. A row still absent may join at any later read, and a read may take a moment to answer.

| Member | Found |
|---|---|
| `focus.FocusTarget` | at the first read |
| `focus.buttonCodes` | at the first read on a client build with a record; on any other, each as a hint of the client's confirms it. Under the client's names (`OK`, `CANCEL`, `DIR_UP`…) |
| `controls.ToggleRow`, `controls.SliderRow`, `controls.ActionButton`, `controls.TextInput` | once the client has drawn one, as in the Quick Access panel's tabs |
| `controls.LabeledRow` | once the client has drawn a dozen of its rows, as the Home does |
| `choice.PickerRow` | once a page of the client's with a drop-down list has shown, as the settings' System page |
| `text.RichText` | searched once a page that draws one has shown; not handed out yet |
| `page.ControlGroup` | not on the builds read so far: draw your own title over a group of rows |

`choice.PickerRow` takes `rgOptions`, a list of `{ data, label }`, and the `data` of the one shown
as `selectedOption`; `onChange` gets the option chosen. In the Quick Access panel two things differ.
The panel is narrower than the row: with no `inlineWrap="shift-children-below"` its button overflows
beside the label. And the client shows the list over the page, closing the panel and opening it
again once the list ends, so a section there is mounted anew: keep the value outside the component.

```tsx
function Quality({ value, onQuality }: { value: string; onQuality: (value: string) => void }) {
  const PickerRow = client.map.choice?.PickerRow;
  const options = [
    { data: "low", label: "Low" },
    { data: "high", label: "High" },
  ];
  return PickerRow ? (
    <PickerRow
      label="Quality"
      rgOptions={options}
      selectedOption={value}
      onChange={(option) => onQuality(String(option.data))}
      inlineWrap="shift-children-below"
    />
  ) : null;
}
```

The other members the package names are withheld: it holds no way to them that reading alone
confirms. `dialogs.open`, `choice.openMenu` and `focus.moveTo` act on the client and stay out until a
call of the client's own is confirmed for each.

## Only the client's own

No script can tell where a function was defined, so a mounted type is taken as the client's only
when all of this holds:

- it has records outside every plugin root, the elements your `pluginRoot` rule accepts, so nothing
  you draw is a candidate;
- those records have the shape, the props and the place its record names, as verified on a client
  build;
- it is the only type left once the client's own rows that draw it are passed over;
- a render outside the client's tree, with the client's React, shows the props the member relies
  on.

Without `pluginRoot` every element counts as the client's: a row of your own that takes the client's
props is then a candidate too, and the member may be left out because two types passed.

A member whose record was never verified is searched and reported, never handed out.

## The report

```ts
const report = await client.read();
report.build;         // the client build the user agent or the system names
report.buildFrom;     // which of the two named it: "user-agent", "system" or "none"
report.clientsReact;  // false when the React you gave is not the client's: the map stays empty
report.members;       // per member: found, or the reason, a detail, the reads left
```

A context another party recreated can have a user agent that names neither the build nor the
device. The package then asks the client for the system's details once and takes the build and the
device from them; until the client answers, a read goes by an unnamed build and a toast is refused.

A build the package has no record of closes nothing by itself: `unnamedBuild` says so, and what is
read is still handed out only when its form is the known one. The button codes come in two fields,
and a control is only ever in one of them:

- `map.focus?.buttonCodes` holds the codes confirmed on this client build. On a build with no record
  a code is confirmed when a hint of the client's own, such as "B Back", ties it to its control, so
  `CANCEL` may join after the others or never;
- `map.focus?.unconfirmedCodes` holds the others, as the package knows them. On a newer client
  another control may have taken one, so use a code from here only where being without it is worse,
  as for the way back out of a page of yours: `buttonCodes?.CANCEL ?? unconfirmedCodes?.CANCEL`.

When a hint confirms a code it moves to `buttonCodes`, and `subscribe` tells. One hint under another
code takes every code back, from both fields, at the next read of each reader of the page, and none
comes again until the client restarts. Neither field is there before the client has told its build.
While none is confirmed the codes' line in `members` reads `unconfirmed-build`.

Ask again as something happens, such as your content showing, never in a loop: `canJoin` in a line
of `members` says whether a later read may still bring something. A read may take a moment to
answer.

Reasons: `not-read`, `not-found`, `several-candidates`, `confirmation-failed`, `unverified`,
`unconfirmed-build`, `not-clients-react`, `no-tree`, `withheld`, `failed`, `not-reached`. A member
left `not-reached` is one the read ended before it looked for; the next read looks for it. A detail
carries counts and kinds only.

When a member throws while you draw it, call `map.reportFailure(path, detail)` once that draw is
over, from your error boundary; the member then leaves the map for the life of the reader.

## Places

A second reader finds where the client draws things a plugin often works beside: the Quick Access
panel's box, the element of the main window that holds the panel's window; the client's own tabs in
that panel, with the rows of each mounted tab, the row of the control that sets the performance
overlay's level and the point at each anchor where a section of yours goes; and, while one shows,
the parts of the client's game menu. It renders nothing and needs no React.

```ts
import { createClientPlaces } from "@open-gaming-tools/steam";

const places = createClientPlaces({
  pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
  ownElement: (element) => isMyEntry(element),
});
await places.read();

const box = places.quickAccess?.measure(); // shown, wide, the narrow width, the panel window's size
const tabs = places.quickAccessTabs; // the client's tabs in the strip, a mounted tab's rows
tabs?.overlayLevel(); // the level control's row in the performance tab, or why not
const point = tabs?.anchor("performance", "top"); // where a section of yours goes, or why not
const menu = places.gameMenu; // the menu's class, its entry and submenu components
menu?.topLevelOf(output); // the top-level list in what the menu's class drew, its app, its counts
menu?.initialItem; // the props that make an entry or a submenu the one the focus starts on
```

`quickAccess` and `quickAccessTabs` follow the panel's root and read null once the client remounts
it; `read()` again finds the new one, however often that happens. `canJoin` in a place's report line
says whether a later read may still bring it, which stays true for one found before. A read may take
a moment to answer, so ask as something happens, your content showing or the panel opening, and
never in a loop. A tab's rows are drawn only once the tab was shown, so `rows(tab)` answers why it
has none: `not-in-strip`, `not-mounted`, `no-rows` or `gone`.

`anchor(tab, anchor)` takes `top`, before the tab's first row that holds anything, `end`, after its
last, `before-overlay-level`, right before the level control's row, or `after-overlay-level`, right
after it. It gives the element your section's own element goes into, the child it goes before (null
for last), and the tab's gamepad navigation: the client's React context and the value the tab's rows
receive from it. Render your section's content inside that context with that value and its focusable
elements join the tab's navigation. Content drawn from elsewhere in the client's tree, as through a
portal, goes inside every one of the point's `contexts` too, the nearest innermost: they say which
window it is in and whether its navigation is the active one, and without them the client puts no
focus mark on it. The point holds for the tab's current render: ask again after
the tab draws anew. It also answers `no-level-control`, or `no-navigation` when no context above the
rows gives the tab's navigation node. Sections placed by `createQuickAccessSections`, from any copy
of the package, are not taken for the tab's rows.

Each menu and submenu of the client starts the focus on its first entry that can take it. Give
`initialItem`'s props to one entry or submenu of a list you draw with the menu's parts, and the
focus starts there each time that list opens; a disabled one is passed over. They change nothing
else in how the item looks or acts.

`gameMenu` is found only by a read made while a game menu shows, and stays found. `createGameMenu`
tells when one may have shown, so you ask for a read then and at no other time:

```ts
import { createGameMenu } from "@open-gaming-tools/steam";

const stop = createGameMenu().subscribe(() => void places.read());
```

It tells as the client shows or hides a menu over a page, a game's or not, and holds nothing in the
client once the last listener leaves.

`createGameMenuOpener` opens that menu for an app, from an element you draw in the main window:

```ts
import { createGameMenuOpener } from "@open-gaming-tools/steam";
import * as React from "react";

const opener = createGameMenuOpener({ places, react: React });
opener.offered(); // false until the user has opened a game menu of the client's
const stopMenu = opener.subscribe(() => console.log(opener.offered()));
opener.check(620, card); // { ok: true }, or why it cannot be opened from there now
const opened = opener.open(620, card, () => console.log("closed"));
if (opened.ok) opened.close(); // or leave it to the user
```

The menu is read from one the user opened, so draw your option only while `offered()` is true. While
someone listens, the places are read for you as a game menu shows. Subscribing before the client has
its main window registers nothing: subscribe again once the window is there.

The anchor is the element that has the focus. `check` and `open` answer why not before the client is
asked for a menu: `no-menu-yet`, `not-offered` (the client lacks something this needs),
`unknown-app`, `detached`, `other-window`, `side-menu-open`, `hidden`, `not-focused`, or
`no-manager` (nothing above the anchor opens the client's menus). `open` also answers `refused`,
when the client gave no menu, threw or hid it at once, or the React you gave threw. `ok` says the
client took the calls, and the function you give is called once, as the menu closes. Where the focus
goes then is the client's choice: check that it is where you want it.

`ownElement` tells the entries you put in a menu's list yourself. The list `topLevelOf` answers says
how many are yours (`own`) and how many are not (`others`): add yours only while `own` is 0, and
`others` staying the same shows you took nothing of anyone's out. `places.report()` says why a
place is absent, by the same reasons, and the client builds its reading was verified on.

## Quick Access sections

To put a node of your own at an anchor of a client tab, without following the panel yourself,
hand the places reader, the client's React and a way to make a root in an element, with `render`
and `unmount`, to `createQuickAccessSections`. The client's React DOM makes no roots on the builds
that load as modules, so a root there is a portal carried by a component kept in the client's tree
([A component in the client's tree](#a-component-in-the-clients-tree)):

```tsx
import {
  createClientMounts,
  createClientPlaces,
  createClientReact,
  createQuickAccessSections,
} from "@open-gaming-tools/steam";

const dom = createClientReact().dom();
const drawn = new Map<Element, React.ReactNode>();
const heard = new Set<() => void>();
let version = 0;
const redraw = () => {
  version++;
  for (const listener of heard) listener();
};
const listen = (listener: () => void) => {
  heard.add(listener);
  return () => void heard.delete(listener);
};
function Portals() {
  React.useSyncExternalStore(listen, () => version);
  return [...drawn].map(([element, node], at) => (
    <React.Fragment key={at}>{dom?.createPortal(node, element) as React.ReactNode}</React.Fragment>
  ));
}
const mounts = createClientMounts({ react: React });
mounts.keep("my-plugin.sections", () => <Portals />);

const sections = createQuickAccessSections({
  places: createClientPlaces(),
  react: React,
  root: (element) => ({
    render: (node: React.ReactNode) => {
      drawn.set(element, node);
      redraw();
    },
    unmount: () => {
      drawn.delete(element);
      redraw();
    },
  }),
});
sections.offer("quick-settings", "top"); // true, or why not
sections.draw("quick-settings", "top", <MyRows />);
sections.draw("quick-settings", "top", null); // takes it away
```

A node shows only while the open panel shows its tab: it is mounted anew at each showing, drawn in
an element of its own at the anchor's point and inside the tab's navigation and its other contexts,
and put back at the point when the client draws the tab again. With the panel closed nothing stays
in the client's tabs, and only the panel window's visibility is heard, while a node is drawn or a
listener is subscribed; an opening that finds the tabs place missing asks the places reader to read
again. `offer` answers `not-read`, `unverified`, `not-found`, `gone`, `not-in-strip`, `not-mounted`
(the performance tab not drawn since the client started, before its level control was found),
`no-level-control`, or `lost`: the anchor was missing from its shown tab, or another party kept
taking out what was drawn there; it stays out for the life of these sections, and drawing there
again does nothing. `subscribe` hears when an answer may have changed. Nothing is read before the
first call.

Another party's element may sit between a node and its anchor, as long as no row of the client's
does. A node that another party moves again and again goes back once it is left alone; one it keeps
out of the page ends, and its anchor answers `lost`.

Several plugins, each with its own copy of this package, can draw at the same anchor. Their nodes
share the place in one order that every copy keeps: a lower `order` first, then the one drawn
earlier. A node with no `order` counts as 0, and drawing another node keeps its turn.

```tsx
sections.draw("quick-settings", "top", <MyRows />, { order: -1 }); // before the others
```

## Areas beside the Quick Access

`createQuickAccessSides` lets the controller go from the Quick Access to an area of yours at its
left or at its right, from any tab and with no tab of your own. You place the element, and make
`root` as for the sections above; the area's content is drawn inside the menu's own navigation while
the menu is open:

```tsx
import { createClientPlaces, createQuickAccessSides } from "@open-gaming-tools/steam";

const sides = createQuickAccessSides({
  places: createClientPlaces(),
  react: React,
  root,
});
sides.draw("left", { element, node: <MyRows /> });
sides.state("left"); // "ready", or why the focus cannot go there
sides.enter("left"); // takes the focus there, as the way there does
sides.back(); // gives the focus back to the menu, as the way back and B do
sides.draw("left", null); // takes it away
```

Left goes to the left area from the column of tabs, and right to the right one from the shown tab's
content, only when nothing in the menu used that press: a row that moves with it keeps it, a slider
keeps its right at its end too, and a button held down never crosses. In an area, the way back to
the menu and B, when nothing in the area used them, return the focus to where it was, and the menu
stays open. When what has the focus in an area leaves, with the area or without it, the focus goes
back the same way, and to the selected tab when where it was is gone or not shown; a focus that is
elsewhere, as in a dialog, another area, the page, or a text field or a frame in it, stays there.
The menu opens with the focus in the menu, even closed from an area; to open it in one, call `enter`
once it is `ready`. Called from an effect of the area's content, it takes the focus from the menu
each time that is mounted, also when the area leaves and comes back with the menu open. For a second
after the opening, or until a press other than A or a touch on an area, a focus put in an area any
other way goes to the column of tabs at once, and the first A does nothing in the area. The second
counts from the opening, also for an area drawn after it. A menu first found already open, when its
window does not tell since when, counts as open for longer, and its focus is left alone: an area
with nothing in it, drawn as your program loads, has the first opening heard too. With a dialog of
the client's over the menu `back` answers false.

An A or a B that comes with the opening, before anybody could have answered what they see, is used
up, wherever the focus is, in an area you called `enter` for too: the menu stays open, with the
focus where it was. The next one counts, and so does the first once a direction was pressed or an
area touched. This lasts from the first `draw` until `stop`, with no area drawn too.

The target with the focus in an area has the client's class for it, `gpfocus`, also when the client
only tells the target of the focus. One target has it at a time, and none once the focus leaves the
area or the menu closes.

Draw the client's focus targets in the area, since the focus has nowhere to go without one. Several
go inside one more that takes no focus itself and gives the way they stand, or up and down do not
move between them:

```tsx
const { FocusTarget } = client.map.focus ?? {};

function MyArea() {
  if (!FocusTarget) return null;
  return (
    <FocusTarget focusable={false} flow-children="column">
      <FocusTarget onActivate={openMyPage}>Open</FocusTarget>
      <FocusTarget onActivate={send}>Send</FocusTarget>
    </FocusTarget>
  );
}
```

The menu treats a press in an area as one in the menu, so directions, activation, `onCancelButton`
and the button that closes the menu work there, and `vgp_onbuttondown` goes no further than the
element.

`state` answers `off`, `closed` (closing, or not looked for yet, too), `not-found` (the menu's root
is not where the package reads it, and the menu is left as it is), `no-focus-target` or `ready`. The
element is yours: it is neither moved nor taken out, only marked with `data-quick-access-side` while
it holds an area, and its content is mounted anew at each opening. An element that holds an area
already takes no second one, which answers `no-focus-target`. What you draw or take away shows after
your own task, not within `draw`. With the menu closed only its window's visibility is heard, and
with no area drawn too, from the first `draw` until `stop`: take an area away as you like, nothing
has to stay in its place. One reader holds one area at each side, and two readers do not know of
each other, so settle which plugin gets a side yourself.

`subscribe` hears each side whose state changed. `not-found` may pass for a moment as the menu
opens, before its root is there, and nothing tells that one from one that stays. It is also told
with the menu closed while its window is not found, as when it was never opened. While
`subscribeAsks` listens, a side with no area drawn is `not-found` in the same cases. `subscribeAsks`
hears a press that would have taken the focus to a side with no focus target in it, so an area can
be drawn only once it is asked for:

```tsx
let isAsked = false;
sides.subscribeAsks((side) => {
  if (side !== "right") return;
  isAsked = true;
  sides.draw("right", { element: panel, node: <MyPanel /> });
});
sides.subscribe(({ side, state }) => {
  if (side !== "right" || !isAsked) return;
  if (state === "ready") sides.enter("right");
  // It is ready again at each opening, and nobody asked for it then.
  if (state === "ready" || state === "closed") isAsked = false;
});
```

A press the menu or another reader's area used is never told, nor one on a slider or of a button
held down. Keep the element as the state changes: an area drawn in a new one is `no-focus-target`
again, so drawing at each change never ends. To enter an area at another of its targets, give that
one the focus with `createNativeFocus` right after `enter`.

## Sections on the Home

`createHomeSections` puts nodes of your own in the column of the client's gamepad Home, between its
blocks. It takes the client's React and a root maker, the same one the Quick Access sections take:

```tsx
import { createHomeSections, createNativeFocus } from "@open-gaming-tools/steam";

const home = createHomeSections({ react: React, root });
const stop = home.subscribe(() => console.log(home.offer("after-recents"))); // true, or why not
home.draw("after-recents", <MyRow />);

const above = home.stopNear(row, "above"); // the controller's stop to give the focus back to
if (above) createNativeFocus().focus(above);
home.draw("after-recents", null); // takes it away
stop();
```

The places are `top`, before everything in the column, `before-recents` and `after-recents`, right
beside the recent games, and `end`, below the client's tabs. A node is drawn in an element of its
own inside the Home's gamepad navigation, mounted anew each time the Home is, and kept at its place
when the client draws its blocks again. The client's blocks are not mounted again for it.
The column starts under the client's header, which lies over the first pixels of a node at `top`.
Back on the Home from another page, the client gives the focus back to the stop that had it, one of
yours included, when your node draws the same stops again.

`offer` answers true, `pending` (the Home was not read yet), `unsupported` (the Home is on screen
and its column was not found, or the React given makes no elements) or `not-found` (the column has
no recent games to go beside). The answer stays while another page shows. `subscribe` hears when one
changes: a place found, or gone and not only drawn again. A node drawn at a place that is gone is
kept and shows once the place is back. With no node drawn the Home is read as it shows, so what
changes in it later is told at its next showing.

Another party's element may sit between a node and the recent games: the node stays where it is as
long as no block of the client's comes between them. One that another party moves again and again
goes back once it is left alone. One kept out of the page is taken down meanwhile, and `offer`
answers `not-found` until it is drawn anew.

While another page shows only the main window's moves between pages, and its closing, are heard, and
nothing is while no node is drawn and nobody listens. With no main window, as with Big Picture
closed, nothing is drawn; your nodes show once the client has one again. Nodes of several plugins at
one place keep the order the Quick Access sections keep: a lower `order` first, then the one drawn
earlier.

`setHidden(block, true)` hides one of the client's two blocks, `"recents"` or `"tabs"`, and false
shows it again:

```tsx
import { createHomeSections } from "@open-gaming-tools/steam";

const home = createHomeSections({ react: React, root });
home.draw("after-recents", <MyRow />);
home.setHidden("recents", true); // goes as MyRow comes
home.hiding("recents"); // "hidden", "shown", or why it is still in sight
home.setHidden("recents", false); // back as the client had it
```

A hidden block stays mounted, takes no room, and stays hidden when the client draws the Home anew
or the user leaves it and comes back. The places beside the recent games still take nodes. Move the
focus out with `stopNear` before you hide the block that holds it: left inside, it goes to the
first stop in sight, and a move of the user's into the block passes to its other side. `hiding`
answers `pending`, `unsupported` or `not-found` as `offer` does while the block is in sight though
you asked; `not-found` also when another party keeps showing it. `subscribe` hears it change, and
`stop()` gives both blocks back.

`blocks()` gives the client's own blocks on screen, `recents` and `tabs`, each null when it is not
there. `stopNear(element, side)` gives the controller's stop nearest to an element of the column,
`"above"` or `"below"`; it moves nothing, so move the focus with the native focus before you take
away a node that holds it.

`cardSizes()` gives the sizes of the client's cards in the row of the recent games, in CSS pixels
of the Home's document, so a row of yours can match it:

```ts
import { createHomeSections } from "@open-gaming-tools/steam";

const home = createHomeSections({ react: React, root });
const unsubscribe = home.subscribeCardSizes((sizes) => {
  if (sizes) console.log(sizes.portrait.width, sizes.gap, sizes.wide?.width ?? "no wide card");
});
home.cardSizes(); // the ones known now, or null
unsubscribe();
```

They are the cards as the user's theme draws them without the focus: a card that has it, or is
still losing it, is left out. `portrait` is square while the user's covers are, `wide` is null when
the row starts with a portrait card, and `gap` lies between two portrait cards side by side. They
come all or none: both calls give null with another page on screen, with the row hidden and with no
such pair, so keep the last ones yourself if your row outlives them. While the wide card has the
focus it cannot be read: the sizes known since the Home showed stay, and with none known yet you are
told once the focus leaves it.

A listener is told of changes, so ask `cardSizes()` for the sizes to start from: the ones it gave
are not told again. Cards that take another size while the row keeps its own, by a theme or another
choice of the user's, are told at the Home's next showing. While nobody listens, each `cardSizes()`
reads the row.

## A Quick Access tab of your own

`createQuickAccessTab` puts a tab of your own in the strip, after the performance tab, with an
icon, an accessible name and the panel it shows. The client draws it as one of its own: the strip's
button and its focus, the panel while the tab is selected, back to leave.

```tsx
import { createClientPlaces, createQuickAccessTab } from "@open-gaming-tools/steam";

const tab = createQuickAccessTab({ places: createClientPlaces(), id: "my-plugin" });
tab.show({ icon: <MyIcon />, label: "My plugin", panel: <MyPanel /> }); // "shown"
tab.show({ icon: <MyIcon />, label: "My plugin", panel: <OtherPanel /> }); // same place
tab.remove(); // when the plugin stops too
```

Draw the icon, the panel and the optional `title` above it with the client's React. The tab's key
comes from its `id` and stays the same in every start, so the client remembers the tab as it
remembers its own; give `key` to use one of your own instead. Neither moves when another entry has
it: the tab answers `key-taken`.

The tab stays through the lists the client makes anew; once the panel's root mounts again it asks
the places reader to read and returns when the root is found. `show` and `state()` answer `shown`,
`not-found` (the root not found yet), `key-taken` (an entry that is not the tab's holds its key),
`newer-copy` or `off`. After `remove` nothing of the tab stays in the client's list and nothing is
followed. `subscribe` tells each change of that state, once per change, also the ones that come
after `show` returned; it answers the remover.

```tsx
const stop = tab.subscribe((state) => console.log("tab", state)); // "not-found", then "shown"
```

The tabs made with the package, by every plugin and each with its own copy of the package, stay
together in one block after the performance tab; in a strip without it, after the client's last
tab. An entry another party keeps right after the performance tab stays ahead of the block. Inside
the block a lower `order` goes first, and among equal orders the one made earlier. A tab that comes
or goes leaves the others of the block in their order, and a tab in the strip is never moved, so an
entry another party puts there later sits between the performance tab and the block.

```tsx
import { createQuickAccessTab } from "@open-gaming-tools/steam";

createQuickAccessTab({ places, id: "first", order: 10 }); // first in the block
createQuickAccessTab({ places, id: "second", order: 20 }); // below it, whichever shows first
```

Two copies of one plugin that give the same `id`, such as an old copy that was never taken off,
share one tab: the one made later shows, and the other answers `newer-copy`.

## The space beside the panel

The Quick Access panel's window holds a room beside the narrow panel, which the client shows while
the panel is wide. `createQuickAccessSpace` opens it for a column of your own: it asks the client
for the wide state, tells where the room lies in the panel's window and gives the wide state back.

```tsx
import {
  type QuickAccessArea,
  createClientPlaces,
  createQuickAccessSpace,
} from "@open-gaming-tools/steam";

const places = createClientPlaces();
const space = createQuickAccessSpace({ places });

const placed = (area: QuickAccessArea): React.CSSProperties => ({
  position: "fixed",
  top: 0,
  left: area.left,
  width: area.width,
  height: area.height,
});

// Your panel draws in the panel window's document, where the room lies.
function MyPanel() {
  React.useEffect(() => void places.read(), []);
  const area = React.useSyncExternalStore(space.subscribe, space.area); // null while closed
  const [opened, setOpened] = React.useState<ReturnType<typeof space.open> | null>(null);
  return (
    <>
      {/* After the user's press: { ok: true, undo } or { ok: false, reason } */}
      <button onClick={() => setOpened(space.open())}>More</button>
      {area && (
        <div style={placed(area)}>
          <MyColumn onClose={() => opened?.ok && opened.undo()} />
        </div>
      )}
    </>
  );
}
```

`open()` needs the open narrow panel and the box the places reader found. It answers
`not-found`, `closed`, `taken` (the panel is wide already, and the room shows the client's own
content), `too-narrow` (the room is under the `minWidth` you give, or no room at all), `no-writer`
(the container that keeps the wide state is not where the package reads it) or `refused` (the
client threw as it was asked, or as the space began to follow it). Each leaves the panel narrow,
and `open()` never throws.

`state()` is `opening` until the client has drawn the panel wide, then `open` with its `area()`,
and `closed` again once the space ends: by `undo()`, or by the client when the panel closes, turns
narrow, its window turns too small or another tab of the strip is selected. `subscribe` tells each
of those. At its end the space turns the panel narrow again if it is still wide; a second `undo()`,
or one after the client ended the space, does nothing, so a panel the client turned wide later
stays wide. While the space is open it follows the box and the panel's window with observers of
its own, and takes them off at its end. Once it is closed, one thing alone can stay heard: the
panel's window after the panel shut over a menu, and only until that window hides.

A list or menu the panel shows over the space, as a dropdown of your column opens, does not end
it. The client turns the panel narrow as that menu hides; while the space is open, the space asks
the wide state back in the same turn, so the panel never draws narrow and nothing is told. A menu
that hides as the panel closes leaves the wide state to the client, and the space ends with the
panel.

The client hides that menu itself when the panel closes over it, but then leaves the focus in the
panel's hidden window: no window has it, and the controller's buttons open nothing. If that
happens with the space open, the space listens to the panel's window and, when it is hidden, has
the client give its main window the focus, as the client does after any other close. Most often
the space has ended by then; if the window was hidden before the menu, the request goes at once.
A menu of the panel's own shown without the space leaves the client the same way when the panel
closes over it.

## The menu folded to its tabs

`createQuickAccessFold` moves the Quick Access aside until only its column of tabs shows, for a
layer of your own, drawn in the main window over the client's, to use the room:

```ts
import { createClientPlaces, createQuickAccessFold } from "@open-gaming-tools/steam";

const places = createClientPlaces();
await places.read();
const fold = createQuickAccessFold({ places });

const folded = await fold.fold(layer, () => layer.remove()); // called once, however it ends
if (!folded.ok) console.log(folded.reason); // the menu is as it was: cover it instead
fold.unfold();
```

`fold` takes the focus to the selected tab and answers once the client moved the menu's window and
the tab has the focus. Refused with `not-ready`, the client cannot be read right now: ask again,
but it may last, so keep a way that does without folding. Refused with `no-focus`, the focus did
not reach the tabs or the user took it elsewhere first, as by pressing left right after the press
that asked: do not ask again until the user does. The focus is then back where it was, or stays
where the user took it. The fold ends, and your callback is called, when the menu closes or turns
wide, when the layer leaves the page, when the focus gets into the hidden content or the main
window changes size, and at `unfold()`. Right from the tabs does nothing meanwhile. Only one caller
folds the menu at a time.

The layer needs a width and a height as you call `fold`: without them it is refused with
`no-layer`. Make your React root in the layer itself. Touches on it stay in it, and a tap is a
click; it does not scroll by touch. The places reader's `measure()` tells the room: `narrow` is then
the tabs'.

## Native toasts

```ts
import { createNativeToasts } from "@open-gaming-tools/steam";

const toasts = createNativeToasts();
const sent = toasts.show({ title: "Library synced", key: "sync-42" }, (frame) => {
  // An element of the package's own, over the client's toast, in the toast window's document.
  frame.element.textContent = "Library synced";
  return () => frame.element.replaceChildren();
});
if (sent.ok) await sent.outcome; // "shown", "unknown" or "failed"
```

A toast hands the client one notification of a kind that opens its toast window with nothing drawn
in it, and the client's own queue decides when the window shows, as for its own toasts. Once the
client's toast names that notification, by the id the toast gave it, while the window shows, your
`draw` gets a frame laid over it, and the frame goes when the window hides, the client names
another notification or draws in its toast, or `durationMs` is over; the cleanup you answer is
called then.

`show` answers `{ ok: true }` once the client took the notification, or why nothing was handed over:
`unsupported` (no toast window that opens this way on this client: only the Deck shows it, and only
while the client's pieces have the form the package knows), `busy` (a toast of yours is pending or
shows, or the client's toast window shows a notification or another party's element), `duplicate`
(the `key` was taken), `empty` or `failed`. The `outcome` is `shown` only once the client named the toast's notification and the
frame was drawn; `unknown` when that did not happen within a second, since the client may show it
later or never; `failed` when the window could not be read or `draw` threw. After a failure, or
three toasts in a row the client did not name, the reader turns off. A new build of the client does
not stop the toasts: `report().unnamedBuild` tells that the package has no record of it, and there
the reader turns off when its first toast is not drawn within the second. It does not turn on again
by itself: while `report().off` is true, show a notice of your own instead. Nothing is sent again by
itself, and one toast at a time: `ready()` and `subscribe` tell when the client's window is idle.

The notification has no sound of its own. The client files it in its notification list, where it
draws no row, and counts it as unseen until the list is opened; the entry does not outlive a client
restart. At rest the reader holds nothing in the client.

## A toaster drawn for you

```ts
import { createNativeToaster } from "@open-gaming-tools/steam";

const toaster = createNativeToaster();
const sent = toaster.toast({
  title: "Library synced",
  body: "12 games updated",
  logo: "https://example.com/logo.png", // optional; left out when it does not load
  durationMs: 4000, // optional; the client's own time by default
  key: "sync-42", // optional; a key still waiting or taken before is refused
  onClick: () => openMyPage(), // optional; see below on presses
});
if (sent.ok) await sent.outcome; // "shown", "unknown", "failed" or "dropped"
else console.log(sent.reason); // "empty", "duplicate", "unsupported", "failed" or "stopped"
toaster.stop(); // when your plugin unloads
```

The toaster sits over the native toasts and takes what a plugin's toast says: a title, an optional
body, logo, duration, key and press, and draws it in the frame with plain DOM. Toasts are handed to
the client one at a time, in order. While the client's toast window is busy, up to five wait their
turn (`waitingMax` to change it); one more drops the oldest of them, and the report counts it. Once
the client's toasts turn out unsupported or fail, every waiting toast is dropped and the next is
refused; a key the client's toasts took is dropped alone. `ticket.end()` takes a toast out of the
queue, or its frame away. While nothing waits the toaster holds no listener and no timer; give it
`toasts` when you also show toasts of your own, so that both take turns.

The drawing is the client's own look first: the class names you give in `classes` (`panel`, and
optionally `logo`, `title` and `body`), else the class names on the client's own toast element,
each used only once the toast window's stylesheets name them and they paint a panel there. Without
them it falls back to inline styles close to the client's toast: a dark rounded panel, a white
title and a grey body clamped to two lines. `report().look` says which one the last toast took:
`given`, `client` or `fallback`. For the kind of notification the toasts hand the client, its own
toast element is an empty, clear box whose class paints nothing, so without `classes` the look is
`fallback`; `client` is there for a build whose toast element paints a panel. Pass `draw` to draw
a toast yourself instead; `onClick` still works.

With `onClick`, the frame takes presses: a pointer press, or Enter or Space when it has the focus.
The first press calls `onClick` once and ends the toast. A touch on a Steam Deck reaches the frame;
the toaster does not take the focus, so the gamepad's buttons do not. `report().clicks` is
`unconfirmed` until a press reaches a toast and `reached` from then on. Treat a press as a shortcut
and keep the action reachable in your own page too.

## The on-screen keyboard

```ts
import { createOnScreenKeyboard } from "@open-gaming-tools/steam";

const keyboard = createOnScreenKeyboard();

// After the user's press on your field: the client's keyboard shows, and its keys come to you.
const opened = keyboard.open(field, {
  onKey: (key) => setText((text) => (key === "Backspace" ? text.slice(0, -1) : text + key)),
  onEnter: () => send(),
  onClose: () => setTyping(false),
});
if (!opened.ok) console.log(opened.reason); // "not-connected", "no-keyboard" or "refused"
```

The client's keyboard manager makes a target for your field and shows its own keyboard, the one
its text fields open. Each key comes to `onKey` as the client gives it: the character typed, or the
key's name, such as `Backspace`; Enter comes to `onEnter`, or to `onKey` as `Enter` without it.
Nothing reaches the field by itself, so a field in the Quick Access panel works as one in the main
window does.

The keyboard stays open until you call `close()`, the user closes it, a field of the client's takes
it, or the focus moves from your field to another element; `onClose` tells each, once. Opening it
for another field of yours closes the first. `shown()` says whether the client's keyboard shows for
any field. While it is closed the package listens to nothing; the client keeps the last target it
showed the keyboard for, and the package leaves that target empty and saying its field takes no
keys.

## The app lifecycle

A third reader tells when apps start and stop, when the system goes to sleep and wakes, and when the
user goes idle or comes back, from the notices of the client's scripting object. It reads no tree
and needs no React.

```ts
import { createAppLifecycle } from "@open-gaming-tools/steam";

const lifecycle = createAppLifecycle();
const stop = lifecycle.subscribe((event) => {
  // { kind: "app.start", appId: 620, at: 1765000000000, exact: true }
});
lifecycle.running(); // the apps running now, with `since` for a start it heard
stop();
```

The first listener registers with the client, and the last one to leave takes every registration
off. Kinds: `app.start`, `app.stop`, `suspend`, `resume`, `active`, `idle`. An app's event carries
its id and, once the client's running list has named the app, its name.

An event is `exact` when the client told it. After a wake the reader reads the running list again
and tells what started or stopped meanwhile as not exact; a wake that came with no sleep notice is
told after a `suspend` dated from the clocks, not exact either. That `suspend` carries the time the
sleep began, so it can follow an event that carries a later one. An app the client keeps listing
for a moment after its stop is not taken for running again. `report()` names the notices the client
offers, in `notices`, and the ones registered now, in `registered`; a kind whose notice is missing
never comes.

`notices` in the options lists what the reader registers for: `lifetime` (starts and stops),
`suspend`, `resume` and `activity` (`active` and `idle`), all four by default. A notice left out is
never registered. Its events then come only as another notice infers them: a wake still dates a
sleep the clocks showed and still reads the running list again.

```ts
import { createAppLifecycle } from "@open-gaming-tools/steam";

const apps = createAppLifecycle({ notices: ["lifetime", "suspend", "resume"] });
```

The client keeps a single listener for the user's activity: whoever registered for it last hears it.
When anything else in the client registers for it after the reader did, another reader included,
`active` and `idle` stop coming to the earlier one, and nothing tells it so. A reader that leaves
`activity` out never takes it from anyone. Starts, stops, sleeps and wakes reach every reader.

`launch(appId)` asks the client to start an app, a shortcut included, as its play button does. It
answers `{ ok: true }` once the client took it, or `unknown-app`, `not-offered` or `refused`; the
client then starts the app, or tells the user why not, on its own, and the start comes as an
`app.start` event. `report().launch` says whether the client offers the call.

```ts
lifecycle.launch(620); // { ok: true }
```

`createAppFront` brings an app that is already running back to the front, as the client's resume
button does:

```ts
import { createAppFront } from "@open-gaming-tools/steam";

const front = createAppFront({ isGameMode: () => true }); // you know where your code runs
front.offered(); // whether the client has all this needs
front.check(620); // { ok: true }, or why this app cannot be brought now
await front.bring(620); // { ok: true } once the app is in front
```

It works in SteamOS's game mode only, and not in VR. The package does not tell that by itself: say
so in `isGameMode`, which is asked each time. Left out, or with anything but `true`, nothing is
offered. Call `bring` for something the user just asked for. It closes the side menu open, which is
all it does for an app that only the menu covers, and leaves an app in front as it is.

`check` and `bring` answer why not before the client is asked for anything: `not-game-mode`,
`not-offered` (the client lacks something this needs), `not-running`, `closing` or `not-ready` (in
any other state). One app of the store's, with one overlay window at most, is what this is for: with
more apps running it answers `several-running`, for a shortcut `shortcut`, and with more windows
`several-windows`. `bring` also answers `refused`, when the client threw, or `not-in-front`, when
the app was not in front two seconds later.

## Client settings

A fourth reader gives how long the client waits without input before its own screensaver shows and
before it suspends the device, plugged in and on battery, in seconds, and sets them when you ask. It
also tells whether the screensaver shows now. It reads the client each time you ask, keeps nothing
and registers nothing.

```ts
import { createClientSettings } from "@open-gaming-tools/steam";

const settings = createClientSettings();
settings.screensaverTimeouts(); // { onPower: 300, onBattery: 120 }, 0 for never
settings.setScreensaverTimeouts({ onPower: 0, onBattery: 0 }); // { ok: true }
settings.suspendTimeouts(); // { onPower: 0, onBattery: 600 }
settings.screensaverShown(); // false
```

A side the client does not hold is left out, and with neither the answer is `undefined`. A write
sends the sides you give in one message to the client, once each is a whole number from 0 to
2,147,483,647 and the client holds it; otherwise nothing is sent and the answer says why:
`nothing-given`, `out-of-range`, `unknown-setting`, `no-writer` or `refused`. `{ ok: true }` means
the client took the message: its store shows the new values once the client has applied them, so a
read right after may still give the earlier ones. To give the user's timeouts back later, keep what
you read before you write. `setSuspendTimeouts` works the same way and changes when the device
sleeps, so send it only what the user chose.

`screensaverShown()` is `true` while the client's gamepad navigation holds its screensaver popup's
tree mounted, and `undefined` when the client offers no gamepad navigation to tell it by.
`slideshowScreenshots()` gives the choice of screenshots the client's slideshow screensaver shows,
as the client keeps it. `report()` says whether the client holds the store, which sides it holds
for each timer, whether it offers the write and the navigation, and whether it holds the
screensaver's own settings.

## Client stores

More readers give what the client's stores and scripting object hold, one family each. They share
one way of working: each takes `{ global }`, the object the client keeps them on, the global one by
default; each ask reads the client anew and answers a frozen copy, with a field the client does not
hold, or holds as another kind, left out; nothing throws, and a promise never rejects. A reader with
a `subscribe` registers with the client for its first listener and takes the registration off with
its last. Each has a `report()` that says what the client offers now, apart from what it answers.

### Apps

```ts
import { createAppDetailsStore, createAppStore } from "@open-gaming-tools/steam";

const apps = createAppStore({ storeCategories: [28] });
apps.overview(620); // { appId: 620, name: "Portal 2", installedHere: true, minutesPlayed: 754, … }
apps.overviews(); // every app the store lists
apps.overviews(["name", "installedHere"]); // with these fields and the id alone
apps.tagName(492); // "Indie"
apps.libraryTags(); // { tags: [{ id: 492, name: "Indie", apps: 31 }, …], apps: 240, … }
await apps.achievements(620); // [{ achieved: true, name: "…", unlockedAt: 1734700000, globalPercent: 12.5, … }, …]
const read = await apps.achievementsRead(620);
if (read.state === "read") console.log(read.achievements.length); // else "none" or "unread"
apps.isPrivate(620); // false, true, or undefined while the client does not know
const stop = apps.subscribe(() => console.log("an overview changed"));
const stopUnlocks = apps.subscribeUnlocks((appId) => console.log("unlocked with", appId, "running"));

const details = createAppDetailsStore();
await details.requestDetails(620); // asks the client to load them
details.details(620); // { developer: "Valve", assets: { header, heroAddress, … }, … }
await details.requestDescriptions(620);
details.descriptions(620); // { short: "…", full: "…" }
```

`achievements` gives each of the signed-in user's achievements in an app as the client answers it:
whether it is unlocked and, where the answer holds them, its id, name, description, icon, whether
the app hides it, when it was unlocked (seconds since 1970), the share of Steam's players who
unlocked it (0 to 100) and, for one that counts progress, where the user is. The list holds them
all, so its length is the app's total; only one the client gives no id for is left out. So is a
member the answer lacks. Which to show next, the rarest one or a bar of them is the caller's.
`subscribeUnlocks` tells each time the client announces an unlock, as it does in a running game,
with the id of the app running then, left out when none or several are. The id comes from the list
of running apps, not from the notice, so the achievement may be another app's, as when the notice
comes late: read the app's achievements again to see.

`achievements` is undefined both for an app without achievements and for one the client gave no
answer for. `achievementsRead` says what is known: `read` comes with the list, never empty; `none`
is a Steam game the client answers has none, when its features in the store name none either;
`unread` is everything else. The features alone never give `none`, since some games with
achievements lack theirs. Most apps without achievements are `unread`: the client answers for them
as it does when it fails. So an `unread` may never change, and asking again right away gives the
same: ask once a session, again only after an unlock notice or a play of that game, and do not show
it as an app without achievements.

`libraryTags` gives each of the store's tags the library's apps carry, by ascending id, with its
name in the client's language and how many apps carry it. Every app the client lists counts, hidden
ones and tools included. `tagged`, `untagged` and `unread` add up to `apps`: an app in `unread` is
one the client gave no list for, or one that could not be read, which does not mean it has no tags.
A tag the client has no name for comes without one, and `unnamed` counts those. The answer is
undefined while the client lists no app. It reads every app at each ask, so keep the answer while
you draw from it.

`isPrivate` tells whether the user marked an app as private. It is `undefined` until the client has
the account's list, as right after a start or with no network, and that is not a no: leave such an
app out wherever someone else could see it. `subscribe` tells when the list comes or changes.

`installed` is the client's own mark, which an app installed on another of the account's devices has
too; `installedHere` is true only when this device's copy is installed. Read `installedHere` to
show or launch what is here.

`overview` and `overviews` read every field of an app unless you name the ones you use, and the
client is then asked for no other. A read of the whole library costs what its fields cost: with a
large one, name them, or take the ids with `overviews([])` and read the apps a few at a time with
`overview(appId, fields)`.

An overview whose client object keeps no list of store features is asked for the ones in
`storeCategories`, one at a time. `details()` and `descriptions()` give only what the client has
already loaded: ask it to load first, then read. The art comes as the client names it: `header` and
`logo` are file names, which may start with a folder of the client's (`<hash>/library_header.jpg`),
while the art behind the page comes as a whole address in `heroAddress`, with its blurred form in
`heroBlurAddress`; `hero` holds a file name only when the client gives one.

```ts
import { createAppLanguages } from "@open-gaming-tools/steam";

const listed = createAppLanguages();
listed.languages(620); // ["en", "de", "fr", …, "pt-BR", …]
listed.support(620, "pt-BR"); // "supported"
```

`createAppLanguages` tells the languages the library's games come in, from what the client has
loaded, with no network. The client lists a language when a game has *any* of the interface, the
audio or the subtitles in it, not which: `"unsupported"` means none of the three. `"unknown"` is
never a no: it is the answer for a shortcut, for an app outside the library and for a language the
client itself does not come in. Languages are BCP 47 tags, with `pt-BR` and `pt-PT`, or `es` and
`es-419`, apart.

```ts
import { createStoreLanguages } from "@open-gaming-tools/steam";

const store = createStoreLanguages({ known }); // what known() gave before, if you kept it
if (online) await store.requestOverNetwork([1145360]);
store.support(1145360, "pt-BR"); // { interface: "supported", audio: "unsupported", … }
store.languages(1145360); // { at: 1782000000000, complete: true, audio: ["en"], … }
store.known(); // { version: 1, apps: { … } }, ready for JSON
```

`createStoreLanguages` tells the interface, the audio and the subtitles apart, for games in or out
of the library. `requestOverNetwork` is the one call that goes to the network: the client asks Steam's
store. Whether the user lets you go online is yours to check first. It asks only for apps it has no
table for, or whose table is older than `olderThan`, and `signal` calls it off. It never rejects;
when an ask fails, or the store gives nothing for an app, the app keeps the table it had, and with
none reads `"unknown"`. Each reader asks on its own, so make one and share it.

The reader keeps its tables in memory, each with the time it came (`at`). It writes nothing to disk:
`known()` gives them all as a plain object, about 200 bytes an app, to keep where you like and hand
to the next reader as `known`. `subscribe` tells which apps have a new table. A language the package
has no tag for keeps Steam's number, as in `und-x-steam-more-56`; that table reads
`complete: false`, and a language missing from it is `"unknown"`.

```ts
import { APP_ART_ORIGINS, createAppArt } from "@open-gaming-tools/steam";

const art = createAppArt();
art.art(620); // { portrait: […], header: […], header2x: […], hero: […], logo: […], … }
const stop = art.subscribe(620, () => console.log("the art of 620 changed"));
APP_ART_ORIGINS.store; // ["https://shared.steamstatic.com", …]
```

`art()` gives each kind's addresses in the order the client's library tries them: the user's own
images the client says it found, at the time they last changed; then the client's copies, at their
version; then the store's, at the time its art changed. `header2x` is the header drawn large: the
store's file at twice the size comes before the rest. The details' file names and hero address
count once the client has loaded them, so ask for the details first where they matter. A shortcut
the user added gets no store address. `art()` is the art of an app of the library: an item the
client shows from the store, as in the Home's store blocks, carries its own art addresses, which
`art()` does not build. `subscribe()` tells the listeners of one app once what that
app's art is made from has changed and settled. The client may write those fields a moment after it
says an overview changed, as when the user sets a first image of their own; one change is told
once, when `art()` already gives the new addresses. The client also tells its overview notice once
as it is registered, with every overview: that first notice is the art the listeners start from and
brings no reads after it, unless the art moved between `subscribe()` and the notice, which is then
told like any other change. The client gives no way to take that registration off, so it stays until
the client restarts; once the last listener of the reader leaves, the function the client keeps
reaches nothing of the reader, no list and no listener, and no timer or read is left. A listener
that comes after that reuses the same registration, which the client does not call again, so the
next notice is a change like any other.

`APP_ART_ORIGINS` gives, as data, the origins every one of those addresses starts with: `client`,
the client's own, where the user's images and the client's copies load from, and `store`, the
store's and then its mirror. The addresses are built from the same values, so a list of where an
app's art may load from needs no copy of them.

### Collections

```ts
import { createCollectionStore } from "@open-gaming-tools/steam";

const collections = createCollectionStore();
collections.ready(); // true once the client has filled its list of every app
collections.collections(); // [{ id: "favorite", name: "Favorites", dynamic: false, appIds }, …]
collections.collection("favorite");
collections.hidden(620); // false
collections.subscribe(() => console.log("the collections changed"));
```

`collections()` lists the user's own collections, then the one of the apps installed here, and is
empty until `ready()`. `appIds` holds every app of a collection, `visibleAppIds` the ones it shows.
`subscribe` tells as the client takes in a change of the user's collections, made here or on another
device; one change may tell more than once, so wait a moment before you read them all. What is
installed here changes with no notice of this one: the app store's `subscribe` tells that. Where the
client offers no notice, `report()` says `notices: false`.

#### Changing a collection

```ts
import { createCollectionEditor } from "@open-gaming-tools/steam";

const editor = createCollectionEditor();
const name = "Backlog";

// Ask the user first: the change reaches every device of the account.
if (await confirmWithUser(`Make the collection "${name}"?`)) {
  const made = await editor.create(name, appIds);
  if (!made.ok) tell(made.reason); // "name-taken", "unconfirmed-build", …
  else if (made.result === "partial") tell(`${made.left.length} games were left out`);
}
```

The editor changes the static collections the user made: `create(name, appIds?)`,
`rename(id, name)`, `add(id, appIds)`, `remove(id, appIds)` and `delete(id)`, with the ids
`createCollectionStore` gives. Each is made only when you ask, one after the other, and its answer
is read back from what the client keeps: `done`; `no-effect` when it was kept already; `partial`
with the apps `left` out, such as ones the client does not know; or a reason. The promise never
rejects. `failed` comes when nothing asked was read back within two seconds, which does not prove
that nothing changed: read the collection again before you ask again. The client's own object may
show an app or a name it did not save, and saves it with the collection's next change.

`createDynamic(name, filter)` makes a collection the client keeps filled by itself, on every device:

```ts
await editor.createDynamic("Great on the Deck", {
  features: { all: ["deck-verified"] },
  tags: { any: [492, 19] }, // the store's tag ids
  states: { all: ["never-played"] },
});
```

An app must pass every part given: `states`, `features`, `tags`, `languages` and `categories` (the
store's ids), each with `all` or `any` of its options. The filter takes only what the client's own
chooses exactly; anything else, such as a name, VR support or a kind of app, is `not-exact` and
nothing is made. It looks at every app the client lists in the library, so tools, videos and
non-Steam games that pass are in the collection too. A tag or a category no app has makes an empty
one. `installed` and `ready` are those of the device that shows it. The other
changes refuse a dynamic collection.

Favorites, hidden games, the client's other collections, a partner's and the dynamic ones are
refused before anything is called. So is a name another collection has, in any case and by any
language's rules for it: the client deletes the older of two collections made under one name. When
the collections or their names cannot all be read, nothing is made (`not-ready`). The editor asks
for no confirmation and undoes nothing; both are yours.

The client keeps a non-Steam game's place in a collection on this device alone, and does so for
every one the collection holds when it saves the collection. For those, `done` is what the client
holds for this device. `report()` says whether the package has a record of this client build on this
system, one for `createDynamic` and one for the others, and which of the changes the client offers.

### The account, friends and downloads

```ts
import {
  createAccountStore,
  createDownloadQueue,
  createFriendStore,
} from "@open-gaming-tools/steam";

createAccountStore().user(); // { steamId: "76561198000000000" }
createAccountStore().clientCountryCode(); // undefined, or "NO"
await createAccountStore().connectionCountry(); // "NO"
await createAccountStore().country(); // "NO"
createAccountStore().accounts(); // [{ steamId: "76561198000000000", personaName: "Ana" }]
createFriendStore().friends(); // [{ steamId, name: "Ana", state: "online", inGame: true, … }]

const downloads = createDownloadQueue();
downloads.items(); // [{ appId: 620, active: true, paused: false, completed: false, queueIndex: 0 }]
downloads.progress(); // { appId: 620, percent: 42.5, secondsLeft: 90, bytesPerSecond: 1000000 }
const stop = downloads.subscribe(() => console.log(downloads.items().length));
```

`user()` is `undefined` while nobody is signed in, and `friends()` until the client has made its
list. `accounts()` gives the accounts the client keeps on this device to sign in with, each once,
with the persona name only when the client holds one; it is `undefined` while the client holds no
such list, and `subscribe` tells when the kept accounts may have changed. A country, the user's or
the client's, comes only when the client holds one, and its current builds hold none;
`connectionCountry()` is the country the client places its connection to Steam in, by the network
address, as two letters. `country()` is the signed-in account's country in capitals: the user's
or the client's when it holds one, the connection's otherwise, and `undefined` while nobody is
signed in.
`lastSeenPlayingAt` is when the client saw the friend stop playing, in milliseconds since the epoch;
the client sets it only for a stop it sees, not one from before it started.

The queue is this device's, in the client's order: the item `active` is the one downloading,
`queueIndex` places the queued ones, and `completed` the ones finished since the client started,
with `completedAt` in seconds since 1970. `progress()` is the current download as the client's
overview tells it, `percent` from 0 to 100; a field the client gives as none, such as a time left of
-1, is left out. `subscribe` tells each time the client's downloads store says its queue changed,
registering with its first listener and taking the registration off with its last.

```ts
import { createScheduledUpdates } from "@open-gaming-tools/steam";

const updates = createScheduledUpdates();
updates.isScheduled(620); // true, false, or undefined while the client's queue cannot tell
const stop = updates.subscribe(() => console.log("something was scheduled, or no longer is"));
```

An update is scheduled while it has a date and is out of the queue, even a date already past. One
that waits in the queue, downloads, is paused with no date or is done is not scheduled. `undefined`
is not a no: leave the app out of both "scheduled" and "not scheduled". An app's `displayStatus` is
apart from this and may say something else.

### Presence

```ts
import { createFriendStore } from "@open-gaming-tools/steam";

const friends = createFriendStore();
friends.friends()?.filter((friend) => friend.state === "online").length;
friends.self(); // { steamId, name: "Me", state: "away", avatarUrl: "https://…" }
friends.groups(); // [{ id: 4, name: "Raids", memberIds: ["76561198000000000"] }]
const stop = friends.subscribe(() => console.log("a presence changed"));
```

Each friend comes with the SteamID64 the client gives, the name they show, the nickname the user
gave them, their `state` (`offline`, `online`, `busy`, `away`, `snooze`, `looking-to-trade`,
`looking-to-play` or `invisible`), whether they play now, and their avatar's address as the client
makes it. A friend who shows as invisible reads `offline`, as the client gives it. `self()` is the
user as others see them, and `groups()` the groups the user made, each with its friends' ids. The
reader only reads: it never changes a presence. `subscribe` registers with the client's notices of
a presence or a game changing for its first listener, and takes them off with its last.

### Screenshots and roaming storage

```ts
import { createRoamingStorage, createScreenshots } from "@open-gaming-tools/steam";

const screenshots = createScreenshots();
const count = (await screenshots.count()) ?? 0;
await screenshots.range(0, Math.min(count, 10) - 1);
// [{ appId: 620, path: "screenshots/…/1.jpg", address: "https://…/1.jpg", thumbnail: "https://…", takenAt, width, height }]
await screenshots.last(); // the last one taken
const stopShots = screenshots.subscribe(() => console.log("a screenshot was taken"));

await createRoamingStorage().read("my-plugin.settings"); // the text, or undefined
```

Both ask the client each time and settle to `undefined` when it gives nothing. A range includes
both ends, in the client's numbering, which is not by time: sort by `takenAt` for the newest.
`address` and `thumbnail` are the whole addresses an image of the client's page loads, the picture
and the client's smaller copy of it; `subscribe` tells each screenshot taken.

`createRoamingStorage` only reads, any key. To keep texts of your own for the account, make keys
under a prefix of yours:

```ts
import { createRoamingKeys } from "@open-gaming-tools/steam";

const keys = createRoamingKeys({ prefix: "my-plugin." });
keys.report(); // { read: true, write: true, remove: true }
await keys.write("my-plugin.settings", '{"rows":3}');
await keys.read("my-plugin.settings"); // '{"rows":3}', or undefined when this client has none
await keys.remove?.("my-plugin.settings"); // no `remove` while the client offers none
```

The client keeps the text for the signed-in account. A write that settles says this client reads it
back. Keys that differ only in case are the same key. Removing a key that is not there settles too.
Every plugin shares the same keys, so name yours in the prefix and end it with a separator; one that
reaches the client's own keys is refused.

For keys that share no prefix, give their exact names instead. Everything else works the same:

```ts
import { createNamedRoamingKeys, isClientRoamingKey } from "@open-gaming-tools/steam";

const named = createNamedRoamingKeys({ names: ["my-plugin", "my-plugin-layout"] });
await named.read("my-plugin-layout"); // the text, or undefined when this client has none
isClientRoamingKey("showcases.mine"); // true: a name or a prefix to turn down beforehand
```

A key is taken only as the list has it. In another case, or with a space more or less, it is
refused, although the client takes two cases for one key. A blank name or one of the client's own is
refused even in the list, and the other names still work.

A change made on another device of the account's shows here only after this client restarts, and the
first restart may not bring it. So `undefined` says this client has no such key, not that it was
never written: do not write a default only because a read gave `undefined`. A text you read may be
older than the other device's, and your write may take the place of a newer one.

Here a failure is told apart from a key the client does not have: every call rejects with an error
whose `reason` is one of these.

| `reason` | |
|---|---|
| `bad-key` | the key is outside your prefix or names, or is one you cannot use (below) |
| `bad-text` | what was given to write is no text |
| `not-offered` | the client lacks a call it needs |
| `account-changed` | the account the call was asked for is not signed in; a change may have been made in either account |
| `refused` | the client said no; its own words are the error's `message` |
| `unconfirmed` | the client gave no text, or the key does not read as asked after a change |

A key you cannot use is a blank one, one of the client's own, or the beginning of one of those, as
`library` or `s`; the same goes for a prefix.

The `message` and the `cause` may hold what the client says of the account: log only the `reason`.
A change that failed is never made again for you. The changes asked of one object are made in order,
each waiting for the one before with no time limit; two objects do not wait for each other.

### The battery, the system and controllers

```ts
import { createBattery, createControllers, createSystemInfo } from "@open-gaming-tools/steam";

const battery = createBattery();
battery.subscribe((report) => console.log(report.level)); // 0 to 1
battery.last(); // { hasBattery: true, state: 1, power: 1, level: 0.82 }

const system = createSystemInfo();
await system.info(); // { osVariantId: "steamdeck", steamVersion: 1765000000 }
system.subscribeDisplay(() => console.log("the display changed"));

const controllers = createControllers();
controllers.counts(); // { bound: 1, unbound: 0 }
controllers.subscribe(() => console.log(controllers.counts()));
```

The client tells the battery only by its notice, so `last()` is `undefined` until a listener has
heard one. A registration the client gives no way to take off, the battery's or any other, is kept
for as long as the reader lives and never made twice. `info()` leaves out a field the client does
not give: its current builds give neither `steamUiVersion` nor `clientVersion`.

### The main window and the client's texts

```ts
import {
  createClientAddresses,
  createClientTexts,
  createMainWindow,
} from "@open-gaming-tools/steam";

const main = createMainWindow();
main.view(); // the main window, with its document
main.path(); // "/library/home"
main.sideMenu(); // 0 while no side menu is open
main.subscribe(() => console.log(main.path()));
main.closeSideMenus(); // { ok: true }
main.open("/library/app/10"); // { ok: true }; back() shows the page before again
main.openApp(620); // the app's page, as the library shows it
main.openCollection("favorite"); // a collection's page, by the id the collections reader gives
main.openWeb("https://store.steampowered.com/specials/"); // in the client's own web view
main.back();
main.focusOn(element); // the controller's focus on an element of the main window

createClientTexts().text("#Settings_Title"); // the client's text in the user's language
createClientAddresses().address("StoreFrontPage"); // an address the client keeps by name
```

The client may make its main window again, so every ask reads it anew; a listener stays with the
window it was registered on until the last one leaves. The moves hand the window and its menus one
call each, the same ones the client's own buttons make, and answer `{ ok: true }` once the client
took it, or the reason it sent nothing: `no-window`, `bad-path` (not a path of the client's pages,
one that starts with a single `/`, not an app id or no collection id), `not-focusable`,
`not-offered` or `refused`.

`focusOn` moves the controller's focus from wherever it is, the Quick Access included, to an element
of the main window or to the nearest focusable element around it. The element must sit inside the
client's gamepad navigation, as the client's own rows and cards do; one outside it, or in another
document, is `not-focusable`, and a focus the client turns down is `refused`.

For an element of any other document of the client, the Quick Access panel's included, and for a
move that tells whether the focus is there after it, use the native focus below.

A text the client does not know, which it answers with the token itself, is `undefined`.

`sideMenu()` gives the client's own number for the open menu; the side menus' reader below gives its
name.

### The client's screens

```ts
import { createClientScreens } from "@open-gaming-tools/steam";

const screens = createClientScreens();
screens.screens(); // ["downloads", "friends", "screenshots", "storage", "power", "achievements", "store"]
screens.open({ screen: "downloads" }); // { ok: true }
screens.open({ screen: "achievements", appId: 620 });
screens.open({ screen: "store", appId: 620 });
screens.open({ screen: "store", list: "wishlist" }); // or "specials"
screens.addressOf({ screen: "power" }); // "/settings/power"
```

Each screen opens as the client's own menus open it, so the client's back returns to where the user
was: the downloads, friends, screenshots, storage and power screens and an app's achievements are
pages of the main window, by the paths in `CLIENT_SCREEN_PAGES`, and the store's pages open in the
client's web view from the addresses the client keeps for them. `screens()` leaves out what the
client does not offer now; a move answers as the main window's do. When to open one is yours: never
move the user away from what they are looking at.

### Install folders

```ts
import { createInstallFolders } from "@open-gaming-tools/steam";

const folders = createInstallFolders();
folders.list(); // [{ index: 0, drive: "/home", isDefault: true, mounted: true, fixed: true, capacityBytes, freeBytes, apps: 7 }, …]
folders.defaultFolder(); // the one new apps go to
const stopFolders = folders.subscribe(() => console.log(folders.list()?.length));
```

Each folder comes as the client's install folder store keeps it: its path, the label the user gave
it, its drive, whether the client installs new apps into it, whether its drive is mounted and fixed
(a drive that comes out is not), the drive's size and free space as the client last read them, the
bytes its apps take and how many apps it holds. `subscribe` tells when the client says a folder was
added, taken off or changed.

### The language and the time zone

```ts
import { createClientLocale } from "@open-gaming-tools/steam";

const locale = createClientLocale();
locale.language(); // "pt-BR"
locale.timeZone(); // "Europe/Lisbon"
locale.timeFormat(); // "24h"
const stop = locale.subscribe(() => console.log(locale.language(), locale.timeZone()));
```

`language()` is the language of the client's own texts, as a BCP 47 tag, whatever the system's or
the browser's is. It is `undefined` when the client names none, or one the package has no tag for:
use your own default then. `timeZone()` is the system's, by its IANA name. `timeFormat()` is `12h`
or `24h` as the client shows the time, from its own choice, and `undefined` where it holds none:
format by the language's convention then. `subscribe` tells a change of any of them, by the
client's notices, when the main window comes back into view and when the device wakes. A client that starts its interface again to change the language makes the page anew:
make the reader again there. `report()` says what the client offers.

### Less motion

```ts
import { createReducedMotion } from "@open-gaming-tools/steam";

const motion = createReducedMotion();
motion.reduced(); // false
const stop = motion.subscribe((reduced) => console.log(reduced));
```

`reduced()` is `true` when either the client's own setting or the system's preference asks for less
motion, `false` when neither does, and `undefined` when neither can be read. `subscribe` tells the
answer each time it changes: with both asking, nothing is told until the last of them stops. It
hears the client's and the system's notices, and reads again when the main window comes back into
view and when the device wakes.
`report()` says which of the two was found and which one asks.

### The side menus

```ts
import { createSideMenus } from "@open-gaming-tools/steam";

const menus = createSideMenus();
menus.open(); // null, "main-menu" or "quick-access"
menus.shown("quick-access"); // false
const stop = menus.subscribe(() => console.log(menus.open()));
await menus.openQuickAccess(); // { ok: true, wasOpen: false }
```

`open()` reads the main window's menu store at each ask, and is `undefined` when the client holds
none. `subscribe` finds the two menus' windows for its first listener and listens to each showing
and hiding, and stops with its last; nothing is followed while nobody listens. `report()` says
which windows it found. The main window's `sideMenu()` gives the client's own number for the same
menu.

`openQuickAccess()` opens the Quick Access over any page of the main window, at the tab the client
chooses, and answers once it is known: `{ ok: true, wasOpen }`, or the reason it did not open.
Nothing was asked of the client for `no-window`, `not-offered`, `other-menu` (the main menu is open)
or `closing` (the Quick Access is still closing); `refused` is a call that threw, and `not-opened` a
menu that did not open within a second. The menu has the controller once it opens, so call it for
something the user just asked for. A menu already open is left as it is, with its focus, and one the
user closes is not opened again.

## The native focus

```ts
import { createNativeFocus } from "@open-gaming-tools/steam";

const focus = createNativeFocus();
focus.focus(button); // { ok: true }: the controller's focus is on the button
focus.focus(button, { by: "controller" }); // asked as the user's own move would be
focus.holds(button); // true
focus.current(button.ownerDocument); // the element with the focus, or null
focus.report(); // { controller: true }
```

`focus` moves the controller's focus to an element in whatever document of the client it sits,
through the navigation node the client keeps for it: the one the component that drew it keeps or,
without one, the one a provider above it gives for the nearest focusable element around it. When the
client's active navigation context cannot reach that node, as on a client that starts cold, the
node's own context becomes the active one first; in a window without the system's focus, as one
behind another, it is made inactive again once the focus has moved, so the navigation is left as
it was. With the navigation in another tree, as with the Quick Access or a side
menu open, the node's tree becomes the active one and the menu closes. In a window without the
system's focus the element takes the document's focus too, so the window gives the focus back to
it, not to the element it had, once it gets the system's focus. The client is told the application
asks for the focus, or the controller with `by: "controller"`.

It answers `{ ok: true }` only when the focus is then on the element: the document's focus is on it
or inside it, where the node answers it the node says it has the focus, and no other tree of the
node's navigation context is the active one while the node's is not. Otherwise it says why:
`detached` (not in its document), `not-focusable` (no node for it or around it), `refused` (the
client turned the focus down or threw) or `not-held` (the client took the request but the focus is
elsewhere after it). `holds` makes the same check without moving anything, so with a side menu open
no element of the window behind it holds the focus. `current` gives the element with the document's
focus or, with the focus on the page itself, the one the navigation marked, and null while another
tree has the controller. The client marks an element only while the controller's input can take a
focus; at rest no element carries the mark, so with the document's focus on the page itself
`current` is null.

It is only the mechanism. When to move the focus, to which element, where it was before, and what
to scroll are the caller's: a library such as `@shelveslabs/ui` keeps that behaviour, and a host can
hand `focus` to it as its focus request (`moveTo: (el) => focus.focus(el).ok`). Each surface is its
own case: a node and its context are read where the element sits, and a build that draws one surface
without them gives `not-focusable` there.

## Current players

```ts
import { createCurrentPlayers } from "@open-gaming-tools/steam";

const players = createCurrentPlayers();
await players.read(620); // { ok: true, count: 4512 }
await players.read(0); // { ok: false, reason: "bad-app" }
players.address(620); // the address one read asks
players.report(); // { fetch: true }
```

`read` asks Steam's public Web API how many people play a Steam app right now
(`ISteamUserStats/GetNumberOfCurrentPlayers`, which takes no key), once per read. It keeps nothing
between reads and asks nothing by itself: how often to ask, what to keep, a trend and when to stop
are the caller's. Steam updates the number every few minutes, so asking more often gives nothing new.

It answers `{ ok: true, count }`, or why there is no count: `bad-app` (not a Steam app id),
`unreachable` (the ask did not reach Steam or its answer could not be read, an abort included),
`refused` (Steam answered with an error status and nothing of its own) or `no-count` (Steam gave no
count, as for an app it does not count). An app need not be owned to be counted, and a free one is.
Pass `signal` to end an ask early.

It asks with the global `fetch`. A client page may not be allowed to ask Steam's Web API across
origins; a host that can ask from outside the page passes its own function as `fetch`.

## Wishlists

```ts
import { createAccountStore, createWishlist } from "@open-gaming-tools/steam";

const wishlist = createWishlist();
await wishlist.session(); // { ok: true, items: [{ appId: 620 }, { appId: 400 }] }
const user = createAccountStore().user();
if (user) await wishlist.account(user.steamId);
// { ok: true, items: [{ appId: 620, addedAt: 1765000000 }, …] }
```

`session()` asks the store for the signed-in user's wishlist with the session the client keeps
signed in: the app ids in the store's order, with no dates.
`account(steamId)` asks Steam's public Web API (`IWishlistService/GetWishlist`) for an account's,
each app with when it was added, in the same order. Each read is one ask and keeps nothing; prices
are not here. A read answers `{ ok: true, items }`, or why there is none: `bad-account`,
`unreachable`, `refused` or `no-list`. Both ask with the global `fetch` unless you pass your own.

## The client's React

A plugin that is not handed the client's React can read it, and React DOM with it, where the page
holds them on its global object (`SP_REACT`, `SP_REACTDOM`). The client's builds that load as
modules do not set them; they are there when something else loaded in the page put them there, and
the reader says `not-held` when nothing did. On those builds, with no host and nothing else in the
page, there is no React to read: the router and the mount root are found, but pages, mounts and
sections draw nothing until a host hands its plugins the client's React.

```ts
import { createClientReact } from "@open-gaming-tools/steam";

const client = createClientReact();
const React = client.react() as typeof import("react") | undefined;
const dom = client.dom();
const portal = React && dom?.createPortal(React.createElement(MyPanel), element);
```

React is handed out only once the client's mounted tree confirms it is the copy the client draws
with: its classes extend that React's bases, and its elements carry the marker it makes. React
DOM comes only with it, when it holds `createPortal` and gives the same version, and `createRoot`
comes with it only where that React DOM holds it: `report().roots` says so. On the builds that load
the client as modules it does not, so draw into the client's tree with a portal. `report()` says
what is missing: `not-held`, `no-tree`, `not-clients-react` or `other-version`. A plugin that
already has the client's React passes it to `createClientUi` as before.

## Pages of your own

`createClientPages` puts a page of your own on a path of the client's router, and frames the pages
the client draws. A page is drawn with the client's React wherever the main window shows its path,
so `createMainWindow().open(path)` opens it as it opens the client's own pages:

```tsx
import { createClientPages, createMainWindow } from "@open-gaming-tools/steam";

const pages = createClientPages({ react: React });
const page = pages.page("/my-plugin", () => <MyPage />); // "added", or "waiting" for the router
createMainWindow().open("/my-plugin");

const home = pages.frame("/library/home", (page) => <MyHome>{page as React.ReactNode}</MyHome>);
pages.subscribe(() => console.log(page.state(), home.state()));
page.remove(); // nothing of it stays
pages.stop(); // every page and frame of this reader
```

The A that opens a page does nothing in it: when an A comes as the page shows, before anybody could
have read it, it is used up, and the next one counts, as does the first after any other button. For
a page drawn some other way, or one that shows something else at the same path, `ignoreStrayPress`
does the same from the moment it is called:

```ts
import { ignoreStrayPress } from "@open-gaming-tools/steam";

const stop = ignoreStrayPress(element.ownerDocument); // as the page mounts, or as it changes
stop(); // as it leaves
```

The router is the record of the client's tree whose props hold its list of routes: elements that
each name the path they answer to in their `path` prop. Of those the package takes the one drawn in
the main window with the most routes, when it can write its list and the record renders again on
its own. A page is a route element of the same type as the client's, put first in that list; the
record is then asked to render again, and reads the list with the page in it. A frame gets the
page a route of the client's draws as its `children`, with the path it was asked for, and answers
the page to draw in its place; the package puts an element of its own right before the client's,
which draws the client's route with that page in it.

The package takes nothing of the client's route away, so a frame gets on with another program that
changes or reads the same page, whichever comes or leaves first. What the other puts in the route is
framed in turn, and what it takes out is gone from the frame too; what it puts in the package's
element instead is moved to the client's. Taking the frame off takes out the package's element
alone. A program that looks for the route by the text of its path finds the client's own element,
its type and its props; the package's has a list there, with the page the client's holds as its
`children`.

`page`, `frame` and `state()` answer `added`, `waiting` (the router, or for a frame the route, not
found yet), `taken`, `bad-path` or `failed`. A page takes `taken` at a path the client has, or at
the start of one, such as `/library/app` beside `/library/app/:appid`; a path that does not start
with one `/`, or holds a space, `?` or `#`, is `bad-path`. A frame's path matches the client's in
any case, with or without a `/` at its end, and with any name for a parameter: `/library/app/:id`
frames the route at `/library/app/:appid`. Its last parameter may end in `?`, for a route of the
client's that can do without it: `/shelf/:id?`. Anywhere else, and in the path of a page of yours,
`?` is `bad-path`. `/shelf/:id?` and `/shelf/:id` are two routes: a frame at one answers `waiting`
while the client has only the other. A page or a frame enters by itself once the router is found,
and comes back after the client makes its list of routes anew. A frame answers `waiting` too at a
route that draws its page otherwise than as its `children`. A page drawn below another page's path
answers its own path whichever came first.

Several frames at one path apply in the order they were made, those of other plugins included,
each getting the page the one before answered, so the frame made last is outermost. A frame that
answers the page it got, or nothing, leaves it as it is. A frame that throws is taken off and
answers `failed`, and the route is drawn as the frames before it left it. A page a frame answers is
drawn inside a boundary: when it throws, the route draws the page it had before that frame, which
is then taken off. A page of yours that throws keeps its error inside its own boundary, answers
`failed` and draws nothing, and the client draws on.

`remove` and `stop` take the package's elements out of the list and ask the router to render again;
`remove` is safe to call twice, and a page taken off answers `waiting` and never enters again.
`subscribe` tells after any page's state may have changed; `report()` says whether the router is
found and lists the pages and frames not taken off. Two plugins, each with its own copy of the
package, that add a page at the same path share it: the one added later shows, and the other answers
`taken` until that one is taken off.

Nothing is followed until a page or a frame is made. From then on the document's changes and the
main window's moves are, with no timer once the router is found.

## A component in the client's tree

`createClientMounts` keeps a component of yours mounted in the client's main tree while your plugin
runs, drawn with the client's React. From there it can carry portals to elements of the client's in
any of its documents, the Quick Access, the main window or the toast window, on the builds whose
React DOM makes no roots:

```tsx
import { createClientMounts, createClientReact, createMainWindow } from "@open-gaming-tools/steam";

const dom = createClientReact().dom();
const target = createMainWindow().view()?.document.body;
const mounts = createClientMounts({ react: React });
const portals = mounts.keep("my-plugin.portals", () =>
  target ? dom?.createPortal(<MyOverlay />, target) : null,
);
portals.state(); // "waiting", then "mounted"
mounts.stop();
```

The component goes at the end of the list of children a record above the client's router draws, one
whose props hold a list of elements it draws as its children and that renders again on its own. It
starts in the farthest one from the router, and leaves it for a nearer one if the client makes that
list anew. `keep` and `state()` answer `mounted`, `waiting`
(the record not found yet, or the component not drawn yet), `taken` or `failed`. A component that
throws keeps its error inside its own boundary and answers `failed`, and the client draws on. When
the client makes the list anew the component leaves the tree with it and is mounted again at once,
in the record whose list was made anew the fewest times, so keep in a component only what it can
draw again; a state it must not lose goes outside it.

`name` names a mount among the copies of the package: a plugin that keeps a component under a
name another copy keeps one under takes it, and the other answers `taken` until it is taken off.
`remove`, safe to call twice, and `stop` leave the list as it was. `report()` says whether the
record is found and lists the mounts not taken off.

## Classes

The client's class names change with its builds, while its own keys for them stay. A reader gives
them by key, in the groups the package names, and tells which key a class name stands for:

```ts
import { createClientClasses, createMainWindow } from "@open-gaming-tools/steam";

const classes = createClientClasses({ document: createMainWindow().view()?.document });
const card = classes.className("libraryItem", "LibraryItemBox");
classes.keyOf(card ?? ""); // { group: "libraryItem", key: "LibraryItemBox" }
```

| Group | What it names |
|---|---|
| `libraryItem` | a game's card in the library and on the Home |
| `gameRow` | the Home's rows of games and their labels |
| `settingRow` | a settings row, its label and description |
| `toggle` | the switch of a settings row, off and on |
| `dialogButton` | a dialog's button |
| `focus` | what the client puts on the element with the controller's focus (`focused`) and on the ones around it (`within`) |

A group comes from the class maps you pass as `maps`, such as the exports of the client's style
modules your environment reaches, and is taken only when every map that holds its keys gives the
same names. Without them, the names the package records for the client's builds are given once the
page's stylesheets name the classes of the group's own keys, so a build that renamed them reads
`not-in-page`. Pass the main window's document: the shared context's has none of its stylesheets. A
group found stays for the reader's life; a missing one is read again at the next ask, and
`subscribe` tells when one is found after the page's stylesheets change. The package inserts no
style and keeps no class of its own.

The `focus` names are the client's own, whatever `maps` holds, given once the page's stylesheets
name them. The client puts them on an element drawn with its focus target, yours included, and takes
them off as the focus moves; style your piece by them and never add them yourself. The mark can come
a moment after the focus does.

```ts
import { createClientClasses, createMainWindow } from "@open-gaming-tools/steam";

const classes = createClientClasses({ document: createMainWindow().view()?.document });
const focused = classes.className("focus", "focused"); // for a selector such as `.my-card.${focused}`
const stop = classes.subscribe(() => console.log(classes.report().groups)); // one more was found
```

## The client's look

A reader gives the client's look as CSS values, for pieces of your own that should look like the
client's and follow any stylesheet the page holds over the client's:

```ts
import { type ClientLook, createClientLook } from "@open-gaming-tools/steam";

const look = createClientLook({ document: panel.ownerDocument });
const dress = (value: ClientLook) => {
  if (value.accent) panel.style.setProperty("--my-accent", value.accent);
};
dress(look.read());
const stop = look.subscribe(dress);
```

| Field | What it is |
|---|---|
| `accent`, `accentImage` | the switch's fill when on, as a color and as an image |
| `text`, `mutedText` | the color of a settings row's label and of its dimmer description |
| `fontFamily`, `fontSize` | a settings row's label's font |
| `surface` | the background of a settings row on a page |
| `radius` | the corner radius of the client's controls, as its button draws it |
| `button` | a dialog's button: `background`, `text`, `focusBackground`, `focusText` |
| `toggle` | the switch: `track`, `trackOn`, `thumb`, `thumbOn`, `fill`, `fillImage` |
| `focus` | `rowBackground`, `duration`, `text`, `mutedText`, `track`, `ring`, `thumbBorder` |
| `focusRing` | the ring around what has the focus: `color`, `width` |
| `newBadge` | the badge on a game new to the library: `radius`, read from one on screen |

Each `read()` draws samples with the client's classes (a settings row with its switch off and on,
the same row holding the focus, a dialog's button with and without it, the focus ring) in a hidden,
inert box in the document's body, reads their computed styles, their pseudo-elements and the end of
the focused row's animation, and takes the box out in the same task, so nothing is painted or
focused and nothing of the client's has to be on screen. A sample is drawn only when a selector of
the page's stylesheets uses each of its classes, and the ones of the samples it sits in; the names
come from the `maps` you pass, as `createClientClasses` takes them, or from the ones the package
records for the client's builds. What could not be read is left out, and so is a color the client
leaves transparent; the root's `--font-family`, `--control-radius` and `--radius-sm` give
`fontFamily` and `radius` when no sample does. Rules that hold only inside another of the client's
elements do not reach the samples. Pass the document of the window you draw in; by default it is
the main window's.

The first read in a document goes through every rule of its stylesheets to know the class names
they use and their keyframes, and keeps that for each sheet, so it is the costly one; later reads
go through only a sheet that is new or whose list of rules grew or shrank. A sheet that swaps rules
without changing their count keeps what was read from it. Read the look once and keep it, with
`subscribe` for its changes, rather than reading it for each card or each draw.

`focusRing` tells a client with no ring from one whose ring could not be read. With a `width` of
`0px` and no `color` the client shows none, as a theme may choose; left out, nothing is known of it,
so keep the mark you have. It gives the ring's line once it has settled, not how it comes in.

`newBadge` is the one piece read from the client's own element: the badge the client puts on the
card of a game new to the library, on the Home's row of games and in the Library. A read takes the
first one the document shows and gives its computed `border-radius` as `radius`, left out where the
client draws its corners square, as it does with no other stylesheet in the page. While the
document shows no such badge, `newBadge` itself is left out: nothing was read, so keep the corner
you last had. The badge's class is one the package records for the client's builds, where the
`maps` you pass hold no name for it.

`subscribe` tells the new look after the document's stylesheets change, when it differs from the
one read before: a `style` or `link` put in or taken out of the head, or as a child of the document
or its body, its text or its `media` changing, or a linked sheet loading. Nothing else in the page
is followed, nothing is read on a timer, and the changes of one task bring one read, in the next.
The first listener starts following the document and the last one to leave stops.

## A theme over the client's look

A reader tells whether another party's visual theme is on in one of the client's documents, and
when that changes with the client running:

```ts
import { createThemePresence } from "@open-gaming-tools/steam";

const theme = createThemePresence({ document: panel.ownerDocument });
theme.present(); // false
const stop = theme.subscribe((present) => console.log(present));
```

A theme is on when a stylesheet that is not the client's sets a custom property the client declares
at its root, on the page or on elements of the client's, or styles one of the client's classes the
package records. A stylesheet that only dresses classes of its own, as a plugin's does, is none,
whatever properties it sets on them. A plugin that styles the client's own classes counts as a
theme, even when it does so only inside its panel. A theme that styles only classes of the client's
the package does not record reads as none: one that dresses the bar at the top and nothing else, for
example.

`present()` is `undefined` without a document and until the client's own stylesheets are in it. It
is `undefined` too on a client build that renamed the recorded classes, unless a root property tells
a theme; `report().knownClasses` is then 0. A theme may dress one window and not another, so make a
reader for each document you draw in; the main window's is the default. `subscribe` tells the answer
each time it changes, once for the changes made in one task, and follows the document as the look's
does. `report()` counts the stylesheets: the client's, the others, the ones that restyle the client
and the ones that cannot be read. It gives no name, address or content of any.

## Compatibility mark

Another reader finds the client's own compatibility mark: the dark pill it draws on a game's art,
with the device's logo beside the verdict of how well the game runs there. Draw it with the client's
React for any game, given the verdict as `category` (1 unsupported, 2 playable, 3 verified) and your
class, and your art carries the client's own mark.

```tsx
import { createCompatibilityMark } from "@open-gaming-tools/steam";

const marks = createCompatibilityMark({
  pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
});
marks.subscribe(() => redraw());
void marks.read();

function Badge() {
  const Mark = marks.component;
  return Mark ? <Mark category={3} className="my-mark" /> : <MyMark verdict="verified" />;
}
```

The client mounts the mark only where it shows game art, as its recents row and its library do, so
`read()` finds it only while one of those is drawn: call it as the client moves between pages, and
draw your own mark until it is found. Once found, the component stays and `read()` does nothing. It
is taken only when exactly one type outside the plugin roots receives a number `category` and a
text `className`, and returns, called once outside the client's tree with a verdict and a class of
the reader's, an element that carries that class and holds two components. A type that needs
React's hooks for that call is refused. `report()` says why it is absent: `not-read`, `no-tree`,
`not-found`, `several-candidates` or `confirmation-failed`.

## The engine entry

`@open-gaming-tools/steam/engine` exports what the readers are built from: the reads of a value's
shape, the index of the mounted tree, the criteria records with their validation and evaluation, the
simulated render, the member table, the places' records and reads, the reads of an app id and of a
lifetime notice, the read and the message of the idle timeouts, the reads of a class map, and the
reads of each store's objects with the readers over a given object. A host that reaches more of the
client than the tree composes a wider port from them. A plugin has no use for it, and it makes no
stability promise before 1.0.

A searched record carries its fingerprint, a short text over what it searches for, how it confirms
what it found, the props its member relies on and the version of the package's evaluation.
`validateCriteriaRecord` refuses a record whose fingerprint is not the one it reads now, so a record
that changes, or one verified while a criterion meant something else, is verified again;
`fingerprintOf` gives the new one. Names, reasons and the list of verified builds do not count. The
records a host hands to `readerOver` or `placesOver` are validated once, as the reader is made: one
refused is never searched and reads `unverified`, with what the rules found.

## Development

With the Node version in `.nvmrc` and the pnpm version `package.json` names:

```sh
pnpm install
pnpm run check
pnpm run build && pnpm run check:pack
```

## Trademarks

Not affiliated with or endorsed by Valve Corporation. Steam and Steam Deck are trademarks of Valve
Corporation in the U.S. and/or other countries.

## License

MIT. See [PROVENANCE.md](PROVENANCE.md) for where the code comes from.
