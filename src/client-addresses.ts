// The addresses the client keeps by name for its own pages, read anew at each ask.
import { memberOf, textOf } from "./client-reads";

/**
 * What the client offers the addresses reader now.
 * @since 0.4.0
 */
export interface ClientAddressesReport {
  /** Whether the client holds its address store. */
  readonly store: boolean;
  /** Whether the store holds its addresses by name. */
  readonly addresses: boolean;
}

/**
 * Reads the addresses the client keeps by name.
 * @since 0.4.0
 */
export interface ClientAddresses {
  /** The address the client keeps under a name; undefined when it keeps none. */
  address(name: string): string | undefined;
  /** What the client offers now. */
  report(): ClientAddressesReport;
}

/**
 * What the reader of the addresses the client keeps by name is made over.
 * @category Client addresses
 */
export interface ClientAddressesDeps {
  /** The object the client keeps its address store on. */
  readonly global: object;
}

const STORE = "urlStore";
const ADDRESSES = "m_steamUrls";

/**
 * The reader of the addresses the client keeps by name, over the object given rather than
 * the global one.
 * @category Client addresses
 */
export function clientAddressesOver(deps: ClientAddressesDeps): ClientAddresses {
  const { global } = deps;
  const addresses = () => memberOf(memberOf(global, STORE), ADDRESSES);
  return {
    address: (name) =>
      textOf(name) === undefined ? undefined : textOf(memberOf(memberOf(addresses(), name), "url")),
    report: () => ({
      store: memberOf(global, STORE) !== undefined,
      addresses: typeof addresses() === "object" && addresses() !== null,
    }),
  };
}
