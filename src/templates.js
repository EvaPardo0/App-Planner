// Plantillas de partida (genéricas, sin datos de ninguna empresa).
// offset = días laborables respecto a la fecha ancla (negativo = antes).
// after = clave de otra tarea: esta queda "durmiente" hasta que aquella se complete;
// afterOffset = días laborables tras completarse.
export const SEED_TEMPLATES = [
  {
    id: 'tpl-campana-ensayo',
    type: 'template',
    name: 'Campaña de ensayo',
    anchorLabel: 'Fecha de ejecución del ensayo',
    tasks: [
      { key: 'spec', ms: 'm-trr', title: 'Leer especificación y requisitos de ensayo', size: 'M', taskType: 'do', offset: -15 },
      { key: 'plan', ms: 'm-trr', title: 'Redactar plan de ensayo', size: 'L', taskType: 'do', offset: -12 },
      { key: 'mat', ms: 'm-trr', title: 'Pedir material, utillaje y servicios externos', size: 'S', taskType: 'check', offset: -12 },
      { key: 'proc', ms: 'm-trr', title: 'Redactar procedimiento de ensayo', size: 'L', taskType: 'do', offset: -9 },
      { key: 'cal', ms: 'm-trr', title: 'Comprobar calibraciones vigentes', size: 'S', taskType: 'do', offset: -7 },
      { key: 'res', ms: 'm-trr', title: 'Reservar equipos e instalación', size: 'S', taskType: 'do', offset: -7 },
      { key: 'trr', ms: 'm-trr', title: 'Preparar TRR (revisión de preparación)', size: 'M', taskType: 'do', offset: -2 },
      { key: 'exec', ms: 'm-exec', title: 'Ejecución del ensayo', size: 'M', taskType: 'check', offset: 0 },
      { key: 'data', ms: 'm-rep', title: 'Procesar datos del ensayo', size: 'M', taskType: 'do', after: 'exec', afterOffset: 1 },
      { key: 'rep', ms: 'm-rep', title: 'Redactar informe de ensayo', size: 'L', taskType: 'do', after: 'data', afterOffset: 1 },
      { key: 'ptr', ms: 'm-rep', title: 'Revisión post-ensayo y cierre', size: 'S', taskType: 'do', after: 'rep', afterOffset: 2 },
    ],
    milestones: [
      { key: 'm-trr', name: 'TRR', offset: -1 },
      { key: 'm-exec', name: 'Ensayo', offset: 0 },
      { key: 'm-rep', name: 'Informe entregado', offset: 8, dependsOn: ['m-exec'] },
    ],
    deliverables: ['Plan de ensayo', 'Procedimiento de ensayo', 'Informe de ensayo'],
  },
  {
    id: 'tpl-arranque-proyecto',
    type: 'template',
    name: 'Arranque de proyecto nuevo',
    anchorLabel: 'Fecha de arranque',
    tasks: [
      { key: 'doc', title: 'Estudiar documentación del proyecto', size: 'L', taskType: 'do', offset: 0 },
      { key: 'who', title: 'Identificar personas, proveedores y responsables', size: 'S', taskType: 'do', offset: 1 },
      { key: 'ko', title: 'Preparar reunión de arranque', size: 'M', taskType: 'do', offset: 2 },
      { key: 'plan', title: 'Plan de trabajo con hitos', size: 'M', taskType: 'do', after: 'ko', afterOffset: 1 },
      { key: 'res', title: 'Asegurar recursos, material y servicios', size: 'S', taskType: 'check', after: 'plan', afterOffset: 1 },
    ],
    milestones: [{ key: 'm-ko', name: 'Arranque', offset: 2 }],
    deliverables: [],
  },
];
