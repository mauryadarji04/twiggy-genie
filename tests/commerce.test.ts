import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { distanceKm, etaMinutes, filterDishesByQuery, filterRestaurantsByQuery, isSafe } from "../packages/shared/src/commerce";

test("ETA: 15 min prep + 4 km at 20 km/h", () => assert.equal(etaMinutes(15, 4, 20), 27));
test("haversine: 1 degree latitude", () => assert.ok(Math.abs(distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) - 111.2) < 0.2));
test("no unsafe dish passes for a jain user with dairy allergy", () => {
  const rows = JSON.parse(readFileSync("data/dishes.json", "utf8"));
  const ok = rows.map((d: any) => ({ ...d, vegType: d.veg_type, jainFriendly: d.jain_friendly }))
    .filter((d: any) => isSafe(d, "jain", ["dairy"]));
  assert.ok(ok.length > 0);
  assert.ok(ok.every((d: any) => d.veg_type === "veg" && d.jain_friendly && !d.allergens.includes("dairy")));
});
test("search query matches dish names and excludes unrelated items", () => {
  const sample = [
    { name: "Dosa Plaza", cuisine: "South Indian", rating: 4.9, dishes: [{ name: "Idli Sambar", rating: 4.8 }, { name: "Masala Dosa", rating: 4.7 }] },
    { name: "Royal Corner", cuisine: "Biryani", rating: 4.2, dishes: [{ name: "Paneer Butter Masala", rating: 4.9 }, { name: "Paneer Biryani", rating: 4.5 }, { name: "Biryani Paneer Combo", rating: 4.1 }] },
  ];
  const out = filterRestaurantsByQuery(sample, "paneer biryani");
  assert.equal(out.length, 1);
  assert.equal(out[0]!.name, "Royal Corner");
  assert.deepEqual(out[0]!.dishes.map(d => d.name), ["Paneer Biryani", "Biryani Paneer Combo"]);
  assert.deepEqual(filterDishesByQuery(sample[0]!.dishes, "paneer biryani"), []);
  assert.equal(filterRestaurantsByQuery(sample, "Dosa Plaza")[0]!.dishes.length, 2);
});
