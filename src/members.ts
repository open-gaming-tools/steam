// The member table: the records of the client's components the package names, each under its
// path, as data; the ones found among the mounted types and for the others why none is searched. A
// searched record carries the fingerprint it was verified with, so one that changes is verified
// again.
import type { CodesBuild } from "./button-codes";
import type { ReliedMember } from "./confirm";
import type { CriteriaGroup, CriteriaRecord, Criterion, VerifiedBuild } from "./criteria";

const UNVERIFIED: readonly VerifiedBuild[] = Object.freeze([]);

// A client build whose interface runs as ES modules.
const ES_BUILD: VerifiedBuild = Object.freeze({ build: "1795048523" });
const ON_ES_BUILD: readonly VerifiedBuild[] = Object.freeze([ES_BUILD]);

// The build the labeled row and the picker row are verified on.
const ROW_BUILDS: readonly VerifiedBuild[] = Object.freeze([{ build: "1798075442" }]);

// The builds the focus target's records are verified on.
const FOCUS_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1794424036" },
  { build: "1794536281" },
  ES_BUILD,
]);

const verifiedGroup = (
  name: string,
  verified: readonly VerifiedBuild[],
  ...criteria: Criterion[]
): CriteriaGroup => ({ name, criteria, verified });

// A member the facts cannot support yet: kept, so it stays named, and never searched.
const withheld = (path: string, reason: string): CriteriaRecord => ({
  capability: path,
  target: "mounted-type",
  groups: [],
  required: 0,
  confirm: { by: "kind-and-place" },
  verified: UNVERIFIED,
  withheld: reason,
  optional: true,
});

// A range whose numbers no other prop of a slider row would hold.
const RANGE = Object.freeze({ min: 1.25, max: 91.75, step: 0.25, value: 41.5 });

/**
 * In the table's order, by family. Each component is taken from the mounted types, once the client
 * has drawn a place that holds it; a reader ties it to the client by its own means before it hands
 * it out.
 * @category Member table
 */
