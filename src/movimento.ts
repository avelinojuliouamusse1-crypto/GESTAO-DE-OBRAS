import { useEffect, useRef, useState } from 'preact/hooks';

/** Quem pediu ao aparelho menos movimento vê tudo parado. */
export const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Número que desliza do valor antigo para o novo. */
export function useConta(alvo: number, ms = 500) {
  const [n, setN] = useState(() => calmo() ? alvo : 0), actual = useRef(n);
  useEffect(() => {
    const de = actual.current, por = (x: number) => { actual.current = x; setN(x); };
    if (de === alvo) return;
    // Num separador escondido o navegador pára as animações: o número fica logo certo.
    if (calmo() || document.hidden) return por(alvo);
    let pedido = 0; const inicio = performance.now();
    const passo = (agora: number) => {
      const q = Math.min(1, Math.max(0, (agora - inicio) / ms));
      por(Math.round(de + (alvo - de) * (1 - (1 - q) ** 3)));
      if (q < 1) pedido = requestAnimationFrame(passo);
    };
    pedido = requestAnimationFrame(passo);
    // Se o aparelho atrasar as animações, o número certo aparece na mesma.
    const fim = setTimeout(() => { cancelAnimationFrame(pedido); por(alvo); }, ms + 100);
    return () => { cancelAnimationFrame(pedido); clearTimeout(fim); };
  }, [alvo]);
  return n;
}

/** Nos botões, a cor espalha-se a partir do ponto do toque. O desenho está em estilo.css. */
export function ligarOnda() {
  document.addEventListener('pointerdown', e => {
    const b = (e.target as Element | null)?.closest?.<HTMLElement>('.botao, .b-t');
    if (!b || calmo() || (b as HTMLButtonElement).disabled) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--x', `${e.clientX - r.left}px`); b.style.setProperty('--y', `${e.clientY - r.top}px`);
    b.removeAttribute('data-onda'); void b.offsetWidth; b.setAttribute('data-onda', '');
  }, { passive: true });
  document.addEventListener('animationend', e => { if (e.animationName === 'onda') (e.target as Element).removeAttribute('data-onda'); });
}
