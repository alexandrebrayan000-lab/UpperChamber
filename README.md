# UpperChamber

Aplicativo focado em preparação manual de sermões com acesso integrado à Bíblia Sagrada, sem geração de conteúdo por IA.

## Recursos da v1

- **Editor de sermões livre**: digitação manual e ditado por voz (`pt-BR`, via Web Speech API do navegador) com salvamento automático local (`localStorage`).
- **Estruturas de sermão**: escolha entre **Sermão Expositivo**, **Sermão Temático** ou **Sermão Textual** ao criar um novo sermão.
- **Histórico lateral**: crie, filtre, alterne e gerencie seus sermões em uma única tela.
- **Bíblia integrada offline (ACF)**: todos os 66 livros disponíveis com busca instantânea por palavra-chave ou referência direta (ex.: `João 3:16`, `Sl 23`, `1Co 13:4-7`).
- **Versículos mencionados**: marque versículos diretamente da Bíblia para mantê-los organizados com livro, capítulo, versículo e texto completo abaixo do sermão, podendo inserir citações na posição do cursor.
- **Modo Claro e Modo Escuro**: alternância rápida no topo com persistência da preferência.

## Rodar localmente

```bash
npm install
npm run dev
```

## Build de produção

```bash
npm run build
```

> **Nota para deploy na Vercel:** aponte o *Root Directory* (se subir a pasta inteira) ou suba diretamente o conteúdo desta pasta. O framework **Vite** usa `npm run build` com saída em `dist`.
