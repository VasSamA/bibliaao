/**
 * Cria ou confirma a conta de administração principal ("admin master").
 *
 *   npm run admin:garantir                      (usa vass_ama@hotmail.com)
 *   npm run admin:garantir -- outro@exemplo.ao  (tem de estar em SUPER_ADMIN_EMAILS)
 *   Opções: --sim (não pede confirmação), --nova-senha (define nova palavra-passe)
 *   Sem terminal interactivo: SENHA_ADMIN=... e NOME_ADMIN=... no ambiente.
 *
 * Usa DATABASE_URL (ou DIRECT_URL). Corre só pelo operador, contra a base certa.
 * - Se a conta não existe: cria-a com SUPER_ADMINISTRADOR e a palavra-passe indicada.
 * - Se existe: depois de confirmar que é sua, põe SUPER_ADMINISTRADOR e activa-a.
 * A partir daí a API repõe o perfil ao arrancar e recusa despromover, desactivar
 * ou terminar as sessões desta conta por outra pessoa (contas-protegidas.ts).
 * Para entrar com a conta Microsoft do mesmo e-mail: entrar com a palavra-passe e
 * associar em Definições > Contas associadas.
 */
import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import * as readline from 'readline';
import { SUPER_ADMINS_FIXOS, emailsProtegidos } from '../src/common/utils/contas-protegidas';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const email = (args.find((a) => !a.startsWith('--')) ?? SUPER_ADMINS_FIXOS[0]).trim().toLowerCase();
const sim = args.includes('--sim');
const novaSenha = args.includes('--nova-senha');

function perguntar(texto: string, oculto = false): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (oculto) {
    (rl as any)._writeToOutput = (s: string) => {
      if (s.startsWith(texto)) (rl as any).output.write(texto);
    };
  }
  return new Promise((ok) =>
    rl.question(texto, (r) => {
      rl.close();
      if (oculto) process.stdout.write('\n');
      ok(r.trim());
    }),
  );
}

async function senha(): Promise<string> {
  const s = process.env.SENHA_ADMIN ?? (await perguntar('Palavra-passe (mín. 12 caracteres): ', true));
  if (s.length < 12) throw new Error('A palavra-passe tem de ter pelo menos 12 caracteres.');
  if (!process.env.SENHA_ADMIN && (await perguntar('Repita a palavra-passe: ', true)) !== s) throw new Error('As palavras-passe não coincidem.');
  return s;
}

async function main() {
  if (!emailsProtegidos().includes(email)) {
    throw new Error(`${email} não está na lista de contas de administração principal (SUPER_ADMIN_EMAILS).`);
  }
  const existente = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  let id: string;
  if (existente) {
    console.log(`Conta encontrada: ${existente.name} <${existente.email}>, criada em ${existente.createdAt.toISOString().slice(0, 10)}, perfil ${existente.role}.`);
    if (!sim && !/^s/i.test(await perguntar('Confirma que esta conta é sua e deve ser administração principal? [s/N] '))) {
      console.log('Cancelado.');
      return;
    }
    const data: Record<string, unknown> = { role: UserRole.SUPER_ADMINISTRADOR, isActive: true };
    if (novaSenha) Object.assign(data, { passwordHash: await argon2.hash(await senha()), hasPassword: true });
    await prisma.user.update({ where: { id: existente.id }, data });
    id = existente.id;
  } else {
    const nome = process.env.NOME_ADMIN ?? ((await perguntar('Nome (Enter = Administrador): ')) || 'Administrador');
    const u = await prisma.user.create({
      data: {
        name: nome,
        email,
        passwordHash: await argon2.hash(await senha()),
        hasPassword: true,
        role: UserRole.SUPER_ADMINISTRADOR,
        emailVerifiedAt: new Date(), // confirmado pelo operador
      },
    });
    id = u.id;
    console.log(`Conta criada: ${nome} <${email}>.`);
  }
  await prisma.auditLog.create({
    data: { action: 'admin.master.garantir', entityType: 'user', entityId: id, metadata: { email, novaSenha: novaSenha || !existente } },
  });
  console.log(`OK: ${email} é SUPER_ADMINISTRADOR (administração principal protegida).`);
}

main()
  .catch((e) => {
    console.error(`Erro: ${e.message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
