// Capability listing: the tradable unit, as metadata over an existing asset.
//
// v1 is deliberately un-rentable: price and settlement_subject default to null
// and no listing is "present" until its evidence is checked. A listing is not
// a second asset store — it is a segment attached to a pack / bench / ontology
// / model that already exists.
export const ASSET_KINDS = ["pack", "mcp-face", "bench", "ontology", "model"];
export const FITNESS_STATUSES = ["present", "unverified", "unsupported"];
export const LICENSE_TIERS = ["official", "fork", "shared"];
export const STORAGES = ["platform", "customer"];

export function listingFromManifest(manifest, overrides = {}) {
  const asset = manifest?.asset ?? manifest ?? {};
  return {
    schema: "capability-listing/1",
    asset: {
      kind: asset.kind ?? "pack",
      id: asset.id ?? "",
      version: String(asset.version ?? ""),
    },
    satisfies: Array.isArray(asset.satisfies) ? [...asset.satisfies] : [],
    fitness: { status: "unverified", evidence: [] },
    license_tier: "official",
    storage: "platform",
    price: null,
    settlement_subject: null,
    ...overrides,
  };
}

export function isRentable(listing) {
  return (
    listing?.fitness?.status === "present" &&
    Number.isFinite(Number(listing?.price)) &&
    typeof listing?.settlement_subject === "string" &&
    listing.settlement_subject.trim() !== ""
  );
}

// A task's `requires.capabilities` must be a subset of what the listing
// satisfies. Same identifier vocabulary on both sides — no translation table.
export function matchesRequires(listing, requires) {
  const needed = Array.isArray(requires?.capabilities) ? requires.capabilities : [];
  const offered = new Set(Array.isArray(listing?.satisfies) ? listing.satisfies : []);
  return needed.every((capability) => offered.has(capability));
}
