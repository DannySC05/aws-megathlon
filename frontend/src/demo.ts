export const deliveryStates = [
  'Pendiente', 'En preparación', 'Listo para envío', 'Enviado', 'Entregado',
] as const;

export const sampleObservations = [
  { country: 'Ecuador', counts: [25, 30, 25, 15, 5], units: [30, 35, 30, 18, 6] },
  { country: 'Otros países', counts: [225, 270, 225, 135, 45], units: [267, 321, 267, 160, 54] },
];

export const incident = {
  id: 'INC-014',
  title: 'Eliminaciones detectadas',
  severity: 'Alta',
  affected: ['SOL-024', 'SOL-107', 'SOL-318'],
};

export const references = [
  { label: 'Lote inicial validado · v1', fingerprint: '7db4…e102' },
  { label: 'Historial protegido · v4', fingerprint: 'bc91…f824' },
];