export const MEMBER_RECORDS: readonly CriteriaRecord[] = Object.freeze<CriteriaRecord[]>([
  {
    // The client's focus target: a provider of its navigation node, then the component that draws
    // its element, below every record.
    capability: "focus.FocusTarget",
    target: "mounted-type",
    optional: true,
    groups: [
      verifiedGroup(
        "shape",
        FOCUS_BUILDS,
        { is: "kind", oneOf: ["function"] },
        { is: "parameters", count: 1 },
      ),
      verifiedGroup("place", FOCUS_BUILDS, {
        is: "mounted",
        min: 40,
        chain: ["context", "function", "host"],
      }),
    ],
    required: 2,
    confirm: { by: "criteria", criteria: [{ is: "node-ref" }] },
    verified: FOCUS_BUILDS,
    fingerprint: "221481d9",
  },
  withheld("focus.moveTo", "the request to move focus is a method of each navigation node"),
  withheld(
    "dialogs.DialogFrame",
    "the frame a free-form dialog draws in is not known; the modal host's wrapper is known only around a context menu",
  ),
  withheld("dialogs.ConfirmPrompt", "no confirm prompt is known yet"),
  withheld(
    "choice.ActionMenu",
    "told apart from the menu's other parts only by a render, which no read made safe for them",
  ),
  withheld(
    "choice.ActionMenuItem",
    "its render throws without the context of a menu the client creates",
  ),
  withheld(
    "choice.Picker",
    "a class that reads a class context; its simulated render is not verified yet",
  ),
  {
    // Found while a page or a panel tab with a picker row has been shown. The rows the client's
    // own pages draw around it receive its props too and are passed over as its wrappers. It
    // reads flags its window provides and complains on the client's console without them, so its
    // render stands in for the mounted record.
    capability: "choice.PickerRow",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    innermost: true,
    groups: [
      verifiedGroup(
        "shape",
        ON_ES_BUILD,
        { is: "kind", oneOf: ["function"] },
        { is: "parameters", count: 1 },
      ),
      verifiedGroup("inputs", ON_ES_BUILD, {
        is: "props",
        kinds: { rgOptions: "list", onChange: "function" },
      }),
    ],
    required: 2,
    confirm: { by: "relied-props", member: "choice.PickerRow" },
    verified: ON_ES_BUILD,
    fingerprint: "10e4426f",
  },
  {
    // A forward ref whose records hand their click handler and children to the forward ref below
    // them, unchanged. The row that draws it passes them on the same way and is passed over as
    // its wrapper.
    capability: "controls.ActionButton",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    innermost: true,
    groups: [
      verifiedGroup("shape", ON_ES_BUILD, { is: "kind", oneOf: ["forward-ref"] }),
      verifiedGroup("inputs", ON_ES_BUILD, { is: "props", kinds: { onClick: "function" } }),
      verifiedGroup("place", ON_ES_BUILD, {
        is: "first-below",
        kind: "forward-ref",
        same: ["onClick", "children"],
      }),
    ],
    required: 3,
    confirm: { by: "relied-props", member: "controls.ActionButton" },
    verified: ON_ES_BUILD,
    fingerprint: "12ee6468",
  },
  {
    // The row every setting of the client's is drawn in, given a label and any content. What it
    // receives changes from one record to the next, and pieces of a page may be as many, so a
    // render that keeps the label and the content tells it apart.
    capability: "controls.LabeledRow",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    renders: 4,
    groups: [
      verifiedGroup(
        "shape",
        ROW_BUILDS,
        { is: "kind", oneOf: ["function"] },
        { is: "parameters", count: 2 },
      ),
      verifiedGroup("place", ROW_BUILDS, { is: "mounted", min: 12, chain: ["function"] }),
      verifiedGroup("output", ROW_BUILDS, {
        is: "render",
        props: { label: "$text", children: "$element" },
        expect: { carries: ["$text", "$element"] },
      }),
    ],
    required: 3,
    confirm: { by: "relied-props", member: "controls.LabeledRow" },
    verified: ROW_BUILDS,
    fingerprint: "e60756d1",
  },
  {
    // The client's own toggles draw it and are functions, so it is the one class that passes.
    capability: "controls.ToggleRow",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    innermost: true,
    groups: [
      verifiedGroup(
        "shape",
        ON_ES_BUILD,
        { is: "kind", oneOf: ["class"] },
        { is: "parameters", count: 0 },
        { is: "class-members", own: 2 },
      ),
      verifiedGroup("inputs", ON_ES_BUILD, {
        is: "props",
        kinds: { checked: "boolean", onChange: "function" },
      }),
    ],
    required: 2,
    confirm: { by: "relied-props", member: "controls.ToggleRow" },
    verified: ON_ES_BUILD,
    fingerprint: "64b92c7c",
  },
  {
    // The client's own rows that draw it as their first record pass these groups too, and are
    // passed over as its wrappers.
    capability: "controls.SliderRow",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    innermost: true,
    groups: [
      verifiedGroup(
        "shape",
        ON_ES_BUILD,
        { is: "kind", oneOf: ["function"] },
        { is: "parameters", count: 1 },
      ),
      verifiedGroup("inputs", ON_ES_BUILD, {
        is: "props",
        kinds: { min: "number", max: "number", step: "number", onChange: "function" },
      }),
    ],
    required: 2,
    confirm: { by: "relied-props", member: "controls.SliderRow", samples: RANGE },
    verified: ON_ES_BUILD,
    fingerprint: "2dcf58c7",
  },
  {
    // The forward ref given a text and a change callback whose render is the input element itself.
    capability: "controls.TextInput",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    groups: [
      verifiedGroup("shape", ON_ES_BUILD, { is: "kind", oneOf: ["forward-ref"] }),
      verifiedGroup("inputs", ON_ES_BUILD, {
        is: "props",
        kinds: { value: "text", onChange: "function" },
      }),
      verifiedGroup("output", ON_ES_BUILD, {
        is: "render",
        props: { value: "$text", onChange: "$callback" },
        expect: { typeIs: "host:input", carries: ["$text", "$callback"] },
      }),
    ],
    required: 3,
    confirm: { by: "relied-props", member: "controls.TextInput" },
    verified: ON_ES_BUILD,
    fingerprint: "442725bf",
  },
  withheld("page.ContentArea", "no record tells it apart yet"),
  {
    // The function given a title whose render keeps the title and the child it was given. The
    // client mounts other functions given a title, and a mounted type is a component React
    // already drew, so the few left are rendered. The record is not verified on any build yet.
    capability: "page.ControlGroup",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    innermost: true,
    renders: 4,
    groups: [
      verifiedGroup(
        "shape",
        UNVERIFIED,
        { is: "kind", oneOf: ["function"] },
        { is: "parameters", count: 1 },
      ),
      verifiedGroup("inputs", UNVERIFIED, { is: "props", kinds: { title: "text" } }),
      verifiedGroup("output", UNVERIFIED, {
        is: "render",
        props: { title: "$text", children: "$element" },
        expect: { typeIs: "host:div", carries: ["$text", "$element"] },
      }),
    ],
    required: 3,
    confirm: { by: "relied-props", member: "page.ControlGroup" },
    verified: UNVERIFIED,
    fingerprint: "af2f5377",
  },
  withheld(
    "page.TabStrip",
    "its simulated render throws without tabs, and its relied props are not confirmed yet",
  ),
  withheld("feedback.LoadingIndicator", "not mounted in any place known yet"),
  {
    // The function given a text whose first record below is a tag's component drawing its host
    // element. Found while a news item or an update's notes show.
    capability: "text.RichText",
    target: "mounted-type",
    mountsOnShow: true,
    needs: ["react"],
    optional: true,
    groups: [
      verifiedGroup(
        "shape",
        ON_ES_BUILD,
        { is: "kind", oneOf: ["function"] },
        { is: "parameters", count: 1 },
      ),
      verifiedGroup("inputs", ON_ES_BUILD, { is: "props", kinds: { text: "text" } }),
      verifiedGroup("place", ON_ES_BUILD, { is: "mounted", chain: ["function", "host"] }),
    ],
    required: 3,
    confirm: { by: "relied-props", member: "text.RichText" },
    verified: ON_ES_BUILD,
    fingerprint: "12611011",
  },
  withheld("dialogs.open", "no read-only confirmation of an opener is known yet"),
  withheld("choice.openMenu", "no read-only confirmation of an opener is known yet"),
]);

