export interface PublicationLink {
  label: string;
  href: string;
  ariaLabel?: string;
}

export interface PublicPublication {
  id: string;
  kind: 'book' | 'article' | 'thesis';
  title: string;
  author: string;
  year: number;
  description: string;
  identifiers: { label: string; value: string }[];
  links: PublicationLink[];
  reportedDirectUrl?: string;
  reportedAsin?: string;
}

export const publications: PublicPublication[] = [
  {
    id: 'arquitectura-del-microcosmos',
    kind: 'book',
    title: 'Arquitectura del Microcosmos: Cómo el universo llegó a comprenderse a sí mismo',
    author: 'Diego Alberto Parra Garzón',
    year: 2026,
    description: 'Publicación académica independiente.',
    identifiers: [
      { label: 'ISBN colombiano', value: '978-628-02-4469-3' },
      { label: 'Tapa blanda', value: '9798197380784' },
      { label: 'Tapa dura', value: '9798197381033' },
      { label: 'Biblioteca Nacional de Colombia', value: 'DD-042125' },
    ],
    links: [
      { label: 'Buscar en Amazon', ariaLabel: 'Buscar en Amazon: edición de tapa blanda', href: 'https://www.amazon.com/s?k=9798197380784' },
      { label: 'Buscar en Amazon', ariaLabel: 'Buscar en Amazon: edición de tapa dura', href: 'https://www.amazon.com/s?k=9798197381033' },
    ],
  },
  {
    id: 'la-entropia-del-silencio',
    kind: 'book',
    title: 'La Entropía del Silencio: Crónica de un universo ciego y la ficción de la estructura',
    author: 'Diego Alberto Parra Garzón',
    year: 2026,
    description: 'Publicación académica independiente.',
    identifiers: [
      { label: 'ISBN colombiano', value: '978-628-02-5061-8' },
      { label: 'Segunda edición impresa', value: '9798144678070' },
      { label: 'Depósito digital · Biblioteca Nacional de Colombia', value: 'DD-043950' },
    ],
    links: [
      { label: 'Buscar en Amazon', ariaLabel: 'Buscar en Amazon por ISBN de la segunda edición impresa', href: 'https://www.amazon.com/s?k=9798144678070' },
    ],
    reportedDirectUrl: 'https://www.amazon.com/dp/B0HSR27D69',
    reportedAsin: 'B0HSR27D69',
  },
  {
    id: 'griefbots-digital-bereavement',
    kind: 'article',
    title: 'Griefbots and Digital Bereavement: An Exploratory Review of Evidence, Risks, and Simulated Presence',
    author: 'Diego Alberto Parra Garzón',
    year: 2026,
    description: 'Artículo de investigación publicado online en OMEGA – Journal of Death and Dying el 11 de noviembre de 2026; indexado en PubMed.',
    identifiers: [
      { label: 'DOI', value: '10.1177/00302228261505683' },
      { label: 'PubMed · PMID', value: '43012651' },
    ],
    links: [
      { label: 'Consultar publicación', href: 'https://doi.org/10.1177/00302228261505683' },
      { label: 'PubMed', ariaLabel: 'Ver registro del artículo en PubMed', href: 'https://pubmed.ncbi.nlm.nih.gov/43012651/' },
    ],
  },
  {
    id: 'tesis-maestria-educacion',
    kind: 'thesis',
    title: 'Tesis de Maestría en Educación',
    author: 'Diego Alberto Parra Garzón',
    year: 2026,
    description: 'Trabajo académico laureado de la Maestría en Educación.',
    identifiers: [],
    links: [],
  },
];

export const academicProfiles = [
  { label: 'ORCID', href: 'https://orcid.org/0000-0002-5805-6766' },
  { label: 'GitHub', href: 'https://github.com/Diego-debian' },
  { label: 'YouTube', href: 'https://www.youtube.com/@diegodebian' },
];
