/* 클래스 합치기: 조건부(clsx) + 겹치는 Tailwind 클래스는 뒤의 것만 남김(tailwind-merge).
   우리 토큰 이름(text-ui 같은 글자 크기, text-mute 같은 색)을 알려 줘야 크기와 색을 헷갈리지 않음 */
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['xs', 's', 'ui', 'b', 'l', 'xl', 'h2', 'h1'],
      color: ['bg', 'panel', 'line', 'ink', 'mute', 'acc', 'gold', 'ice', 'vio'],
      radius: ['s', 'm', 'l'],
    },
  },
});

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));
