/** Acessos só para a base de exemplo. Nunca são criados na base da empresa. */
const ids = ['p-amelia', 'p-bento', 'p-carla', 'p-dinis', 'p-edson', 'p-fatima', 'p-gil', 'p-helio', 'p-ivo', 'p-jorge', 'p-lina', 'p-mauro'];
export const DEMO = ids.map((pessoa, i) => ({ pessoa, telefone: `8400000${String(i + 1).padStart(2, '0')}`, segredo: i < 2 ? 'exemplo-mqs-2026' : '258147' }));
