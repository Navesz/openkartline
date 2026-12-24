# OpenKartLine

![OpenKartLine racing line lab](docs/assets/openkartline-logo.svg)

> Desenhe ou importe uma pista de kart, escolha a categoria do kart e receba a linha de corrida, os pontos de frenagem, o gráfico de velocidade e o tempo de volta estimado. No navegador, grátis e sem conta.

**[▶ Testar a demo web](https://navesz.github.io/openkartline/)**

[![CI](https://github.com/Navesz/openkartline/actions/workflows/ci.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Navesz/openkartline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/codeql.yml)
[![Documentação](https://github.com/Navesz/openkartline/actions/workflows/docs.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/docs.yml)
[![Licença](https://img.shields.io/github/license/Navesz/openkartline)](LICENSE)
[![Estado](https://img.shields.io/badge/estado-alpha-orange)](docs/ROADMAP.md)

[Read in English](README.md) · [Roadmap](docs/ROADMAP.md) · [Contribuir](CONTRIBUTING.md)

[![Demo do OpenKartLine: desenhe a pista, calcule e veja a linha de corrida, o perfil de velocidade e o tempo de volta](docs/assets/openkartline-demo.gif)](https://navesz.github.io/openkartline/)

**Estado: alpha.** Leia todo tempo de volta, velocidade e ponto de frenagem que ele mostra como uma estimativa.

- Ele trata o kart como um único ponto com limites de potência, frenagem e aderência (um modelo point-mass quase estacionário), numa pista plana e seca, com aderência uniforme.
- A linha de corrida é uma linha-base suave, não uma linha comprovadamente mais rápida.
- O modelo ainda não foi validado contra tempos de volta reais.

O [relatório de validação](docs/VALIDATION_REPORT.md) registra o que já foi verificado e o que isso não prova.

Diga onde ele erra. Se você conhece uma pista ou um kart melhor do que o modelo, [abra uma discussão](https://github.com/Navesz/openkartline/discussions), ajude a [adicionar um circuito real](https://github.com/Navesz/openkartline/issues/41) ou [ofereça dados de volta ou uma fixture de pista](https://github.com/Navesz/openkartline/issues/new?template=data_contribution.yml).

O OpenKartLine transforma o formato métrico de uma pista e as características do kart em uma estimativa explicável de volta: linha-base, perfil de velocidade, tempo estimado e referências de frenagem, ápice e retomada. O alpha já funciona no navegador sem conta; quando o motor Python local está disponível, a mesma interface passa automaticamente a usar sua geometria e simulação point-mass mais rigorosas.

Este é um projeto de engenharia e aprendizado, não um sistema de segurança. O resultado atual é uma estimativa de planejamento ainda sem validação em pista e deve ser conferido progressivamente em ambiente controlado.

## O que já funciona

- Editar uma linha central 2D fechada, adicionar ou arrastar pontos, mover, ampliar, enquadrar e desfazer/refazer.
- Importar uma imagem de satélite/foto e calibrar a escala com dois cliques, ou importar uma sessão de GPS (GPX/CSV): ele encontra as voltas, usa uma como linha central e mostra seu melhor tempo ao lado da estimativa.
- Definir largura e sentido da pista ou começar com circuitos sintéticos e exemplos do OpenStreetMap.
- Informar potência, massa, velocidade máxima, aderência lateral e capacidade de frenagem.
- Calcular uma linha determinística de mínima flexão e um perfil cíclico de velocidade point-mass.
- Ler uma tabela de frenagem: uma linha por curva, com o ponto de frenagem, a velocidade mínima e o ponto de retomada. Copie como texto ou imprima com o mapa em uma página.
- Ver a linha colorida e os gráficos por distância sincronizados, e assistir à volta.
- Enviar uma volta por um link que abre a mesma pista, o mesmo kart e o mesmo tempo. A volta está no próprio link, então nada é enviado a um servidor.
- Usar no celular, na pista: amplie e mova o mapa com os dedos, toque em uma curva e leia onde frear.
- Salvar e reabrir projetos portáteis `.okl.json` (schema 0.2.0, com imagem de fundo opcional).
- Rodar somente no navegador com um port TypeScript do motor (testado à paridade contra fixtures do Python) ou conectar o motor FastAPI local.
- Receber hipóteses, erros de geometria, estado do solver, versão do modelo e diagnósticos explícitos.

O solver atual é uma linha-base restrita, **não** uma trajetória de tempo mínimo global. Bordas esquerda/direita independentes, calibração por telemetria, otimização conjunta de caminho/controle e instaladores nativos estão no roadmap.

## Como se compara

Simulação de tempo de volta é um campo bem servido, e para boa parte dele existem ferramentas melhores que esta. O posicionamento honesto:

| Projeto | Força | Onde ganha do OpenKartLine |
|---|---|---|
| [TUMFTM/global_racetrajectory_optimization](https://github.com/TUMFTM/global_racetrajectory_optimization) | Otimização de traçado por curvatura mínima e tempo mínimo, usado em corrida autônoma real | Na otimização em si, com folga. Formulações de tempo mínimo de verdade, tratamento de pista mais rico e pesquisa publicada por trás |
| [fastest-lap](https://github.com/juanmanzanero/fastest-lap) | Simulador de dinâmica veicular com solvers de volta ótima | Fidelidade do modelo de veículo: suspensão, aerodinâmica e transferência de carga, que um modelo point-mass não tem |
| [OpenLAP](https://github.com/mc12027/OpenLAP-Lap-Time-Simulator) | Simulador de tempo de volta em MATLAB, bem documentado | Profundidade do modelo de veículo e do material didático, se você já tem MATLAB |

Os três miram carros de corrida de tamanho real e esperam que você monte um ambiente Python, C++ ou MATLAB antes de ver qualquer resultado.

O OpenKartLine difere no escopo e na entrega. O escopo é kart e modelo point-mass, um problema deliberadamente menor. A entrega é um editor métrico interativo mais um solver que roda sem instalação e sem conta, em que os números do navegador batem com os do Python porque o port em TypeScript é testado à paridade contra fixtures commitadas, no limite do arredondamento. Importe uma imagem de satélite ou uma volta em GPX, arraste os pontos e leia as referências de frenagem na linha.

Se você quer o melhor traçado possível para um carro de corrida, use o primeiro da lista. Se você quer raciocinar sobre uma volta de kart no navegador e ler o código que produziu o número, este aqui é para você.

## Rodar localmente (para desenvolvimento)

Só quer testar? A [demo web](https://navesz.github.io/openkartline/) roda no navegador, sem instalar nada.

Requisitos: Node.js 24, pnpm 11 via Corepack, Python 3.11–3.14 e [uv](https://docs.astral.sh/uv/).

O editor é testado em Chromium, Firefox e WebKit, porque o canvas depende
justamente de onde eles divergem: captura de ponteiro durante o arrasto de um
ponto de controle, `getBoundingClientRect` lido sob uma transformação de espaço
SVG e um listener de roda não passivo para o zoom. O `canvas-gestures.spec.ts`
exercita cada um desses pontos nos três motores, com ponteiro e roda de verdade.
As demais specs ponta a ponta também rodam nos três, exceto a varredura de
acessibilidade com axe, que roda só no Chromium: as regras dela descrevem a
página, não o motor.

```bash
git clone https://github.com/Navesz/openkartline.git
cd openkartline
corepack enable
pnpm install --frozen-lockfile
uv sync --locked --all-extras --dev
```

Execute a API em um terminal:

```bash
uv run openkartline-api
```

Em outro terminal, execute a aplicação web:

```bash
pnpm dev
```

Abra `http://localhost:5173`. O cabeçalho mostra **Motor Python conectado** quando usa a API Python e **Roda no seu navegador** quando quem responde é o solver do navegador. A interface abre em inglês por padrão; use o controle EN/PT no cabeçalho para mudar para português. A documentação interativa da API fica em `http://127.0.0.1:8000/docs`.

Para executar a verificação local completa:

```bash
pnpm check
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
uv run ruff check .
uv run ruff format --check .
uv run mypy engine services
uv run pytest
```

Consulte [Desenvolvimento](docs/DEVELOPMENT.md) para detalhes por plataforma e solução de problemas.

## Arquitetura atual

```mermaid
flowchart LR
    A["Editor 2D"] --> B["Adaptador de requisição versionada"]
    K["Kart e piloto"] --> B
    B --> C{"API local disponível?"}
    C -->|sim| D["Motor Python de geometria + física"]
    C -->|não| E["Fallback no navegador"]
    D --> F["Plano de volta + diagnósticos"]
    E --> F
    F --> G["Linha, gráficos e referências"]
    A <--> H["Projeto .okl.json"]
```

| Camada | Implementação atual | Responsabilidade |
|---|---|---|
| Web | React 19, TypeScript, Vite, SVG | Editor métrico, arquivos locais, visualização e fallback |
| API | FastAPI, Pydantic | Contrato HTTP versionado, validação e OpenAPI |
| Motor | Python, NumPy | Preparação geométrica, linha de mínima flexão, velocidade e marcadores |
| Qualidade | pytest, Vitest, Playwright, Ruff, mypy, ESLint, Prettier | Regressão determinística e gates multiplataforma |
| Operação | GitHub Actions, CodeQL, Dependabot, Pages | CI, segurança, dependências e demo estática |

O núcleo científico não depende de React nem de HTTP. A API local é síncrona e limitada neste alpha; um worker separado fica reservado para futuros solvers não lineares demorados. Leia [Arquitetura](docs/ARCHITECTURE.md), [Física](docs/PHYSICS.md), os critérios em [Validação](docs/VALIDATION.md) e o [relatório medido da v0.1.0](docs/VALIDATION_REPORT.md).

## Como participar

Contribuições em português brasileiro ou inglês são bem-vindas. Comece por [CONTRIBUTING.md](CONTRIBUTING.md), escolha uma issue e use o template de pull request. O projeto inclui governança, código de conduta, políticas de segurança e privacidade, formulários de issue, dependências travadas, processo de release e roadmap público.

O financiamento é transparente: nenhum destino de doação será publicado antes de o proprietário ativar e verificar uma conta. Consulte [Financiamento](docs/FUNDING.md).

## Segurança e privacidade

Precisão da pista, pneus, piso, temperatura, condição do kart e comportamento do piloto alteram cada referência. Mantenha margem conservadora, obedeça ao kartódromo e nunca trate um ponto de frenagem previsto como autorização para superar sua habilidade. Os projetos ficam locais até você decidir compartilhá-los. Leia [Segurança na pista](docs/SAFETY.md) e [Privacidade](docs/PRIVACY.md).

## Licença e citação

O código usa a licença [Apache-2.0](LICENSE). Regras de terceiros e proveniência estão em [THIRD_PARTY.md](THIRD_PARTY.md). Em pesquisa, cite a versão ou commit exato usando [CITATION.cff](CITATION.cff).
