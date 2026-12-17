// An app's details and descriptions as the client's app details store has loaded them, and the
// asks that make it load them. Nothing is kept between asks; an ask to load changes nothing the
// user sees.
import { answerOf, callOf, held, idOf, memberOf, offers, textOf } from "./client-reads";

/**
 * An app's library art as the client's details name it, each field as the client gives it. A file
 * name may start with a folder of the client's (`<hash>/library_header.jpg`); an address is whole.
 * @since 0.4.0
 */
export interface AppAssets {
  /** The file of the wide art at the top of the app's page. */
  readonly header?: string;
  /** The file of the same art at twice the size. */
  readonly header2x?: string;
  /** The file of the large art behind the app's page, when the client names one. */
  readonly hero?: string;
  /** The address of the large art behind the app's page. */
  readonly heroAddress?: string;
  /** The address of the blurred form of that art. */
  readonly heroBlurAddress?: string;
  /** The file of the app's logo, drawn over the hero art. */
  readonly logo?: string;
}

/**
 * An app's details the client has loaded.
 * @since 0.4.0
 */
export interface AppDetails {
  /** The name of the app's developer. */
  readonly developer?: string;
  /** The name of the app's publisher. */
  readonly publisher?: string;
  /** The app's library art, when the details name any. */
  readonly assets?: AppAssets;
}

/**
 * An app's store descriptions the client has loaded.
 * @since 0.4.0
 */
export interface AppDescriptions {
  /** The short one, as the store shows beside the art. */
  readonly short?: string;
  /** The whole one, which may hold the store's markup. */
  readonly full?: string;
}

/**
 * What the client offers the app details reader now.
 * @since 0.4.0
 */
export interface AppDetailsReport {
  /** Whether the client holds its app details store. */
  readonly store: boolean;
  /** Whether the store holds the details it has loaded. */
  readonly loaded: boolean;
  /** Whether the store offers an app's descriptions. */
  readonly descriptions: boolean;
  /** Whether the store offers to load an app's details. */
  readonly detailsRequest: boolean;
  /** Whether the store offers to load an app's descriptions. */
  readonly descriptionsRequest: boolean;
}

/**
 * Reads the details the client has loaded for an app.
 * @since 0.4.0
 */
export interface AppDetailsStore {
  /** An app's details, or undefined while the client has not loaded them. */
  details(appId: number): AppDetails | undefined;
  /** An app's descriptions, or undefined while the client has not loaded them. */
  descriptions(appId: number): AppDescriptions | undefined;
  /** Asks the client to load an app's details; settles once it answers, and never rejects. */
  requestDetails(appId: number): Promise<void>;
  /** Asks the client to load an app's descriptions; settles once it answers, and never rejects. */
  requestDescriptions(appId: number): Promise<void>;
  /** What the client offers now. */
  report(): AppDetailsReport;
}

/**
 * What the reader of the app details the client has loaded is made over.
 * @category App details
 */
export interface AppDetailsDeps {
  /** The object the client keeps its app details store on. */
  readonly global: object;
}

const STORE = "appDetailsStore";
const LOADED = "m_mapAppData";
const DESCRIPTIONS = "GetDescriptions";
const DETAILS_REQUEST = "RequestAppDetails";
const DESCRIPTIONS_REQUEST = "RequestDescriptionsData";

const isHolder = (value: unknown) => typeof value === "object" && value !== null;

function assetsOf(raw: unknown): AppAssets | undefined {
  const assets = held({
    header: textOf(memberOf(raw, "strHeaderImage")),
    header2x: textOf(memberOf(raw, "strHeaderImage_2x")),
    hero: textOf(memberOf(raw, "strHeroImage")),
    heroAddress: textOf(memberOf(raw, "strHeroURL")),
    heroBlurAddress: textOf(memberOf(raw, "strHeroBlurURL")),
    logo: textOf(memberOf(raw, "strLogoImage")),
  });
  return Object.keys(assets).length > 0 ? assets : undefined;
}

/**
 * The details object of the client's as `AppDetails`; undefined for one that is no object.
 * @category App details
 */
export function appDetailsOf(raw: unknown): AppDetails | undefined {
  if (!isHolder(raw)) return undefined;
  return held({
    developer: textOf(memberOf(raw, "strDeveloperName")),
    publisher: textOf(memberOf(raw, "strPublisherName")),
    assets: assetsOf(memberOf(raw, "libraryAssets")),
  });
}

/**
 * The client's descriptions of an app as `AppDescriptions`; undefined for an answer that is no
 * object.
 * @category App details
 */
export function appDescriptionsOf(raw: unknown): AppDescriptions | undefined {
  if (!isHolder(raw)) return undefined;
  return held({
    short: textOf(memberOf(raw, "strSnippet")),
    full: textOf(memberOf(raw, "strFullDescription")),
  });
}

function request(store: unknown, name: string, appId: number): Promise<void> {
  if (idOf(appId) === undefined) return Promise.resolve();
  return answerOf(() => callOf(store, name, appId)).then(() => undefined);
}

/**
 * The reader of the app details the client has loaded, over the object given rather than
 * the global one.
 * @category App details
 */
export function appDetailsOver(deps: AppDetailsDeps): AppDetailsStore {
  const { global } = deps;
  const store = () => memberOf(global, STORE);
  const loaded = (appId: number) =>
    idOf(appId) === undefined ? undefined : callOf(memberOf(store(), LOADED), "get", appId);
  return {
    details: (appId) => appDetailsOf(memberOf(loaded(appId), "details")),
    descriptions: (appId) =>
      idOf(appId) === undefined
        ? undefined
        : appDescriptionsOf(callOf(store(), DESCRIPTIONS, appId)),
    requestDetails: (appId) => request(store(), DETAILS_REQUEST, appId),
    requestDescriptions: (appId) => request(store(), DESCRIPTIONS_REQUEST, appId),
    report: () => ({
      store: store() !== undefined,
      loaded: offers(memberOf(store(), LOADED), "get"),
      descriptions: offers(store(), DESCRIPTIONS),
      detailsRequest: offers(store(), DETAILS_REQUEST),
      descriptionsRequest: offers(store(), DESCRIPTIONS_REQUEST),
    }),
  };
}
