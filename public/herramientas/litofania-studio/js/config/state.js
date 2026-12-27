// Estado inicial de la aplicación. Cada llamada devuelve un objeto nuevo.
export function createDefaultState() {
  return {
    stage: 1,
    theme: 'dark',
    nightMode: false,
    showGrid: true,
    sectionCut: false,
    cutawayOpacity: 0.35,
    selectedPart: 'lithophane',

    // Stage 1: Image & Imported STL
    image: {
      cropZoom: 1.0,
      cropX: 0,
      cropY: 0,
      brightness: 0,
      contrast: 10,
      gamma: 1.15,
      sharpness: 25,
      grayscale: true,
      invert: false,
      resolution: 180,
      importedStlName: null,
      importedStlTris: 0,
      importedStlDims: null
    },

    // Stage 2: Lithophane Geometry
    litho: {
      shape: 'flat', // flat, curved, cylinder, sphere, heart, ornament, cube
      width: 112,
      height: 92,
      tMin: 0.8,
      tMax: 3.2,
      curvature: 65, // degrees for curved
      border: 3.5,
      flipH: false,
      flipV: false
    },

    // Stage 3: Parametric Enclosure
    enclosure: {
      width: 120,
      height: 100,
      depth: 46,
      wall: 3.0,
      slotTolerance: 0.4,
      color: '#F5F4EF',
      showBackCover: true,
      showScrews: true
    },

    // Stage 4: Electronics
    electronics: {
      ledType: 'strip_5v', // strip_5v, single_led
      ledCount: 6,
      resistorOhm: 100, // for single_led
      switchOn: true,
      circuitValid: true,
      ledZOffset: 24, // mm behind lithophane
      ledYOffset: 0,
      switchYOffset: -18,
      showDiffuser: true,
      showExternalPSU: true,
      showWires: true
    },

    // Stage 5: Optical Simulation
    optics: {
      intensity: 95, // %
      colorTemp: 3300, // Kelvin (2700 - 6500)
      material: 'pla_white', // pla_white, pla_natural, petg_trans
      attenuation: 0.92, // mu coefficient
      ambientBoost: 0.12
    },

    // Stage 6: 3D Print Simulation (FDM)
    printer: {
      targetPart: 'lithophane', // lithophane, enclosure, back_cover
      layerHeight: 0.20,
      nozzleDia: 0.4,
      tempNozzle: 210,
      tempBed: 60,
      currentLayer: 1,
      totalLayers: 100,
      playing: false,
      speed: 2,
      headProgress: 0
    },

    // Stage 7: Assembly Simulation
    assembly: {
      step: 8,
      explodeFactor: 0, // 0..1
      playing: false,
      speed: 2,
      animAccum: 0
    },

    // Stage 8: Commercial Studio & COP Costs
    studio: {
      scene: 'desk', // desk, bedroom_night, nightstand, photo_studio, christmas
      lighting: 'night_warm', // night_warm, night_cool, day_studio
      autoRotate: true
    },
    costs: {
      filamentKgCOP: 88000,
      elecKwhCOP: 950,
      ledsCOP: 6500,
      switchCOP: 2200,
      usbcCOP: 3800,
      psuCOP: 12000,
      cablesScrewsCOP: 2500,
      laborCOP: 18000,
      packagingCOP: 4000,
      marginPct: 45
    }
  };
}
