export const AppConfig = Object.freeze({
  product: 'DiegoDebian Christmas Studio',
  releaseState: 'Candidato funcional local · pendiente de aceptación',
  betaTemplateIds: Object.freeze(['tree', 'reindeer', 'snowman', 'star', 'bauble', 'dog_paw', 'santa', 'snowflake', 'villa', 'forest_band', 'winter_crown']),
  futureTemplateIds: Object.freeze(['bell', 'candycane', 'gingerbread', 'family_crest', 'first_christmas', 'heart', 'house', 'cat_silhouette']),
  colors: Object.freeze({
    base: '#E90045', text: '#F5F4EF', deco1: '#00C8E0', deco2: '#A020C0',
    suggested: Object.freeze([
      { name: 'Negro', hex: '#101010' }, { name: 'Blanco', hex: '#FFFFFF' },
      { name: 'Rojo', hex: '#D71920' }, { name: 'Amarillo', hex: '#F4D000' },
    ]),
  }),
  ranges: Object.freeze({
    width: [50, 120], height: [50, 120], thickness: [2, 6], reliefHeight: [0.8, 2.4],
    holeDiameter: [2.5, 5], textSize: [4, 12], textPositionMm: [-6, 6],
  }),
  limits: Object.freeze({ nameLength: 18, yearLength: 4, messageLength: 26, jsonBytes: 65536, templatePoints: 50000, triangles: 800000 }),
  printerBedMm: Object.freeze({ x: 220, y: 220 }),
  defaults: Object.freeze({
    templateId: 'tree', name: 'diegodebian', year: '', message: '', width: 80, height: 92,
    thickness: 3.2, reliefHeight: 1.2, holeEnabled: true, holeDiameter: 3, textSize: 7.5,
    textPositionMm: 0, holePosition: 'top', fontId: 'droid_sans_bold', colors: Object.freeze({ base: '#E90045', text: '#F5F4EF', deco1: '#00C8E0', deco2: '#A020C0' }),
  }),
  validateState(state) {
    if (!state || Object.getPrototypeOf(state) !== Object.prototype) throw new TypeError('Configuración JSON inválida.');
    const allowed = new Set(['templateId','name','year','message','width','height','thickness','reliefHeight','holeEnabled','holeDiameter','holePosition','fontId','textSize','textPositionMm','colors']);
    for (const key of Object.keys(state)) if (!allowed.has(key)) throw new TypeError(`Campo no permitido: ${key}`);
    if (!AppConfig.betaTemplateIds.includes(state.templateId)) throw new RangeError('La plantilla no está habilitada para esta beta.');
    for (const key of ['name','year','message']) if (typeof state[key] !== 'string') throw new TypeError(`${key} debe ser texto.`);
    if (state.name.length > AppConfig.limits.nameLength || state.year.length > AppConfig.limits.yearLength || state.message.length > AppConfig.limits.messageLength) throw new RangeError('El texto supera el límite permitido.');
    for (const [key, range] of Object.entries(AppConfig.ranges)) {
      const stateKey = key === 'reliefHeight' ? 'reliefHeight' : key;
      if (typeof state[stateKey] !== 'number' || !Number.isFinite(state[stateKey]) || state[stateKey] < range[0] || state[stateKey] > range[1]) throw new RangeError(`${stateKey} fuera del rango permitido.`);
    }
    if (typeof state.holeEnabled !== 'boolean' || typeof state.fontId !== 'string' || !['droid_sans_bold','droid_serif_bold'].includes(state.fontId) || !['top','upperLeft','upperRight'].includes(state.holePosition)) throw new TypeError('Opciones tipográficas o de agujero inválidas.');
    if (!state.colors || Object.getPrototypeOf(state.colors) !== Object.prototype || Object.keys(state.colors).some(k => !['base','text','deco1','deco2'].includes(k))) throw new TypeError('Paleta inválida.');
    for (const key of ['base','text','deco1','deco2']) if (typeof state.colors[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(state.colors[key])) throw new TypeError(`Color ${key} inválido.`);
    return true;
  },
});
