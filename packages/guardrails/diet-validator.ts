export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export const dietAllows = (d: { vegType: string; jainFriendly: boolean }, diet: Diet) =>
  diet === "nonveg" || (diet === "eggetarian" ? d.vegType !== "nonveg" : d.vegType === "veg" && (diet === "veg" || d.jainFriendly));
