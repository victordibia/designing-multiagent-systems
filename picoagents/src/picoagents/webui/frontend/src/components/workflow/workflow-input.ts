/**
 * Turns a workflow's JSON schema into form fields, and the typed text back
 * into values of the right type.
 */

export type FieldKind = "text" | "integer" | "number" | "boolean" | "choice" | "json";

export interface Field {
  name: string;
  kind: FieldKind;
  isRequired: boolean;
  description?: string;
  choices: string[];
  /** Shown until the user types something else. */
  defaultText: string;
}

interface PropertySchema {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
  anyOf?: PropertySchema[];
  $ref?: string;
}

interface InputSchema {
  properties?: Record<string, PropertySchema>;
  required?: string[];
}

function getKind(property: PropertySchema): FieldKind {
  if (property.enum) return "choice";
  switch (property.type) {
    case "integer":
    case "number":
    case "boolean":
      return property.type;
    case "string":
      return "text";
    default:
      return "json";
  }
}

export function getFields(schema: InputSchema): Field[] {
  return Object.entries(schema.properties ?? {}).map(([name, property]) => {
    // Optional[int] arrives as anyOf [int, null].
    const value = property.anyOf?.find((option) => option.type !== "null") ?? property;
    const kind = getKind(value);
    const fallback = property.default;
    const hasDefault = fallback !== undefined && fallback !== null;
    return {
      name,
      kind,
      isRequired: schema.required?.includes(name) ?? false,
      description: property.description,
      choices: kind === "boolean" ? ["true", "false"] : (value.enum ?? []).map(String),
      defaultText: !hasDefault
        ? ""
        : typeof fallback === "string"
          ? fallback
          : JSON.stringify(fallback),
    };
  });
}

/** Empty optional fields are left out so the workflow applies its defaults. */
export function parseInput(
  fields: Field[],
  values: Record<string, string>
): { input: Record<string, unknown>; errors: Record<string, string> } {
  const input: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const { name, kind, isRequired, defaultText } of fields) {
    const text = values[name] ?? defaultText;
    if (text.trim() === "") {
      if (isRequired) errors[name] = "Required";
      continue;
    }
    if (kind === "integer" || kind === "number") {
      const number = Number(text);
      if (Number.isNaN(number)) errors[name] = "Enter a number";
      else if (kind === "integer" && !Number.isInteger(number)) errors[name] = "Enter a whole number";
      else input[name] = number;
    } else if (kind === "boolean") {
      input[name] = text === "true";
    } else if (kind === "json") {
      try {
        input[name] = JSON.parse(text);
      } catch {
        errors[name] = "Enter valid JSON";
      }
    } else {
      input[name] = text;
    }
  }
  return { input, errors };
}
