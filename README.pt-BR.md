# OpenKartLine

**Escolha a pista e o kart e veja onde frear.** Você recebe a linha de corrida, um ponto de frenagem para cada curva e o tempo de volta estimado. Roda no navegador, de graça e sem conta.

**[Abrir o app](https://navesz.github.io/openkartline/)** · [Read in English](README.md)

<a href="https://navesz.github.io/openkartline/">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/assets/openkartline-demo-phone.gif">
    <img src="docs/assets/openkartline-demo.gif" alt="O app repetindo uma volta em Genk, Lonato e Le Mans: o kart anda pela linha de corrida enquanto a tabela de frenagem e o gráfico de velocidade o acompanham">
  </picture>
</a>

[![CI](https://github.com/Navesz/openkartline/actions/workflows/ci.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Navesz/openkartline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/codeql.yml)
[![Documentação](https://github.com/Navesz/openkartline/actions/workflows/docs.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/docs.yml)
[![Licença](https://img.shields.io/github/license/Navesz/openkartline)](LICENSE)
[![Estado](https://img.shields.io/badge/estado-alpha-orange)](docs/ROADMAP.md)

O app abre em inglês. Para ver em português, toque em PT no alto da tela.

## O que ele faz

- **Diz onde frear.** Uma linha para cada curva: onde frear, a velocidade mínima e onde voltar a acelerar. As mesmas curvas aparecem numeradas no mapa e no gráfico de velocidade, e dá para assistir à volta.
- **Conhece pistas de verdade, e aceita a sua.** São 28 circuitos reais na lista. Para qualquer outro, importe uma sessão de GPS e ele acha as voltas, contorne uma foto ou desenhe.
- **Vai com você para a pista.** [Funciona no celular](docs/assets/openkartline-demo-phone.gif). Mande uma volta por um link que abre a mesma pista, o mesmo kart e o mesmo tempo, ou imprima o mapa e a tabela em uma página.

## Sua pista pode estar aqui

Cada link abre o circuito, já calculado.

| País | Circuitos |
|---|---|
| Alemanha | [Wackersdorf](https://navesz.github.io/openkartline/#track=wackersdorf) |
| Bélgica | [Genk](https://navesz.github.io/openkartline/#track=genk) |
| Brasil | [Foz do Iguaçu](https://navesz.github.io/openkartline/#track=foz-do-iguacu) · [Limeira](https://navesz.github.io/openkartline/#track=limeira) · [Tarumã](https://navesz.github.io/openkartline/#track=taruma) · [Volta Redonda (traçado curto)](https://navesz.github.io/openkartline/#track=volta-redonda) |
| Canadá | [Greg Moore (Chilliwack)](https://navesz.github.io/openkartline/#track=greg-moore) |
| Dinamarca | [Rødby](https://navesz.github.io/openkartline/#track=rodby) |
| Eslováquia | [Slovak Karting Center](https://navesz.github.io/openkartline/#track=slovak-karting) |
| Espanha | [Campillos](https://navesz.github.io/openkartline/#track=campillos) · [MotorLand Aragón](https://navesz.github.io/openkartline/#track=motorland-aragon) · [Zuera](https://navesz.github.io/openkartline/#track=zuera) |
| Estados Unidos | [New Castle](https://navesz.github.io/openkartline/#track=new-castle) · [SpeedSportz (New Caney)](https://navesz.github.io/openkartline/#track=speedsportz) |
| França | [Aunay-les-Bois (Essay)](https://navesz.github.io/openkartline/#track=aunay-les-bois) · [Jean Brun (Varennes-sur-Allier)](https://navesz.github.io/openkartline/#track=varennes) · [JPR (Ostricourt)](https://navesz.github.io/openkartline/#track=ostricourt) · [Le Mans](https://navesz.github.io/openkartline/#track=le-mans) · [Val d'Argenton](https://navesz.github.io/openkartline/#track=argenton) |
| Itália | [Adria](https://navesz.github.io/openkartline/#track=adria) · [Napoli (Sarno)](https://navesz.github.io/openkartline/#track=sarno) · [South Garda (Lonato)](https://navesz.github.io/openkartline/#track=lonato) · [Viterbo](https://navesz.github.io/openkartline/#track=viterbo) |
| Macau | [Coloane](https://navesz.github.io/openkartline/#track=macau) |
| Portugal | [Baltar](https://navesz.github.io/openkartline/#track=baltar) · [Castelo Branco](https://navesz.github.io/openkartline/#track=castelo-branco) |
| Reino Unido | [Larkhall](https://navesz.github.io/openkartline/#track=larkhall) · [Shenington](https://navesz.github.io/openkartline/#track=shenington) |

Os traçados são do OpenStreetMap, © seus colaboradores, sob a ODbL. [De onde vem cada um](examples/tracks/README.md), e como foi conferido, está escrito. A sua não está? [Adicione](https://github.com/Navesz/openkartline/issues/41).

## O que ele não faz

**Isto é um alpha.** Leia todo tempo de volta, velocidade e ponto de frenagem como uma estimativa.

- Ele trata o kart como um único ponto com limites de potência, frenagem e aderência (um modelo point-mass quase estacionário), numa pista plana e seca, com aderência uniforme.
- A linha de corrida é uma linha-base suave, não a mais rápida. O solver procura a que menos se curva, e essa fica aberta onde um piloto encostaria no ápice.
- Todo circuito da lista é desenhado com 8 m de largura. É uma estimativa, porque o mapa não diz. Ajuste a largura se você souber: em Castelo Branco, um metro a mais tira 1,1 s da volta.
- As distâncias contam da largada marcada no mapa do app. A linha pintada na pista pode estar em outro lugar.
- O modelo ainda não foi validado contra tempos de volta reais. O [relatório de validação](docs/VALIDATION_REPORT.md) registra o que já foi verificado e o que isso não prova.
- É uma ferramenta de engenharia e aprendizado, não um sistema de segurança. Confira o que ele diz aos poucos, em um lugar controlado.

Diga onde ele erra. Se você conhece uma pista ou um kart melhor do que o modelo, [abra uma discussão](https://github.com/Navesz/openkartline/discussions) ou [ofereça dados de volta](https://github.com/Navesz/openkartline/issues/new?template=data_contribution.yml).

## Tudo o que há nele hoje

- Editar uma linha central 2D fechada, adicionar ou arrastar pontos, mover, ampliar, enquadrar e desfazer/refazer.
- Importar uma imagem de satélite/foto e calibrar a escala com dois cliques, ou importar uma sessão de GPS (GPX, ou um CSV com colunas `lat` e `lon`): ele encontra as voltas, desenha a pista pelo meio delas e mostra seu melhor tempo.
- Definir largura e sentido da pista, e informar potência, massa, velocidade máxima, aderência lateral e capacidade de frenagem.
- Calcular uma linha determinística de mínima flexão e um perfil cíclico de velocidade point-mass.
- Copiar a tabela de frenagem como texto, ou imprimir com o mapa em uma página.
- Mandar uma volta por link. A volta está no próprio link, então nada é enviado a um servidor.
- Salvar e reabrir projetos portáteis `.okl.json` (schema 0.2.0, com imagem de fundo opcional).
- Rodar somente no navegador com um port TypeScript do motor (testado à paridade contra fixtures do Python) ou conectar o motor FastAPI local.
- Receber hipóteses, erros de geometria, estado do solver, versão do modelo e diagnósticos explícitos.

Bordas esquerda/direita independentes, calibração por telemetria, otimização conjunta de caminho/controle e instaladores nativos estão no [roadmap](docs/ROADMAP.md).

## Como se compara

Simulação de tempo de volta é um campo bem servido, e para boa parte dele existem ferramentas melhores que esta. O posicionamento honesto:

| Projeto | Força | Onde ganha do OpenKartLine |
|---|---|---|
| [TUMFTM/global_racetrajectory_optimization](https://github.com/TUMFTM/global_racetrajectory_optimization) | Otimização de traçado por curvatura mínima e tempo mínimo, usado em corrida autônoma real | Na otimização em si, com folga. Formulações de tempo mínimo de verdade, tratamento de pista mais rico e pesquisa publicada por trás |
| [fastest-lap](https://github.com/juanmanzanero/fastest-lap) | Simulador de dinâmica veicular com solvers de volta ótima | Fidelidade do modelo de veículo: suspensão, aerodinâmica e transferência de carga, que um modelo point-mass não tem |
| [OpenLAP](https://github.com/mc12027/OpenLAP-Lap-Time-Simulator) | Simulador de tempo de volta em MATLAB, bem documentado | Profundidade do modelo de veículo e do material didático, se você já tem MATLAB |
| [TUMFTM/laptime-simulation](https://github.com/TUMFTM/laptime-simulation) | Simulação de tempo de volta quase estacionária em Python, com linha de curvatura mínima | No veículo: mostra o que uma mudança no carro faz com o tempo de volta e o consumo de energia |

Os quatro miram carros de corrida de tamanho real e esperam que você monte um ambiente Python, C++ ou MATLAB antes de ver qualquer resultado.

O OpenKartLine difere no escopo e na entrega. O escopo é kart e modelo point-mass, um problema deliberadamente menor. A entrega é um editor métrico interativo mais um solver que roda sem instalação e sem conta, em que os números do navegador batem com os do Python porque o port em TypeScript é testado à paridade contra fixtures commitadas, no limite do arredondamento. Importe uma imagem de satélite ou uma volta em GPX, arraste os pontos e leia as referências de frenagem na linha.

Se você quer o melhor traçado possível para um carro de corrida, use o primeiro da lista. Se você quer raciocinar sobre uma volta de kart no navegador e ler o código que produziu o número, este aqui é para você.

## Rodar localmente (para desenvolvimento)

Só quer testar? A [demo web](https://navesz.github.io/openkartline/) roda no navegador, sem instalar nada.

Requisitos: Node.js 24, pnpm 11 via Corepack, Python 3.11–3.14 e [uv](https://docs.astral.sh/uv/).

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
