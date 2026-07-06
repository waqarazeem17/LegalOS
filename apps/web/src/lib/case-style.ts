// Squircle tile color + icon per case type (Figma transaction-list style).
export const TYPE_TILE: Record<
  string,
  { color: "blue" | "purple" | "orange" | "red" | "teal" | "azure"; icon: string }
> = {
  CIVIL: { color: "blue", icon: "🏛" },
  CRIMINAL: { color: "red", icon: "⚖️" },
  FAMILY: { color: "purple", icon: "👪" },
  CORPORATE: { color: "azure", icon: "🏢" },
  TAX: { color: "teal", icon: "🧾" },
  LABOUR: { color: "orange", icon: "🛠" },
  CONSTITUTIONAL: { color: "azure", icon: "📜" },
  BANKING: { color: "teal", icon: "🏦" },
  PROPERTY: { color: "orange", icon: "🏠" },
  OTHER: { color: "blue", icon: "📁" },
};
