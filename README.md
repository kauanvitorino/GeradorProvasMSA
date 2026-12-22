# Gerador de Provas MSA

Gerador de provas do MSA (Método Simplificado de Aprendizagem Musical):
banco de questões de redação própria, gerador de avaliação com quantidade de questões definida pelo instrutor (1–60, padrão 15)
por fase, provas salvas, PDF da prova e do gabarito e calculadora de nota.

**Site (GitHub Pages):** https://kauanvitorino.github.io/GeradorProvasMSA/

## Como funciona

- Site estático, sem servidor: o banco de questões e as provas salvas ficam
  no aparelho de quem usa (`localStorage` do navegador).
- Na primeira abertura, o banco é semeado com as 78 questões iniciais e o
  índice de tópicos do MSA. Edições e exclusões valem só naquele aparelho.
- As questões são de redação própria, referenciadas por período/fase/item/
  página do MSA. Questões marcadas "conferir gabarito" pedem revisão do
  instrutor antes de aplicar.

## Como atualizar

```bash
npm install
npm run dev      # desenvolvimento local
npm run build    # gera o site estático em docs/
```

Depois do build, commite e envie (`git push`) — o GitHub Pages publica a
pasta `docs/` da branch `main` automaticamente.

Estrutura: código-fonte em `src/` (tela em `App.tsx`, gerador em
`generator.ts`, banco inicial em `seed-data.ts`, armazenamento local em
`api.ts`, PDF em `pdf.ts`).
