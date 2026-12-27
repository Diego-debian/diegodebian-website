// Estimación de costos en COP. No usa el DOM.
export function createCostEngine({ state }) {
  const CostEngine = {
    compute() {
      // Estimate filament weight from real dimensions (PLA ~1.24 g/cm³)
      const e = state.enclosure;
      const l = state.litho;
      const lithoVolCm3 = (l.width * l.height * ((l.tMin + l.tMax) * 0.5)) / 1000;
      const encVolCm3 = ((2 * (e.width + e.height) * e.depth * e.wall) + (e.width * e.height * e.wall)) / 1000 * 0.75;
      const grams = Math.round((lithoVolCm3 + encVolCm3) * 1.24);
      const printHours = Math.max(1.2, (grams / 14.5) * (0.2 / state.printer.layerHeight));

      const c = state.costs;
      const filamentCOP = Math.round((grams / 1000) * c.filamentKgCOP);
      const electricityCOP = Math.round(printHours * 0.14 * c.elecKwhCOP); // ~140W avg FDM draw
      const electronicsCOP = c.ledsCOP + c.switchCOP + c.usbcCOP + c.psuCOP + c.cablesScrewsCOP;
      const directCOP = filamentCOP + electricityCOP + electronicsCOP + c.laborCOP + c.packagingCOP;
      const retailCOP = Math.round(directCOP * (1 + c.marginPct / 100));

      return { grams, printHours, filamentCOP, electricityCOP, electronicsCOP, directCOP, retailCOP };
    },
    fmtCOP(val) {
      return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(val);
    }
  };

  return CostEngine;
}
