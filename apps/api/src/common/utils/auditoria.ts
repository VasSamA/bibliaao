import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Regista um evento em audit_logs (mesma tabela do AuditLogInterceptor), com
 * acção semântica e metadados. Nunca falha o pedido por causa da auditoria.
 */
export function auditar(
  prisma: PrismaService,
  evento: {
    userId?: string | null;
    action: string;
    entityType?: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
) {
  return prisma.auditLog
    .create({
      data: {
        userId: evento.userId ?? null,
        action: evento.action,
        entityType: evento.entityType,
        entityId: evento.entityId,
        metadata: (evento.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ipAddress: evento.ipAddress ?? undefined,
        userAgent: evento.userAgent?.slice(0, 300) ?? undefined,
      },
    })
    .catch(() => undefined);
}

/** Converte "30d", "15m", "12h", "45s" (ou número de segundos) em milissegundos. */
export function duracaoMs(valor: string | undefined, omissao: string): number {
  const v = (valor ?? omissao).trim();
  const m = /^(\d+)\s*([smhd]?)$/.exec(v);
  if (!m) return duracaoMs(undefined, omissao);
  const n = Number(m[1]);
  const mult = { '': 1000, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as '' | 's' | 'm' | 'h' | 'd'];
  return n * mult;
}
