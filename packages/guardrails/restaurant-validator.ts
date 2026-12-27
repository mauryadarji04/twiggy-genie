export const restaurantProblems = (r: { isOpen: boolean; city: string }, city: string) =>
  [!r.isOpen && "Restaurant is closed", r.city !== city && "Restaurant does not deliver to your city"].filter(Boolean) as string[];
