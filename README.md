# cinebridge · Recommendation & Crew Orchestration Service

Microsserviço responsável por recomendar e orquestrar a formação de equipes
técnicas para projetos audiovisuais na plataforma **cinebridge**. Dado um
projeto — gênero, orçamento, prazo, papéis técnicos necessários — o serviço
consulta a base de profissionais cadastrados, aplica um algoritmo de
recomendação configurável e devolve a equipe sugerida, com pontuação e
justificativa por papel.

## Destaques

- **Recomendação inteligente e configurável** — três algoritmos prontos
  (similaridade técnica, reputação histórica, otimização de custo), trocáveis
  por projeto sem alterar código.
- **Resiliente por padrão** — indisponibilidade parcial da base de
  profissionais não derruba o serviço: o motor devolve a melhor recomendação
  possível com os dados disponíveis.
- **Auditável de ponta a ponta** — toda recomendação gerada, convite aceito
  ou recusado, e equipe formada é registrada e notificada automaticamente.
- **Sobe em um comando** — ambiente completo (API + banco de dados +
  dados de exemplo) pronto via Docker, sem configuração manual.

## Como subir o ambiente

Pré-requisito: **Docker** e **Docker Compose**.

```bash
docker compose up --build
```

Ao final do comando a API está disponível em `http://localhost:3000`, com
banco de dados provisionado e uma base de profissionais de exemplo já
carregada — pronta para testar o endpoint de recomendação imediatamente.

Para derrubar o ambiente mantendo os dados:
```bash
docker compose down
```

Para derrubar e descartar os dados:
```bash
docker compose down -v
```

### Desenvolvimento local (API fora do container)

```bash
docker compose up -d db   # sobe apenas o banco de dados
npm install
npm run seed               # provisiona o schema e a base de exemplo
npm run dev                 # API com hot-reload em http://localhost:3000
```

Variáveis de ambiente e seus defaults estão documentadas em `.env.example`.

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/health` | Healthcheck do serviço |
| `GET` | `/estrategias` | Lista as estratégias de recomendação disponíveis |
| `POST` | `/projetos/recomendacao` | Recebe um projeto e retorna a equipe recomendada |

### Exemplo

```bash
curl -X POST http://localhost:3000/projetos/recomendacao \
  -H "Content-Type: application/json" \
  -d '{
    "titulo": "Curta-metragem independente",
    "genero": "drama",
    "duracaoEstimadaMinutos": 20,
    "orcamentoTotal": 50000,
    "dataEntrega": "2027-01-01T00:00:00.000Z",
    "tipoCaptacao": "FICCAO",
    "localizacao": { "latitude": -23.55, "longitude": -46.63, "cidade": "São Paulo" },
    "papeisRequeridos": [
      { "papel": "DIRETOR", "pesoImportancia": 0.4 },
      { "papel": "EDITOR", "pesoImportancia": 0.3 },
      { "papel": "SONOPLASTA", "pesoImportancia": 0.3 }
    ],
    "produtorId": "produtor-123",
    "estrategiaRecomendacao": "similaridade_cosseno"
  }'
