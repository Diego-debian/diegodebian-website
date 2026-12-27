// Consumo de la tira a 5 V. Sin los W/m de la tira comprada no se calcula nada.
export const SUPPLY_V = 5;

export function power({ wattsPerM, lengthMm }) {
  const wpm = Number(wattsPerM);
  if (!(wpm > 0)) return { watts: null, amps: null, supplyAmps: null };
  const watts = +(wpm * lengthMm / 1000).toFixed(2), amps = +(watts / SUPPLY_V).toFixed(2);
  // Margen del 25 %, redondeado a escalones de 0,5 A
  return { watts, amps, supplyAmps: Math.max(0.5, Math.ceil(amps * 1.25 * 2) / 2) };
}
