/**
 * Contas de administração principal ("admin master"): têm SEMPRE o perfil
 * SUPER_ADMINISTRADOR e não podem ser despromovidas, desactivadas nem ter as
 * sessões terminadas por outra pessoa através da API.
 *
 * Segurança: o Biblia.ao ainda não verifica e-mails. Para ninguém conseguir
 * "apanhar" um destes endereços, eles ficam RESERVADOS: não se registam pelo
 * site nem se criam por Microsoft/Google. A conta é criada ou promovida só pelo
 * operador, com `npm run admin:garantir` (apps/api/prisma/garantir-super-admin.ts).
 *
 * Lista fixa no código + SUPER_ADMIN_EMAILS (separados por vírgula) para acrescentar.
 */
export const SUPER_ADMINS_FIXOS = ['vass_ama@hotmail.com'];

export function emailsProtegidos(): string[] {
  const extra = (process.env.SUPER_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...SUPER_ADMINS_FIXOS.map((e) => e.toLowerCase()), ...extra])];
}

export function eProtegido(email: string | null | undefined): boolean {
  return Boolean(email) && emailsProtegidos().includes(email!.trim().toLowerCase());
}
