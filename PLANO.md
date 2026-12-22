# Plano de melhorias

Foco novo: **aulas de inglês e conversas com amigos**. Reunião deixa de ser o assunto do app.

## Como está hoje

- `servidor.mjs` serve a página e pede respostas ao Claude Code. `pagina.html` faz o resto.
- As legendas ficam em `sessionStorage`: somem ao fechar a aba e guardam só as últimas 400 falas.
- O app só ouve o som do sistema. **O que você fala não é registrado**, nem a resposta que você escolheu. O histórico sairia só com o lado da outra pessoa.
- O Claude recebe só as últimas 12 falas e o texto de contexto, sem nada de conversas anteriores.
- A janela flutuante leva tudo junto: legendas, campo, 3 botões, opções, caixa de seleção, resposta e 6 frases prontas.
- Os botões A−, A+, Ocultar inglês, Copiar tudo e Limpar ficam no rodapé da página principal.

## Fase 1: tirar a reunião

- [x] Trocar o nome em título, cabeçalho, `Iniciar.cmd` e servidor. Sugestão: **Conversa em Inglês**.
- [x] "Flutuar sobre o Teams" vira "Janela flutuante". A ajuda passa a valer para Teams, Meet, Zoom, Discord e WhatsApp.
- [x] Trocar "Contexto da reunião" por dois modos, cada um com seu texto salvo:

| | Aula | Amigos |
|---|---|---|
| Contexto | nível, tema da aula, o que quero praticar | quem são, assuntos em comum, sobre mim |
| Tom das respostas | frases completas, no meu nível | informal, com contrações e gírias leves |
| As 3 opções | simples, completa, com uma expressão nova | curta, com mais detalhe, devolvendo uma pergunta |

- [x] Trocar as frases prontas de trabalho:
  - Aula: "What does ___ mean?", "How do I say ___ in English?", "Did I say that right?", "Can you give me an example?"
  - Amigos: "No way!", "What about you?", "That's so cool!", "Sorry, I didn't catch that."
- [x] Ajustar o prompt em `servidor.mjs` para receber o modo.
- [x] Resposta automática **desligada por padrão**, nos dois modos. Nenhuma resposta aparece sozinha: só com o botão Criar ou F1. Quem quiser liga o automático no botão **Auto** ou com F6, e a tela mostra quando ele está ligado.

## Fase 2: layout e janela flutuante

Remover o rodapé inteiro: A−, A+, Ocultar inglês, Copiar tudo e Limpar.

- O tamanho da letra passa a acompanhar a largura da janela.
- O inglês fica sempre visível, pequeno, abaixo da tradução.
- Copiar passa para o histórico, e Limpar vira **Nova conversa**, que pergunta se quer salvar antes de começar outra.

**Normal**

```
┌──────────────────────────────────────────────┐
│ O que você fez no fim de semana?         [–] │
│ What did you do this weekend?                │
├──────────────────────────────────────────────┤
│ I went to the beach with my family.          │
│ ai uent tu dâ bitch uif mai fémili     [F3]  │
│ (1) Fui à praia  (2) Descansei  (3) E você?  │
├──────────────────────────────────────────────┤
│ [ideia em português…]  F1 Criar  F2 Ditar  ⋯ │
└──────────────────────────────────────────────┘
```

**Minimizada**: só a última legenda, ou a resposta quando houver uma.

```
┌──────────────────────────────────────────────┐
│ O que você fez no fim de semana?   F1 F2 [+] │
└──────────────────────────────────────────────┘
```

- [x] Botão de minimizar, que encolhe a janela e lembra o último estado.
- [x] Na flutuante, mostrar só as 2 últimas falas. A lista completa fica na página principal.
- [x] Frases prontas, botão Auto e modo dentro do menu `⋯`. Com o Auto ligado, um sinal aparece também na janela minimizada.
- [x] O bloco laranja vira fundo escuro. O laranja fica só na ação principal e na legenda ao vivo.
- [x] Esconder o bloco de resposta quando não houver resposta.

## Fase 3: atalhos

| Tecla | Ação |
|---|---|
| F1 | Criar resposta |
| F2 | Ditar / terminar |
| F3 | Ouvir a resposta / parar |
| F4 | Minimizar / expandir |
| F6 | Ligar / desligar a resposta automática |
| Alt+1, 2, 3 | Escolher a opção |
| Esc | Cancelar o ditado ou limpar o campo |

F5, F11 e F12 ficam de fora porque o Chrome já os usa.

- [x] **Etapa A:** atalhos na página e na janela flutuante. Só funcionam com uma delas em foco.
- [x] **Etapa B:** atalhos globais, que funcionam com o Teams ou o Discord em foco. Uma página não consegue fazer isso sozinha: o servidor abre um pequeno auxiliar do Windows, que registra as teclas e avisa a página.

