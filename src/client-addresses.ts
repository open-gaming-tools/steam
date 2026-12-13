// The addresses the client keeps by name for its own pages, read anew at each ask.
import { memberOf, textOf } from "./client-reads";

/** What the client offers the addresses reader now. */
export interface ClientAddressesReport {
  /** Whether the client holds its address store. */
  readonly store: boolean;
  /** Whether the store holds its addresses by name. */
  readonly addresses: boolean;
}

/** Reads the addresses the client keeps by name. */
export interface ClientAddresses {
  /** The address the client keeps under a name; undefined when it keeps none. */
  address(name: string): string | undefined;
  /** What the client offers now. */
  report(): ClientAddressesReport;
}

/** @category Client addresses */
export interface ClientAddressesDeps {
  readonly global: object;
}

const STORE = "urlStore";
const ADDRESSES = "m_steamUrls";

/** @category Client addresses */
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
