'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { estaLida, progressoLocal, registarLeitura } from './progresso';

const CHAVE_LETRA = 'biblia_biblioteca_letra';
const TAMANHOS = [16, 17, 18, 20, 22, 24];

type Props = {
  readingId: string;
  estudo: string;
  estudoTitulo: string;
  unidade: string;
  unidadeTitulo: string;
  leitura: string;
  leituraTitulo: string;
  leituraRotulo: string | null;
  hrefAnterior: string | null;
  hrefSeguinte: string | null;
  children: ReactNode;
};

/**
 * Partes interactivas do leitor diário: tamanho de letra, barra de progresso
 * do dia, registo de «Continuar a ler», marcar como lida e setas do teclado.
 * O texto é renderizado no servidor e passado como `children` (scroll natural
 * dentro do dia; uma leitura por página).
 */
export function LeitorCliente(props: Props) {
  const router = useRouter();
  const [tamanho, setTamanho] = useState(18);
  const [lida, setLida] = useState(false);
  const [avanco, setAvanco] = useState(0);
  const chave = `${props.unidade}/${props.leitura}`;

  // Preferência de letra e estado "lida" guardados no dispositivo.
  useEffect(() => {
    try {
      const t = Number(localStorage.getItem(CHAVE_LETRA));
      if (TAMANHOS.includes(t)) setTamanho(t);
    } catch {}
    setLida(estaLida(progressoLocal(props.estudo), props.readingId, chave));
    // Regista esta leitura como a última aberta («Continuar a ler») e reconcilia
    // o estado "lida" com a conta (p. ex. marcado noutro dispositivo).
    registarLeitura({
      readingId: props.readingId,
      estudo: props.estudo,
      estudoTitulo: props.estudoTitulo,
      unidade: props.unidade,
      unidadeTitulo: props.unidadeTitulo,
      leitura: props.leitura,
      leituraTitulo: props.leituraTitulo,
      leituraRotulo: props.leituraRotulo,
    }).then((p) => setLida(estaLida(p, props.readingId, chave)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.readingId]);

  // Barra fina de progresso do dia.
  useEffect(() => {
    const atualizar = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setAvanco(total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 1);
    };
    atualizar();
    window.addEventListener('scroll', atualizar, { passive: true });
    window.addEventListener('resize', atualizar);
    return () => {
      window.removeEventListener('scroll', atualizar);
      window.removeEventListener('resize', atualizar);
    };
  }, []);

  // Setas esquerda/direita: leitura anterior/próxima (fora de campos de texto).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))) return;
      if (e.key === 'ArrowLeft' && props.hrefAnterior) router.push(props.hrefAnterior);
      if (e.key === 'ArrowRight' && props.hrefSeguinte) router.push(props.hrefSeguinte);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [props.hrefAnterior, props.hrefSeguinte, router]);

  function mudarLetra(delta: number) {
    const i = TAMANHOS.indexOf(tamanho);
    const novo = TAMANHOS[Math.min(TAMANHOS.length - 1, Math.max(0, (i < 0 ? 2 : i) + delta))];
    setTamanho(novo);
    try {
      localStorage.setItem(CHAVE_LETRA, String(novo));
    } catch {}
  }

  async function alternarLida() {
    const nova = !lida;
    setLida(nova);
    await registarLeitura({
      readingId: props.readingId,
      estudo: props.estudo,
      estudoTitulo: props.estudoTitulo,
      unidade: props.unidade,
      unidadeTitulo: props.unidadeTitulo,
      leitura: props.leitura,
      leituraTitulo: props.leituraTitulo,
      leituraRotulo: props.leituraRotulo,
      concluida: nova,
    });
  }

  const botao =
    'inline-flex h-9 w-9 items-center justify-center rounded-full border border-sacred-200 text-sacred-700 hover:border-gold-500 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-sacred-600 dark:text-parchment-100';

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed left-0 top-0 z-50 h-[3px] bg-gold-500 transition-[width] duration-150"
        style={{ width: `${avanco * 100}%` }}
      />
      <div className="mb-8 flex items-center justify-end gap-2" role="group" aria-label="Tamanho do texto">
        <button type="button" onClick={() => mudarLetra(-1)} disabled={tamanho === TAMANHOS[0]} className={botao} aria-label="Diminuir o texto">
          <Minus size={16} />
        </button>
        <span className="w-10 text-center text-xs text-sacred-500 dark:text-parchment-200" aria-live="polite">
          {tamanho}px
        </span>
        <button
          type="button"
          onClick={() => mudarLetra(1)}
          disabled={tamanho === TAMANHOS[TAMANHOS.length - 1]}
          className={botao}
          aria-label="Aumentar o texto"
        >
          <Plus size={16} />
        </button>
      </div>

      <div style={{ fontSize: `${tamanho}px` }}>{props.children}</div>

      <div className="mt-12 flex justify-center">
        <button
          type="button"
          onClick={alternarLida}
          aria-pressed={lida}
          className={`inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
            lida
              ? 'border-sacred-700 bg-sacred-700 text-white dark:border-gold-500 dark:bg-gold-500 dark:text-sacred-900'
              : 'border-sacred-200 text-sacred-700 hover:border-gold-500 dark:border-sacred-600 dark:text-parchment-100'
          }`}
        >
          <Check size={16} aria-hidden="true" />
          {lida ? 'Leitura concluída' : 'Marcar como lida'}
        </button>
      </div>
    </>
  );
}
