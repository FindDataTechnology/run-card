// Structural validation for the two envelopes. The shipped JSON schema files
// are the single source of truth; there is no second copy of the field rules.
import { readFileSync } from "node:fs";

const FILES = {
  "run-card/1": "run-card-1.schema.json",
  "evidence-bundle/1": "evidence-bundle-1.schema.json",
  "capability-listing/1": "capability-listing-1.schema.json",
};

export function loadSchema(kind) {
  const name = FILES[kind];
  if (!name) throw new Error(`unknown schema kind: ${kind}`);
  return JSON.parse(readFileSync(new URL(`./schemas/${name}`, import.meta.url), "utf8"));
}

function typeOk(value, expected) {
  switch (expected) {
    case "object": return value !== null && typeof value === "object" && !Array.isArray(value);
    case "array": return Array.isArray(value);
    case "string": return typeof value === "string";
    case "boolean": return typeof value === "boolean";
    case "integer": return Number.isInteger(value);
    case "number": return typeof value === "number" && Number.isFinite(value);
    case "null": return value === null;
    default: return true;
  }
}

export function validate(instance, schema, path = "$") {
  const errors = [];
  if (!schema || typeof schema !== "object" || Object.keys(schema).length === 0) return errors;

  if (schema.type) {
    const expected = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!expected.some((type) => typeOk(instance, type))) {
      return [`${path}: expected ${expected.join("|")}, got ${instance === null ? "null" : Array.isArray(instance) ? "array" : typeof instance}`];
    }
  }
  if (schema.enum && !schema.enum.includes(instance)) {
    errors.push(`${path}: must be one of ${JSON.stringify(schema.enum)}, got ${JSON.stringify(instance)}`);
  }
  if (instance !== null && typeof instance === "object" && !Array.isArray(instance)) {
    for (const key of schema.required ?? []) {
      if (!(key in instance)) errors.push(`${path}: missing required field '${key}'`);
    }
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (key in instance) errors.push(...validate(instance[key], sub, `${path}.${key}`));
    }
    if (schema.additionalProperties === false) {
      const extra = Object.keys(instance).filter((key) => !(key in (schema.properties ?? {})));
      for (const key of extra.sort()) errors.push(`${path}: unexpected field '${key}'`);
    }
  }
  if (Array.isArray(instance)) {
    if (schema.minItems !== undefined && instance.length < schema.minItems) {
      errors.push(`${path}: needs at least ${schema.minItems} item(s)`);
    }
    if (schema.items && typeof schema.items === "object") {
      instance.forEach((item, i) => errors.push(...validate(item, schema.items, `${path}[${i}]`)));
    }
  }
  return errors;
}

export function validateRunCard(card) {
  const errors = validate(card, loadSchema("run-card/1"), "$");
  if (card && typeof card === "object") {
    (card.acceptance ?? []).forEach((criterion, i) => {
      if (!criterion || typeof criterion !== "object") return;
      const at = `$.acceptance[${i}]`;
      if (["artifact-exists", "file-contains"].includes(criterion.kind) && !criterion.target) {
        errors.push(`${at}: ${criterion.kind} needs 'target'`);
      }
      if (["output-contains", "file-contains", "exit-code"].includes(criterion.kind) && criterion.expect === undefined) {
        errors.push(`${at}: ${criterion.kind} needs 'expect'`);
      }
      if (criterion.kind === "llm-judged" && !criterion.rubric) {
        errors.push(`${at}: llm-judged needs 'rubric'`);
      }
    });
  }
  return errors;
}

export function validateEvidence(bundle) {
  return validate(bundle, loadSchema("evidence-bundle/1"), "$");
}

export function validateListing(listing) {
  const errors = validate(listing, loadSchema("capability-listing/1"), "$");
  if (listing && typeof listing === "object") {
    if (!listing.asset?.id) errors.push("$.asset.id: must not be empty");
    if (!listing.asset?.version) errors.push("$.asset.version: must not be empty");
    (listing.satisfies ?? []).forEach((capability, i) => {
      if (typeof capability !== "string" || !capability.trim()) errors.push(`$.satisfies[${i}]: must be a non-empty string`);
    });
  }
  return errors;
}

export function validateDocument(doc) {
  if (!doc || typeof doc !== "object") return ["$: expected an object"];
  if (doc.schema === "run-card/1") return validateRunCard(doc);
  if (doc.schema === "evidence-bundle/1") return validateEvidence(doc);
  if (doc.schema === "capability-listing/1") return validateListing(doc);
  return [`$.schema: unknown or missing schema tag, got ${JSON.stringify(doc.schema)}`];
}
