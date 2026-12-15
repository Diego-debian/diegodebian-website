// Diseños digitales disponibles por encargo (llaveros y adornos).
// Las imágenes son vistas del diseño, no fotografías de piezas impresas.
// Sin precios ni existencias: se cotiza cada pedido.
export type DesignCategory =
  | 'Fauna colombiana'
  | 'Navidad'
  | 'Mascotas'
  | 'Mensajes familiares'
  | 'Profesiones'
  | 'Personalizados';

export interface Design {
  /** Nombre de archivo en /images/disenos/<id>-480.webp y -960.webp. */
  id: string;
  name: string;
  category: DesignCategory;
  summary: string;
  /** Hay una segunda versión del dibujo en <id>-b. */
  hasAlternate?: boolean;
  /** Sale primero en los destacados de Inicio. */
  featured?: boolean;
}

export const designs: Design[] = [
  { id: 'jaguar-bebe', name: 'Jaguar bebé navideño', category: 'Fauna colombiana', summary: 'Jaguar cachorro con gorro y bufanda.' },
  { id: 'oso-anteojos', name: 'Oso de anteojos', category: 'Fauna colombiana', summary: 'Oso de anteojos con gorro navideño y regalo.', hasAlternate: true },
  { id: 'condor-andino', name: 'Cóndor andino', category: 'Fauna colombiana', summary: 'Cóndor de los Andes con gorro y bufanda.', hasAlternate: true },
  { id: 'chiguiro', name: 'Chigüiro navideño', category: 'Fauna colombiana', summary: 'Chigüiro sonriente con gorro y bufanda.', hasAlternate: true },
  { id: 'papa-noel', name: 'Papá Noel en esfera', category: 'Navidad', summary: 'Papá Noel en un marco circular con estrellas.' },
  { id: 'reno', name: 'Reno en esfera', category: 'Navidad', summary: 'Reno con bufanda en un marco circular.' },
  { id: 'pinguino-arbol', name: 'Pingüino con árbol', category: 'Navidad', summary: 'Pingüino con regalos y árbol de Navidad.' },
  { id: 'husky', name: 'Husky «Modo travieso»', category: 'Mascotas', summary: 'Husky con gorro y el mensaje «Modo travieso».' },
  { id: 'pug', name: 'Pug «Yo no fui»', category: 'Mascotas', summary: 'Pug enredado en luces con el mensaje «Yo no fui».' },
  { id: 'michis', name: '«Navidad con michis»', category: 'Mascotas', summary: 'Gato navideño junto a una natilla.' },
  { id: 'mi-abuelita', name: '«Mi abuelita»', category: 'Mensajes familiares', summary: 'Abuelita con un corazón.' },
  { id: 'mi-mayor-tesoro', name: '«Mi mayor tesoro»', category: 'Mensajes familiares', summary: 'Un abrazo con gorros navideños.' },
  { id: 'juntos-es-mejor', name: '«Juntos es mejor»', category: 'Mensajes familiares', summary: 'Natilla y buñuelo, inseparables.' },
  { id: 'chef', name: 'Chef navideña', category: 'Profesiones', summary: 'Figura con gorro de cocina, batidor y cupcake.' },
  { id: 'veterinaria', name: 'Veterinaria navideña', category: 'Profesiones', summary: 'Figura con bata y un cachorro en brazos.' },
  { id: 'dulce-hogar', name: '«Dulce hogar»', category: 'Personalizados', summary: 'Casita nevada como base para un mensaje de tu familia.' },
];
