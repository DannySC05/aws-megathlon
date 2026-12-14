export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public detalle?: unknown,
  ) {
    super(message);
  }
}

export const noAutenticado = () => new AppError(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar.');
export const prohibido = (msg = 'Tu rol no permite esta acción.') => new AppError(403, 'PROHIBIDO', msg);
export const noEncontrado = (msg = 'Recurso no encontrado.') => new AppError(404, 'NO_ENCONTRADO', msg);
export const invalido = (msg: string, detalle?: unknown) => new AppError(400, 'VALIDACION', msg, detalle);
export const conflicto = (msg: string, code = 'CONFLICTO') => new AppError(409, code, msg);