Cuidados da etapa B:
- As teclas são usadas direto, sem Ctrl. Enquanto a etapa estiver ligada, F1 a F4 e F6 deixam de funcionar nos outros programas. Precisa de um botão para desligar.
- O Chrome só deixa redimensionar a janela após um clique ou tecla nela. Com F4 global, o conteúdo encolhe, mas a janela pode não encolher.
- Testar antes de tudo se o ditado começa com o Chrome fora de foco.

## Fase 4: salvar a conversa em TXT

Cada conversa salva vira um `.txt` na pasta `conversas/`, com data, hora e modo no nome: `2026-12-22 19h30 - Aula.txt`.

```
Conversa em Inglês
Data: 22/12/2026 19:30
Modo: Aula

[19:31] Outra pessoa
EN: What did you do this weekend?
PT: O que você fez no fim de semana?

[19:32] Resposta escolhida
EN: I went to the beach with my family.
PT: Fui à praia com a minha família.
```

- [x] O seu microfone **não é registrado**. Do seu lado entra só a resposta que você escolheu na tela.
- [x] Botão **Encerrar**, que pergunta: **Salvar**, **Não salvar** ou **Cancelar**. "Nova conversa" faz a mesma pergunta.
- [x] Ao fechar a aba com conversa não salva, o Chrome mostra o aviso padrão dele. Ele não deixa trocar o texto nem colocar um botão Salvar ali, então:
  - quem cancela o fechamento volta para a página e vê a pergunta Salvar / Não salvar;
  - quem fecha mesmo assim vê a pergunta na próxima vez que abrir o app.
- [x] Para isso funcionar, o servidor guarda um rascunho a cada fala. Ele é apagado quando você salva ou escolhe não salvar, e também protege a conversa se o Chrome ou o computador travar.
- [x] Tela **Histórico**: lista, busca, abrir, renomear, copiar e apagar.
- [x] **Continuar conversa**: retoma usando o TXT como contexto.
- [x] Manter no servidor a checagem de origem atual e validar o nome do arquivo, para ninguém ler ou gravar fora da pasta.

## Fase 5: contexto entre conversas

- [x] Ao salvar, o Claude gera um resumo curto: assuntos, fatos sobre a pessoa e o que ficou combinado.
- [x] **Perfis** de pessoa ou turma, como "Aula com a professora" ou "Grupo do Discord". Cada um junta os resumos das suas conversas.
- [x] As sugestões usam perfil + resumo + últimas falas, em vez de todo o histórico, para não ficarem lentas.
- [x] O resumo é editável, porque a legenda erra palavras.

## Fase 6: estudo (sugestões)

Em ordem de utilidade:

1. **Salvar palavra:** clicar em uma palavra da legenda mostra o significado e guarda com a frase original.
2. **Resumo da aula:** vocabulário novo, expressões e correções da professora.
3. **Revisão:** cartões com as palavras salvas e exportação para o Anki.
4. **Ajuda em níveis:** mostrar primeiro só uma dica, depois a resposta pronta. Em aula, isso faz você tentar antes de ler.
5. **Corrigir minha frase:** você escreve em inglês, o Claude corrige e explica em uma linha.
6. **Treinar pronúncia:** ler a frase em voz alta e ver quais palavras o Chrome entendeu diferente.

## Ordem sugerida

1. Fases 1 e 2 juntas, pois mexem nas mesmas partes da tela.
2. Fase 3, etapa A.
3. Fase 4. Quanto antes entrar, antes suas conversas podem ser salvas.
4. Fase 3, etapa B.
5. Fases 5 e 6, que dependem do histórico.

Ao começar a fase 4, vale separar `pagina.html` em HTML, CSS e JS e iniciar um repositório git, com `conversas/` no `.gitignore`.

## Privacidade

O histórico guarda falas de outras pessoas. Avise professores e amigos, e só o que você escolher salvar fica guardado. Os arquivos ficam só no seu computador, mas os trechos usados em respostas e resumos vão para o Claude, e o áudio vai para o serviço de voz do Chrome, como já acontece hoje.

## Decidido

- Conversas salvas em TXT, com pergunta antes de fechar.
- Resposta só por botão ou atalho. O automático começa desligado.
- Teclas F direto, sem Ctrl.
- O que você fala não é registrado.
- Nome: **Conversa em Inglês**, salvo se você preferir outro.

## Falta testar à mão

Precisam de áudio, microfone ou clique real, e não foram testados:

- Iniciar e a legenda ao vivo.
- Janela flutuante: abrir, minimizar e redimensionar.
- F2 (ditado) e Treinar, inclusive com o Chrome fora de foco.
