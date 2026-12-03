import type { CasoContenido, PreguntaContenido, Rubrica } from './casos-m3.api';

/** Etapas del constructor docente (DC-CIERRE-DOCENTE-03). */
export type EtapaConstructor =
  | 'informacion'
  | 'escenarios'
  | 'personajes'
  | 'dialogos'
  | 'preguntas'
  | 'rubrica'
  | 'vista-previa'
  | 'publicacion';

export interface Requisito {
  /** Etapa donde se corrige. */
  readonly etapa: EtapaConstructor;
  readonly texto: string;
  /** Pregunta afectada, para señalarla en «Preguntas y respuestas». */
  readonly idPregunta?: string;
}

export type EstadoPregunta = 'sin-opciones' | 'sin-correcta' | 'varias-correctas' | 'lista';

/**
 * Refleja `CasoValidation.assertValidSingleChoiceQuestion` (M3): opciones no vacías y exactamente una correcta.
 * Solo orienta al docente; quien decide es siempre el servidor al publicar.
 */
export function estadoPregunta(p: PreguntaContenido): EstadoPregunta {
  const opciones = p.opciones ?? [];
  if (opciones.length === 0) return 'sin-opciones';
  const correctas = opciones.filter((o) => o.esCorrecta).length;
  if (correctas === 0) return 'sin-correcta';
  return correctas > 1 ? 'varias-correctas' : 'lista';
}

export const TEXTO_ESTADO_PREGUNTA: Readonly<Record<EstadoPregunta, string>> = {
  'sin-opciones': 'Faltan las opciones de respuesta',
  'sin-correcta': 'Falta marcar la respuesta correcta',
  'varias-correctas': 'Tiene más de una respuesta correcta',
  lista: 'Lista',
};

/**
 * Requisitos de publicación pendientes según `CasoValidation.assertPublishable` (M3): al menos una pregunta, cada
 * pregunta con opciones y exactamente una correcta, y una rúbrica con al menos un criterio. Lista vacía = cumple.
 */
export function requisitosPendientes(
  contenido: CasoContenido,
  rubrica: Rubrica | null,
): Requisito[] {
  const lista: Requisito[] = [];
  const preguntas = contenido.escenarios.flatMap((e) => e.preguntas);
  if (preguntas.length === 0)
    lista.push({
      etapa: 'preguntas',
      texto: 'Añade al menos una pregunta con sus opciones de respuesta.',
    });
  preguntas.forEach((p, i) => {
    const estado = estadoPregunta(p);
    if (estado === 'lista') return;
    lista.push({
      etapa: 'preguntas',
      idPregunta: p.idPregunta,
      texto: `Pregunta ${i + 1} «${resumir(p.enunciado)}»: ${TEXTO_ESTADO_PREGUNTA[estado].toLowerCase()}.`,
    });
  });
  if (!rubrica || rubrica.criterios.length === 0)
    lista.push({ etapa: 'rubrica', texto: 'Configura la rúbrica con al menos un criterio.' });
  // DC-CIERRE-AJUSTE-03: M6 (EstrategiaPonderadaS1, PESOS_INCOMPLETOS) no evalúa un intento si alguna pregunta carece
  // de valor en la rúbrica. M3 aún no lo exige al publicar; se advierte aquí para no publicar un caso no evaluable.
  if (rubrica && rubrica.criterios.length > 0) {
    preguntas.forEach((p, i) => {
      if (tieneValor(rubrica, p.idPregunta)) return;
      lista.push({
        etapa: 'rubrica',
        idPregunta: p.idPregunta,
        texto: `Pregunta ${i + 1} «${resumir(p.enunciado)}»: falta su valor en la rúbrica (sin él no se podrá evaluar).`,
      });
    });
  }
  return lista;
}

/** Valor de una pregunta en la rúbrica (> 0), como lo exige M6 para calificar. */
export function tieneValor(rubrica: Rubrica | null, idPregunta: string): boolean {
  const id = idPregunta.toLowerCase();
  return (rubrica?.preguntas ?? []).some(
    (a) => a.idPregunta.toLowerCase() === id && Number(a.valorPregunta) > 0,
  );
}

/** Cobertura de valores: cuántas preguntas del caso tienen valor en la rúbrica. */
export function coberturaValores(
  contenido: CasoContenido | null,
  rubrica: Rubrica | null,
): { conValor: number; total: number } {
  const preguntas = contenido?.escenarios.flatMap((e) => e.preguntas) ?? [];
  return {
    conValor: preguntas.filter((p) => tieneValor(rubrica, p.idPregunta)).length,
    total: preguntas.length,
  };
}

export function resumir(texto: string, max = 60): string {
  const t = texto.trim().replace(/\s+/g, ' ');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * Mensajes para el docente por código de M3 en publicación (CasoGestionExceptionHandler y narrativa). No incluyen
 * códigos HTTP, ETag ni identificadores: esos datos se muestran aparte como detalle técnico.
 */
export const MENSAJES_PUBLICACION: Readonly<Record<string, string>> = {
  CASE_INCOMPLETE: 'El caso todavía no tiene preguntas. Añádelas en «Preguntas y respuestas».',
  INVALID_QUESTION:
    'Hay preguntas sin opciones de respuesta. Revísalas en «Preguntas y respuestas».',
  INCONSISTENT_OPTIONS:
    'Cada pregunta necesita exactamente una respuesta correcta. Revisa las preguntas señaladas en «Preguntas y respuestas».',
  INCOMPLETE_RUBRIC: 'La rúbrica está incompleta: añade al menos un criterio en «Rúbrica».',
  // DC-CIERRE-EVALUACION-FINAL-01: regla de M3 alineada con M6 (sin valor en cada pregunta no se puede calificar).
  QUESTION_WEIGHTS_INCOMPLETE:
    'Hay preguntas sin valor en la rúbrica y el caso no se podría evaluar. Asigna un valor a cada pregunta en «Rúbrica».',
  ALREADY_PUBLISHED: 'El caso ya estaba publicado.',
  CASE_NOT_EDITABLE: 'El caso no admite cambios en su estado actual.',
  ARCHIVED_CASE_OPERATION_PENDING: 'El caso está archivado y no admite cambios.',
  EVALUABLE_CONTENT_LOCKED:
    'El caso ya tiene una sesión programada y su contenido quedó bloqueado.',
  STALE_CASE:
    'El caso cambió desde la última lectura (otra pestaña u otra etapa). Se volvió a leer: revisa los requisitos y publica de nuevo.',
  IF_MATCH_REQUIRED: 'Falta la versión del caso. Vuelve a cargar la información.',
  CASO_NO_PUBLICABLE: 'El guion solo se publica después de publicar el caso.',
  SIN_BORRADOR: 'No hay un guion guardado pendiente de publicar.',
  CONTENIDO_BLOQUEADO: 'El caso ya tiene una sesión programada: el guion quedó bloqueado.',
};
