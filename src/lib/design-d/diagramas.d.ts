export type DiagramName = "telefono" | "pieza" | "sistema" | "plano" | "carcasa" | "soporte" | "repuesto" | "caja" | "llavero" | "resina" | "protector";
export interface DiagramOptions { label?: string; cls?: string; on?: string }
export function renderDiagram(name: DiagramName, options?: DiagramOptions): string;
