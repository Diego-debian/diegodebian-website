// Cálculo del circuito 5 V. No usa el DOM.
export function createElectricalEngine({ state }) {
  const ElectricalEngine = {
    evaluate() {
      const el = state.electronics;
      const vSupply = 5.0;
      const warnings = [];
      let valid = el.circuitValid;
      let currentMa = 0;

      if (!el.circuitValid) {
        warnings.push('Circuito abierto: verifica la conexión del cableado.');
      }

      if (el.ledType === 'strip_5v') {
        // 5V SMD LED strip has built-in current-limiting resistors (~20mA per LED segment)
        currentMa = el.ledCount * 20;
      } else {
        // Individual 5mm white LEDs (Vf ~ 3.1V) in parallel require series resistor!
        const vf = 3.1;
        if (el.resistorOhm < 20) {
          warnings.push('¡Peligro! Sin resistencia limitadora adecuada (>= 20 Ω) los LEDs individuales se dañarían.');
          valid = false;
        } else {
          const iEachMa = ((vSupply - vf) / el.resistorOhm) * 1000;
          currentMa = iEachMa * el.ledCount;
          if (iEachMa > 30) {
            warnings.push(`Corriente por LED alta (${iEachMa.toFixed(0)} mA). Recomendado >= 100 Ω.`);
          }
        }
      }

      const isLit = valid && el.switchOn;
      const effectiveMa = isLit ? currentMa * (state.optics.intensity / 100) : 0;
      const powerW = (vSupply * effectiveMa) / 1000;
      const recResistor = Math.ceil((vSupply - 3.1) / 0.02); // ~95 Ohm -> 100 Ohm standard

      return {
        vSupply,
        currentMa: effectiveMa,
        powerW,
        isLit,
        valid,
        recResistor,
        warnings
      };
    }
  };

  return ElectricalEngine;
}
