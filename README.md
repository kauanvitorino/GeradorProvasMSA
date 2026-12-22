# Gerador de Provas MSA

Gerador de provas do MSA (Método Simplificado de Aprendizagem Musical):
banco de 395 questões (78 de redação própria + 317 exercícios importados do
Caderno de Exercícios das Aulas do MSA v2.4, com imagens e gabarito a conferir),
gerador de avaliação por fase com quantidade definida pelo instrutor (1–60,
padrão 15, campo digitável) e níveis 1/2/3 multi-selecionáveis, fases multi-selecionáveis, provas salvas, PDF da prova
e do gabarito e calculadora de nota.

**Site (GitHub Pages):** https://kauanvitorino.github.io/GeradorProvasMSA/

## Como funciona

- Site estático, sem servidor: o banco de questões e as provas salvas ficam
  no aparelho de quem usa (`localStorage` do navegador).
- Na primeira abertura, o banco é semeado com as 395 questões e o índice de
  tópicos do MSA. Quem já usava o site recebe os 317 importados uma única vez,
  sem perder edições nem provas salvas. Edições e exclusões valem só naquele
  aparelho.
- As 78 iniciais são de redação própria, referenciadas por período/fase/item/
  página do MSA. Os 317 importados vieram sem gabarito no documento: entram
  marcados "conferir gabarito" para o instrutor marcar a certa em Editar antes
  de aplicar. As 90 imagens dos exercícios vão embutidas no site (base64 em
  `src/caderno-imagens.ts`), então não quebram na tela nem no PDF.

## Como atualizar

```bash
npm install
npm run dev      # desenvolvimento local
npm run build    # gera o site estático em docs/
```

Depois do build, commite e envie (`git push`) — o GitHub Pages publica a
pasta `docs/` da branch `main` automaticamente.

Estrutura: código-fonte em `src/` (tela em `App.tsx`, gerador em
`generator.ts`, banco inicial em `seed-data.ts`, exercícios importados em
`caderno-seed.ts`, imagens em `caderno-imagens.ts`, armazenamento local em
`api.ts`, PDF em `pdf.ts`).