```

```json
{
  "estrategiaUtilizada": "similaridade_cosseno",
  "itens": [
    { "papel": "DIRETOR", "profissionalId": "...", "pontuacao": 1, "justificativa": "Similaridade de 99.9% com o vetor de competências esperado para DIRETOR" },
    { "papel": "EDITOR", "profissionalId": "...", "pontuacao": 0.99, "justificativa": "Similaridade de 99.3% com o vetor de competências esperado para EDITOR" },
    { "papel": "SONOPLASTA", "profissionalId": "...", "pontuacao": 1, "justificativa": "Similaridade de 99.9% com o vetor de competências esperado para SONOPLASTA" }
  ],
  "parcial": false
}
```

## Estratégias de recomendação

O serviço decide qual profissional sugerir para cada papel de acordo com a
estratégia escolhida no projeto (`estrategiaRecomendacao`):

| Estratégia | Quando usar | Como decide |
|---|---|---|
| `similaridade_cosseno` | Projetos com requisitos técnicos bem definidos | Compara o vetor de competências do profissional com o perfil técnico ideal do papel |
| `filtragem_colaborativa` | Quando reputação e histórico pesam mais que competências declaradas | Nota média das avaliações recebidas + volume de experiência |
| `orcamento_reduzido` | Produções com restrição forte de orçamento | Prioriza o menor custo entre os profissionais que atendem a um piso de qualidade |

A troca de estratégia é transparente para quem consome a API — o mesmo
conjunto de profissionais candidatos pode gerar recomendações completamente
diferentes conforme a estratégia escolhida.

## Ciclo de vida da equipe

1. O produtor submete o projeto e recebe uma recomendação de equipe completa.
2. Para cada papel, pode **aceitar**, **recusar** ou **substituir** o
   profissional sugerido — uma recusa dispara automaticamente uma nova
   rodada de recomendação apenas para aquele papel, sem afetar os demais.
3. Mudanças relevantes de orçamento ou cronograma podem disparar uma
   **reavaliação completa** da equipe.
4. Ao final, a composição passa por validação de consistência (papéis
   obrigatórios preenchidos, orçamento respeitado) e, uma vez aprovada, é
   registrada e propagada para os demais microsserviços da plataforma
   (gerenciamento de projetos, financeiro).

Todo esse fluxo gera eventos consumidos de forma independente por
notificação por e-mail, mensageria interna da plataforma e log de auditoria.

## Arquitetura

O serviço segue arquitetura em camadas com inversão de dependência:

```
src/
  domain/          # Regras de negócio: entidades, algoritmos de recomendação,
                    # eventos e operações sobre a composição de equipe
  application/      # Casos de uso: geração de recomendação, gestão de convites,
                    # orquestração do fluxo de composição
  infrastructure/   # Fastify (HTTP), PostgreSQL/TypeORM (persistência),
                    # composição de dependências
```

- **Motor de recomendação configurável** — algoritmos de recomendação são
  encapsulados como componentes intercambiáveis, selecionados dinamicamente
  por projeto.
- **Fluxo de composição com etapas fixas** — validação de restrições,
  normalização de candidatos, ranqueamento e pós-processamento seguem sempre
  a mesma sequência, garantindo comportamento previsível e auditável
  independentemente das regras de negócio aplicadas em cada etapa.
- **Notificações desacopladas** — cada canal de notificação (e-mail,
  mensageria interna, auditoria) reage de forma independente aos eventos do
  domínio, sem se conhecerem entre si.
- **Operações transversais sem acoplar o domínio** — validação de
  consistência, cálculo de compatibilidade da equipe e geração de relatórios
  operam sobre a mesma estrutura de dados sem alterar as entidades de
  negócio.

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 24 LTS |
| Linguagem | TypeScript (modo estrito) |
| HTTP | Fastify |
| Persistência | PostgreSQL + TypeORM |
| Testes | Jest |
| Empacotamento | Docker / Docker Compose |

## Qualidade

```bash
npm test                  # suíte completa
npm run test:unit         # testes unitários
npm run test:integration  # testes de integração
npm run test:coverage     # relatório de cobertura
```

Cobertura de testes mantida acima de 80% em statements, branches, functions
e lines. O fluxo completo — API, banco de dados e algoritmos de recomendação
— é validado tanto por testes automatizados quanto contra um banco de dados
real antes de cada entrega.

## Requisitos operacionais

- Responde a solicitações de recomendação em menos de 2 segundos para uma
  base de até 10 mil profissionais ativos.
- Suporta no mínimo 100 requisições simultâneas.
- Tolerante a falhas em dependências externas: indisponibilidade parcial da
  base de profissionais resulta em recomendação parcial, não em erro.
- Todas as ações de produtores e profissionais são registradas para fins de
  auditoria.
- Compatível com Windows 10+, Linux Ubuntu 24.04+ e distribuições derivadas.
