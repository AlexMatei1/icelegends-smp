import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError } from "zod";
import type { ErrorCode } from "../types/models.js";

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: Record<string, string[]>;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function zodErrorToAppError(err: ZodError): AppError {
  const details: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    if (!details[key]) {
      details[key] = [];
    }
    details[key].push(issue.message);
  }
  return new AppError(400, "VALIDATION_ERROR", "Datele trimise nu sunt valide.", details);
}

export function parseOrThrow<T>(
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: ZodError } },
  input: unknown
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw zodErrorToAppError(result.error);
  }
  return result.data;
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: "NOT_FOUND" satisfies ErrorCode,
      message: "Resursa solicitată nu a fost găsită.",
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const appErr = zodErrorToAppError(err);
    res.status(appErr.status).json({
      error: {
        code: appErr.code,
        message: appErr.message,
        ...(appErr.details ? { details: appErr.details } : {}),
      },
    });
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.too.large"
  ) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR" satisfies ErrorCode,
        message: "Corpul cererii depășește limita maximă de 64KB.",
      },
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR" satisfies ErrorCode,
        message: "JSON invalid în corpul cererii.",
      },
    });
    return;
  }

  console.error("[api:error]", err);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR" satisfies ErrorCode,
      message: "A apărut o eroare internă de server.",
    },
  });
}
