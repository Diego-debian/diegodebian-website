export const STAGES = [
  { id: 1, name: 'Importación', sub: 'Foto y STL' },
  { id: 2, name: 'Litofanía 3D', sub: 'Malla y espesor' },
  { id: 3, name: 'Diseño de Caja', sub: 'Carcasa paramétrica' },
  { id: 4, name: 'Electrónica', sub: 'LED, USB-C, cables' },
  { id: 5, name: 'Simulación Óptica', sub: 'Transmisión de luz' },
  { id: 6, name: 'Impresión 3D', sub: 'FDM capa por capa' },
  { id: 7, name: 'Ensamblaje', sub: 'Vista explosionada' },
  { id: 8, name: 'Presentación', sub: 'Escenarios y COP' }
];

export const ASSEMBLY_STEPS = [
  { title: 'Vista Explosionada Completa', desc: 'Todos los subconjuntos separados para inspección.' },
  { title: '1. Carcasa Base', desc: 'Posicionamiento del chasis impreso en PLA con ranuras y canales.' },
  { title: '2. Conector USB-C y Fuente 5V', desc: 'Instalación del puerto USB-C en el alojamiento posterior.' },
  { title: '3. Interruptor Lateral', desc: 'Inserción a presión del interruptor basculante en la pared lateral.' },
  { title: '4. Módulo LED y Cableado', desc: 'Fijación de LEDs en soportes internos y enrutado rojo/negro.' },
  { title: '5. Difusor Luminoso', desc: 'Colocación de la lámina difusora para homogeneizar la luz.' },
  { title: '6. Inserción de Litofanía', desc: 'Deslizamiento de la litofanía en las ranuras frontales.' },
  { title: '7. Tapa Posterior y Tornillos', desc: 'Cierre de la tapa desmontable y apriete de los 4 tornillos M3.' },
  { title: '8. Producto Terminado y Prueba', desc: 'Ensamblaje completo. ¡Pulsa el interruptor virtual para encender!' }
];