/**
 * The props a caller relies on each component taking: the client's own props, which a plugin
 * drawing the component passes, and what the client calls them with. The types of the map's
 * members are read off this table. The focus target's row types it and confirms nothing.
 * @category Member table
 */
export const RELIED_PROPS = Object.freeze([
  {
    path: "focus.FocusTarget",
    props: {
      onActivate: "function",
      onOKButton: "function",
      onCancelButton: "function",
      onCancel: "function",
      onButtonDown: "function",
      onSecondaryButton: "function",
      onOptionsButton: "function",
      onMenuButton: "function",
      onContextMenu: "function",
      onGamepadDirection: "function",
      onMoveUp: "function",
      onMoveDown: "function",
      onMoveLeft: "function",
      onMoveRight: "function",
      onGamepadFocus: "function",
      onFocus: "function",
      onFocusWithin: "function",
      focusable: "boolean",
      preferredFocus: "boolean",
      autoFocus: "boolean",
      noFocusRing: "boolean",
      childFocusDisabled: "boolean",
      focusableIfEmpty: "boolean",
      fnCanTakeFocus: "function",
      navEntryPreferPosition: "number",
      "flow-children": "text",
      focusClassName: "text",
      onOKActionDescription: "text",
      onSecondaryActionDescription: "text",
      onOptionsActionDescription: "text",
      onMenuActionDescription: "text",
    },
    calls: {
      onActivate: ["button-event"],
      onOKButton: ["button-event"],
      onCancelButton: ["button-event"],
      onCancel: ["button-event"],
      onButtonDown: ["button-event"],
      onSecondaryButton: ["button-event"],
      onOptionsButton: ["button-event"],
      onMenuButton: ["button-event"],
      onGamepadDirection: ["button-event"],
      onMoveUp: ["button"],
      onMoveDown: ["button"],
      onMoveLeft: ["button"],
      onMoveRight: ["button"],
      onFocusWithin: ["boolean"],
    },
  },
  {
    path: "choice.PickerRow",
    props: {
      label: "text",
      rgOptions: "list",
      selectedOption: "text",
      onChange: "function",
      disabled: "boolean",
    },
    calls: { onChange: ["option"] },
  },
  {
    path: "controls.ActionButton",
    props: { onClick: "function", disabled: "boolean", children: "node" },
  },
  {
    path: "controls.LabeledRow",
    props: { label: "text", description: "text", children: "node" },
  },
  {
    path: "controls.ToggleRow",
    props: {
      label: "text",
      description: "text",
      checked: "boolean",
      disabled: "boolean",
      onChange: "function",
    },
    calls: { onChange: ["boolean"] },
  },
  {
    path: "controls.SliderRow",
    props: {
      label: "text",
      description: "text",
      icon: "node",
      value: "number",
      min: "number",
      max: "number",
      step: "number",
      disabled: "boolean",
      onChange: "function",
    },
    calls: { onChange: ["number"] },
  },
  {
    path: "controls.TextInput",
    props: { value: "text", placeholder: "text", className: "text", onChange: "function" },
  },
  { path: "page.ControlGroup", props: { title: "text", children: "node" } },
  { path: "text.RichText", props: { text: "text" } },
] as const satisfies readonly ReliedMember[]);

// The builds the reader finds the client's controls on.
const CONTROL_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1795567705" },
  { build: "1797808375" },
  { build: "1797911173" },
  { build: "1798075442" },
]);

/**
 * The builds on which each member is verified as this reader finds it. A member without one is
 * searched and reported, never handed out.
 * @category Member table
 */
export const READ_ALONE: Readonly<Record<string, readonly VerifiedBuild[]>> = Object.freeze({
  "focus.FocusTarget": Object.freeze([ES_BUILD, ...CONTROL_BUILDS]),
  "choice.PickerRow": ROW_BUILDS,
  "controls.LabeledRow": ROW_BUILDS,
  "controls.ActionButton": CONTROL_BUILDS,
  "controls.ToggleRow": CONTROL_BUILDS,
  "controls.SliderRow": CONTROL_BUILDS,
  "controls.TextInput": CONTROL_BUILDS,
});

/**
 * The builds with the button codes on record, each with the controls not confirmed on it.
 * @category Member table
 */
export const CODES_BUILDS: readonly CodesBuild[] = Object.freeze<CodesBuild[]>([
  ES_BUILD,
  { build: "1797291921" },
  { build: "1797911173" },
  { build: "1798075442", unconfirmed: ["TRIGGER_LEFT", "TRIGGER_RIGHT"] },
]);
