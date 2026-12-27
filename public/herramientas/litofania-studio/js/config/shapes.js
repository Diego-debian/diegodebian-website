// Formas de litofanía. Solo las habilitadas generan malla y exportación.
// orientation: cómo sale en el 3MF. 'vertical' = de pie (X ancho, Y espesor, Z alto, relieve hacia -Y);
//              'flat' = acostada sobre la cara posterior (Z = espesor).
export const SHAPES = {
  flat:     { label: '1. Litofanía Plana (Lámpara rectangular)', file: 'plana',      orientation: 'vertical', enabled: true },
  curved:   { label: '2. Litofanía Curva',                       file: 'curva',      orientation: 'vertical', enabled: true },
  cylinder: { label: '3. Cilíndrica 360°',                       file: 'cilindrica', orientation: 'vertical', enabled: true },
  sphere:   { label: '4. Esférica (deshabilitada: malla abierta)', enabled: false },
  heart:    { label: '5. Corazón',                               file: 'corazon',    orientation: 'flat',     enabled: true },
  ornament: { label: '6. Adorno Navideño',                       file: 'adorno',     orientation: 'flat',     enabled: true },
  cube:     { label: '7. Cubo Fotográfico (deshabilitado: malla abierta)', enabled: false }
};
