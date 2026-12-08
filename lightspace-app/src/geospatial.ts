export const geoNeeds = [
  {
    id: "land",
    label: "Imagery & vegetation",
    question: "What can the imagery tell us?",
    description:
      "Start with the boundary, dated observations and usable coverage. Carry the evidence into a field review.",
    provider: "BirdEye Farm",
    serviceId: "land-review",
    layer: "vegetation",
    action: "Inspect land layers",
  },
  {
    id: "water",
    label: "Water & resilience",
    question: "Where should we investigate water?",
    description:
      "Bring land context and site questions together before scoping water resilience work.",
    provider: "Terra Water Studio",
    serviceId: "water",
    layer: "water",
    action: "Inspect water context",
  },
  {
    id: "energy",
    label: "Energy & infrastructure",
    question: "What could this place support?",
    description:
      "Connect the property, its energy goals and the inputs a specialist needs for a feasibility study.",
    provider: "Solara Systems",
    serviceId: "energy",
    layer: "energy",
    action: "Inspect energy context",
  },
  {
    id: "evidence",
    label: "Property evidence",
    question: "Can the next person trust the inputs?",
    description:
      "Keep records, quality checks and missing information together in a property-linked evidence pack.",
    provider: "PipesXYZ",
    serviceId: "pipesxyz-property-passport",
    layer: null,
    action: "Inspect sample evidence",
  },
] as const;
export function geoEvidencePath(
  need: (typeof geoNeeds)[number],
  propertyId: string,
) {
  return need.layer
    ? `/intelligence?property=${propertyId}&layer=${need.layer}`
    : `/services/pipesxyz-property-passport/sample?property=${propertyId}`;
}
